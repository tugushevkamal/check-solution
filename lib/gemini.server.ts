// Обращение к Gemini. Этот файл работает ТОЛЬКО на сервере (его импортирует только
// app/api/check/route.ts), поэтому ключ GEMINI_API_KEY никогда не попадает в браузер.
// Мы ничего не сохраняем и не пишем в логи содержимое фото и ответов — только технические коды.

import { CHECK_RESULT_JSON_SCHEMA, parseCheckResult, type CheckResult } from "./checkResult";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Бесплатные Flash-модели (названия проверены по документации и списку моделей 08.12.2026).
// Если первая перегружена, пробуем следующую. Можно заменить через GEMINI_MODEL в .env.local.
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash"];
const MODEL_TIMEOUT_MS = 55_000; // ждём одну модель не дольше 55 секунд

// Инструкция для Gemini: что делать с фото.
const PROMPT = `Ты — внимательный помощник учителя математики. На фото — рукописное решение
школьной задачи (9–10 класс). Фото уже очищено: чёрный текст на белом фоне.

1. Прочитай решение и разбей его на шаги так, как их записал ученик: одна строка
   или одно преобразование — один шаг. Перепиши каждый шаг текстом. Формулы пиши
   обычными символами: x^2, √, ≤, ≥, ≠, дроби через «/».
2. Проверь КАЖДЫЙ шаг отдельно: следует ли он из предыдущего? Пересчитай сам,
   не доверяй записи ученика. isCorrect = false, только если в самом шаге есть
   математическая ошибка. Шаги после ошибки, которые правильно следуют из неверной
   строки, считай верными.
3. wrongStep — номер ПЕРВОГО неверного шага. Если ошибок нет — null.
4. hint — подсказка к неверному шагу: на что посмотреть, какое правило вспомнить.
   НЕ пиши правильный результат шага и НЕ пиши ответ задачи. 1–2 предложения, на «ты».
   Если ошибок нет — null.
5. answer — правильный итоговый ответ задачи, коротко (например «x = 4»).
6. topic — тема задачи 2–4 словами (например «Линейные уравнения»).
7. status: "ok" — все шаги верны; "error_found" — есть неверный шаг;
   "unreadable" — на фото нет решения задачи или его невозможно прочитать
   (тогда steps — пустой список, topic — пустая строка, остальное null).

Пиши по-русски. Не придумывай шаги, которых нет на фото.`;

// Ошибка, текст которой можно показать ученику.
export class CheckError extends Error {
  constructor(
    message: string,
    public httpStatus: number,
  ) {
    super(message);
  }
}

export async function checkSolution(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
): Promise<CheckResult> {
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : DEFAULT_MODELS;
  let lastError = new CheckError("Gemini не ответил. Нажмите «Попробовать снова».", 502);

  for (const model of models) {
    let response: Response;
    try {
      response = await fetch(`${API_URL}/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: mimeType, data: imageBase64 } },
                { text: PROMPT },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: CHECK_RESULT_JSON_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
    } catch {
      console.error(`[api/check] ${model}: нет ответа (таймаут или сеть)`);
      lastError = new CheckError(
        "Gemini думал слишком долго. Нажмите «Попробовать снова».",
        504,
      );
      continue; // пробуем следующую модель
    }

    if (response.status === 429 || response.status >= 500) {
      // Модель перегружена или превышен бесплатный лимит — пробуем следующую.
      console.error(`[api/check] ${model}: HTTP ${response.status}`);
      lastError = new CheckError(
        "Gemini сейчас перегружен. Подождите минуту и нажмите «Попробовать снова».",
        503,
      );
      continue;
    }
    if (!response.ok) {
      // 400/403/404 — проблема с ключом или запросом, другая модель не поможет.
      console.error(`[api/check] ${model}: HTTP ${response.status}`);
      throw new CheckError(
        response.status === 400 || response.status === 403
          ? "Сервер не смог обратиться к Gemini (проблема с ключом или запросом)."
          : "Gemini не смог обработать запрос. Попробуйте ещё раз.",
        502,
      );
    }

    // Достаём текст ответа (это JSON-строка) и проверяем его по схеме.
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text = body.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");

    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    const result = parseCheckResult(parsed);
    if (result) return result;

    console.error(`[api/check] ${model}: ответ не подходит под схему`);
    lastError = new CheckError("Gemini ответил в неожиданном формате. Попробуйте ещё раз.", 502);
  }

  throw lastError;
}
