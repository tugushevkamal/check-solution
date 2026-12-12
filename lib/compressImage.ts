// Сжатие фото в браузере перед отправкой на сервер.
// Зачем: фото с телефона весит 3–10 МБ, а Vercel ограничивает размер запроса.
// Как: уменьшаем фото так, чтобы длинная сторона была не больше MAX_SIDE пикселей,
// и сохраняем его в JPEG с качеством QUALITY.

const MAX_SIDE = 1600; // пикселей — этого хватает, чтобы читать почерк
const QUALITY = 0.8; // качество JPEG от 0 до 1

export type CompressedImage = {
  blob: Blob; // сжатый файл
  url: string; // временная ссылка, чтобы показать фото на странице
  width: number;
  height: number;
};

export async function compressImage(file: File): Promise<CompressedImage> {
  // createImageBitmap читает файл в картинку и сам поворачивает фото,
  // если телефон записал поворот в служебные данные (EXIF).
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      "Не получилось открыть фото. Выберите файл JPG или PNG.",
    );
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  // Рисуем уменьшенное фото на невидимом «холсте» (canvas).
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не умеет обрабатывать фото.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Превращаем холст обратно в файл JPEG.
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY),
  );
  if (!blob) throw new Error("Не получилось сжать фото.");

  return { blob, url: URL.createObjectURL(blob), width, height };
}

// Размер файла в понятном виде: «4,2 МБ» или «350 КБ».
export function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} МБ`;
  }
  return `${Math.round(bytes / 1024)} КБ`;
}
