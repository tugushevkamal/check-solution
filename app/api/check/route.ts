// Серверный маршрут POST /api/check.
// Браузер присылает очищенное фото → сервер отправляет его в Gemini вместе с ключом →
// возвращает браузеру проверенный JSON (без ключа). Ничего не сохраняется.

import { checkSolution, CheckError } from "@/lib/gemini.server";
import type { CheckMode, CheckResponse } from "@/lib/checkResult";

// Сколько секунд Vercel разрешает этому маршруту работать (Gemini может думать долго).
export const maxDuration = 120;

const MAX_BYTES = 4 * 1024 * 1024; // 4 МБ — Vercel не принимает запросы больше 4,5 МБ
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

function reply(body: CheckResponse, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("[api/check] нет GEMINI_API_KEY");
    return reply({ error: "Сервер не настроен: не найден ключ Gemini." }, 500);
  }

  // Достаём фото из запроса.
  let photo: FormDataEntryValue | null = null;
  let mode: CheckMode = "check"; // «Проверить» или «Я застрял(а)»
  try {
    const form = await request.formData();
    photo = form.get("photo");
    if (form.get("mode") === "stuck") mode = "stuck";
  } catch {
    return reply({ error: "Фото не дошло до сервера. Попробуйте ещё раз." }, 400);
  }
  if (!(photo instanceof File) || photo.size === 0) {
    return reply({ error: "Сначала выберите фото решения." }, 400);
  }
  if (photo.size > MAX_BYTES) {
    return reply({ error: "Фото слишком большое. Выберите другое фото." }, 413);
  }
  if (!ALLOWED_TYPES.includes(photo.type)) {
    return reply({ error: "Это не фото. Выберите картинку (JPG или PNG)." }, 415);
  }

  try {
    // Фото превращаем в текст base64 — так Gemini принимает картинки внутри запроса.
    const base64 = Buffer.from(await photo.arrayBuffer()).toString("base64");
    const result = await checkSolution(apiKey, base64, photo.type, mode);
    return reply({ result });
  } catch (error) {
    if (error instanceof CheckError) return reply({ error: error.message }, error.httpStatus);
    console.error("[api/check] непредвиденная ошибка");
    return reply({ error: "Что-то пошло не так. Нажмите «Попробовать снова»." }, 500);
  }
}
