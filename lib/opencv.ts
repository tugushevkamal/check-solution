// Загрузка OpenCV.js в браузере.
// OpenCV.js — большая библиотека (~10 МБ), поэтому грузим её один раз
// и только на странице, где она нужна. Пока она грузится, на экране индикатор.

// Берём из пакета только типы (подсказки для редактора), сам код не попадает в сборку.
import type * as CV from "@techstark/opencv-js";

export type OpenCV = typeof CV;

const SCRIPT_URL = "/opencv/opencv.js";
const TIMEOUT_MS = 60_000; // ждём не дольше минуты

let loading: Promise<OpenCV> | null = null;

// Можно вызывать сколько угодно раз: библиотека загрузится только однажды.
export function loadOpenCV(): Promise<OpenCV> {
  if (!loading) {
    loading = load().catch((error) => {
      loading = null; // при ошибке разрешаем попробовать ещё раз
      throw error;
    });
  }
  return loading;
}

type CvWindow = { cv?: unknown };

function isReady(value: unknown): value is OpenCV {
  return typeof (value as { Mat?: unknown } | undefined)?.Mat === "function";
}

function load(): Promise<OpenCV> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as CvWindow;
    let poll: ReturnType<typeof setInterval> | undefined;

    const timer = setTimeout(() => {
      clearInterval(poll);
      reject(new Error("OpenCV.js грузится слишком долго. Проверьте интернет и обновите страницу."));
    }, TIMEOUT_MS);

    const finish = (cv: OpenCV) => {
      clearTimeout(timer);
      clearInterval(poll);
      // Ловушка OpenCV.js: у библиотеки есть метод then, поэтому JavaScript
      // принимает её за «обещание» и пытается дождаться его бесконечно — вкладка зависает.
      // Убираем этот метод, он нам не нужен.
      delete (cv as { then?: unknown }).then;
      resolve(cv);
    };

    // После скачивания файла библиотеке нужно ещё немного времени,
    // чтобы «запуститься». Проверяем каждые 100 мс, готова ли она.
    const waitUntilReady = () => {
      poll = setInterval(() => {
        const cv = w.cv;
        if (isReady(cv)) {
          finish(cv);
        } else if (cv instanceof Promise) {
          // Некоторые версии OpenCV.js отдают «обещание» вместо готовой библиотеки.
          clearInterval(poll);
          cv.then((module: unknown) => {
            w.cv = module;
            if (isReady(module)) finish(module);
          }, reject);
        }
      }, 100);
    };

    if (isReady(w.cv)) return finish(w.cv);
    if (document.querySelector(`script[src="${SCRIPT_URL}"]`)) return waitUntilReady();

    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = waitUntilReady;
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error("Не удалось загрузить OpenCV.js. Проверьте интернет и обновите страницу."));
    };
    document.body.appendChild(script);
  });
}
