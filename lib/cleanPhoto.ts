// Очистка фото решения в OpenCV.js (как сканер конспектов).
// Этапы (по промпту со слайда 31): grayscale → GaussianBlur → Canny → самый большой
// 4-угольный контур → perspective transform → адаптивный порог.
// Добавлен один этап от нас: medianBlur перед порогом, чтобы стереть клетку тетради.
// Каждый этап сохраняем картинкой (режим debug), чтобы было видно, что произошло.
// Всё происходит в памяти браузера, ничего никуда не отправляется и не сохраняется.

import type { Mat } from "@techstark/opencv-js";
import type { OpenCV } from "./opencv";

export type DebugImage = {
  title: string;
  description: string;
  url: string; // картинка в виде data-ссылки (живёт только в памяти)
};

export type CleanResult = {
  blob: Blob; // очищенное фото — его отправим на проверку на шаге 3
  url: string; // временная ссылка для показа на странице
  debug: DebugImage[];
  sheetFound: boolean;
};

const MAX_SIDE = 1600;
// Насколько точка должна быть темнее соседей, чтобы считаться чернилами.
// Больше — чище фон, но бледный карандаш может пропасть. Подбирается на реальных фото.
const THRESHOLD_C = 18;

export async function cleanPhoto(cv: OpenCV, source: Blob): Promise<CleanResult> {
  // 1. Превращаем фото в матрицу пикселей (Mat) — так OpenCV хранит картинки.
  const bitmap = await createImageBitmap(source);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не умеет обрабатывать фото.");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  // Все матрицы складываем в список, чтобы в конце освободить память.
  // В OpenCV.js память сама не освобождается — это важно.
  const mats: Mat[] = [];
  const track = <T extends Mat>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  try {
    const src = track(cv.matFromImageData(ctx.getImageData(0, 0, canvas.width, canvas.height)));
    const debug: DebugImage[] = [];
    // Добавляет картинку этапа в режим debug; номер ставится сам.
    const show = (title: string, description: string, mat: Mat) =>
      debug.push({ title: `${debug.length + 1}. ${title}`, description, url: matToDataUrl(cv, mat) });

    show("Оригинал", "Фото после сжатия — с него всё начинается.", src);

    // 1. Grayscale: убираем цвет. Для чтения решения цвет не нужен, а считать проще.
    const gray = track(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    show("Серый (grayscale)", "Убрали цвет: остались только оттенки от чёрного до белого.", gray);

    // 2. GaussianBlur: слегка размываем, чтобы мелкий шум и клетка не мешали искать края.
    const blurred = track(new cv.Mat());
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    show(
      "Размытие (GaussianBlur)",
      "Слегка размыли фото: мелкие точки и шум не будут мешать искать края.",
      blurred,
    );

    // 3. Canny: ищем резкие переходы яркости — границы.
    const edges = track(new cv.Mat());
    cv.Canny(blurred, edges, 50, 150);
    const kernel = track(cv.Mat.ones(3, 3, cv.CV_8U));
    cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 2); // утолщаем края, чтобы рамка листа не рвалась
    show(
      "Края (Canny)",
      "Нашли резкие границы и немного утолщили их, чтобы рамка листа не рвалась.",
      edges,
    );

    // 4. Самый большой 4-угольный контур — это лист.
    const corners = findSheet(cv, edges, track);
    const overlay = track(src.clone());
    if (corners) {
      const red = new cv.Scalar(239, 68, 68, 255);
      for (let i = 0; i < 4; i++) {
        const a = corners[i];
        const b = corners[(i + 1) % 4];
        cv.line(overlay, new cv.Point(a.x, a.y), new cv.Point(b.x, b.y), red, 8);
      }
    }
    show(
      "Поиск листа (контур)",
      corners
        ? "Красная рамка — самый большой четырёхугольник на фото, это край листа."
        : "Четырёхугольник не найден (например, лист занимает всё фото).",
      overlay,
    );

    // 5. Perspective transform: растягиваем лист в ровный прямоугольник.
    const aligned = corners ? track(warpSheet(cv, gray, corners, track)) : gray;
    show(
      "Выравнивание (perspective transform)",
      corners
        ? "Растянули лист в ровный прямоугольник — как будто сняли строго сверху."
        : "Пропустили: лист не найден, поэтому оставили серое фото как есть.",
      aligned,
    );

    // 6. Стираем клетку: медианное размытие убирает тонкие линии, а толстые линии букв остаются.
    const smooth = track(new cv.Mat());
    cv.medianBlur(aligned, smooth, 3);
    show(
      "Стирание клетки (medianBlur)",
      "Убрали самые тонкие линии — клетку тетради. Буквы толще, они остаются.",
      smooth,
    );

    // 7. Адаптивный порог: каждый пиксель сравниваем с соседями.
    // Темнее соседей → чернила (чёрный), иначе → бумага (белый). Так уходят тени.
    const result = track(new cv.Mat());
    const blockSize = oddAtLeast(15, Math.round(Math.min(aligned.cols, aligned.rows) / 40));
    cv.adaptiveThreshold(
      smooth,
      result,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY,
      blockSize,
      THRESHOLD_C,
    );
    show(
      "Адаптивный порог (итог)",
      "Каждую точку сравнили с соседями: темнее — чернила, светлее — бумага. Ушли тени.",
      result,
    );

    // Итог сохраняем в PNG: для чёрно-белого текста он чёткий и лёгкий.
    const blob = await matToBlob(cv, result);
    return { blob, url: URL.createObjectURL(blob), debug, sheetFound: corners !== null };
  } finally {
    for (const mat of mats) mat.delete();
  }
}

type Corner = { x: number; y: number };

// Ищем самый большой выпуклый четырёхугольник, занимающий от 25% до 98% фото.
function findSheet(cv: OpenCV, edges: Mat, track: <T extends Mat>(m: T) => T): Corner[] | null {
  const contours = new cv.MatVector();
  const hierarchy = track(new cv.Mat());
  try {
    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    const imageArea = edges.cols * edges.rows;
    let best: Corner[] | null = null;
    let bestArea = 0;

    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i);
      const area = cv.contourArea(contour);
      if (area > imageArea * 0.25 && area < imageArea * 0.98 && area > bestArea) {
        const approx = new cv.Mat();
        cv.approxPolyDP(contour, approx, 0.02 * cv.arcLength(contour, true), true);
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          best = [];
          for (let j = 0; j < 4; j++) {
            best.push({ x: approx.data32S[j * 2], y: approx.data32S[j * 2 + 1] });
          }
          bestArea = area;
        }
        approx.delete();
      }
      contour.delete();
    }
    return best ? orderCorners(best) : null;
  } finally {
    contours.delete();
  }
}

// Расставляем углы по порядку: левый верхний, правый верхний, правый нижний, левый нижний.
function orderCorners(points: Corner[]): Corner[] {
  const bySum = [...points].sort((a, b) => a.x + a.y - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => a.y - a.x - (b.y - b.x));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

function warpSheet(
  cv: OpenCV,
  gray: Mat,
  [tl, tr, br, bl]: Corner[],
  track: <T extends Mat>(m: T) => T,
): Mat {
  const dist = (a: Corner, b: Corner) => Math.hypot(a.x - b.x, a.y - b.y);
  let width = Math.max(dist(tl, tr), dist(bl, br));
  let height = Math.max(dist(tl, bl), dist(tr, br));
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  width = Math.round(width * scale);
  height = Math.round(height * scale);

  const from = track(cv.matFromArray(4, 1, cv.CV_32FC2, [tl.x, tl.y, tr.x, tr.y, br.x, br.y, bl.x, bl.y]));
  const to = track(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, width, 0, width, height, 0, height]));
  const matrix = track(cv.getPerspectiveTransform(from, to));
  const warped = new cv.Mat();
  cv.warpPerspective(
    gray,
    warped,
    matrix,
    new cv.Size(width, height),
    cv.INTER_LINEAR,
    cv.BORDER_REPLICATE,
    new cv.Scalar(),
  );
  return warped;
}

function oddAtLeast(min: number, value: number): number {
  const v = Math.max(min, value);
  return v % 2 === 1 ? v : v + 1;
}

function matToCanvas(cv: OpenCV, mat: Mat): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  cv.imshow(canvas, mat);
  return canvas;
}

function matToDataUrl(cv: OpenCV, mat: Mat): string {
  return matToCanvas(cv, mat).toDataURL("image/jpeg", 0.85);
}

function matToBlob(cv: OpenCV, mat: Mat): Promise<Blob> {
  return new Promise((resolve, reject) =>
    matToCanvas(cv, mat).toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Не получилось сохранить фото."))),
      "image/png",
    ),
  );
}
