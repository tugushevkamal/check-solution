// Копирует opencv.js из node_modules в public/opencv/.
// Зачем: файл большой (~10 МБ), поэтому браузер скачивает его отдельно с нашего сайта,
// а не внутри основного кода страницы. Скрипт запускается сам перед `npm run dev` и `npm run build`.
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/opencv", { recursive: true });
copyFileSync(
  "node_modules/@techstark/opencv-js/dist/opencv.js",
  "public/opencv/opencv.js",
);
console.log("opencv.js скопирован в public/opencv/");
