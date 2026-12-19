// Обращение к Gemini. Этот файл работает ТОЛЬКО на сервере (его импортирует только
// app/api/check/route.ts), поэтому ключ GEMINI_API_KEY никогда не попадает в браузер.
// Мы ничего не сохраняем и не пишем в логи содержимое фото и ответов — только технические коды.

import { checkResultJsonSchema, parseCheckResult, type CheckMode, type CheckResult } from "./checkResult";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Бесплатные модели по очереди (список моделей ключа проверен 13.12.2026).
// У бесплатного ключа у каждой модели свой дневной лимит (у Flash — 20 запросов в день).
// Если модель перегружена, лимит кончился или она молчит слишком долго — пробуем следующую.
// Flash-Lite — последняя: она быстрая и с отдельным лимитом. Одну модель можно задать через GEMINI_MODEL.
const DEFAULT_MODELS = [
  // Обычно Flash отвечает за 5–15 секунд. Если молчит дольше — она перегружена, ждать нет смысла.
  { name: "gemini-3.8-flash", timeoutMs: 30_000 },
  { name: "gemini-3.6-flash", timeoutMs: 25_000 },
  { name: "gemini-3.1-flash-lite", timeoutMs: 45_000 },
];
// Все три вместе — не дольше 100 секунд: маршрут /api/check может работать 120 секунд.
const SINGLE_MODEL_TIMEOUT_MS = 100_000;

// Инструкция для Gemini в режиме «Проверить»: что делать с фото.
const PROMPT_CHECK = `Ты — внимательный помощник учителя математики. На фото — рукописное решение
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

// Инструкция для режима «Я застрял(а)» (функция 3): подсказать только следующий шаг.
const PROMPT_STUCK = `Ты — внимательный помощник учителя математики. На фото — НЕДОРЕШЁННОЕ рукописное
решение школьной задачи (9–10 класс): ученик застрял и просит подсказку, что делать дальше.
Фото уже очищено: чёрный текст на белом фоне.

1. Прочитай условие задачи и все написанные шаги. Шаг 1 — условие задачи (или первая строка),
   дальше — шаги так, как их записал ученик: одна строка или одно преобразование — один шаг.
   Формулы пиши обычными символами: x^2, √, ≤, ≥, ≠, дроби через «/».
2. Проверь КАЖДЫЙ написанный шаг отдельно. Пересчитай сам, не доверяй записи ученика.
   isCorrect = false, только если в самом шаге есть математическая ошибка.
3. Если в написанных шагах есть ошибка: status "error_found", wrongStep — номер первого
   неверного шага, hint — на что посмотреть в этом шаге (не исправляй его за ученика).
4. Если все написанные шаги верны, а решение не закончено: status "next_step",
   wrongStep = null, hint — подсказка только к ОДНОМУ ближайшему действию: какое правило,
   формулу или приём применить сейчас. Не описывай несколько шагов вперёд. НЕ пиши, что
   получится после этого шага, НЕ пиши готовые числа и выражения и НЕ пиши ответ задачи.
   1–2 предложения, на «ты».
5. Если решение уже доведено до ответа и все шаги верны: status "ok", wrongStep и hint = null.
6. answer — всегда null: в этом режиме ответ не показываем.
7. topic — тема задачи 2–4 словами.
8. "unreadable" — на фото нет задачи или её невозможно прочитать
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
  mode: CheckMode = "check",
): Promise<CheckResult> {
  const models = process.env.GEMINI_MODEL
    ? [{ name: process.env.GEMINI_MODEL, timeoutMs: SINGLE_MODEL_TIMEOUT_MS }]
    : DEFAULT_MODELS;
  let lastError = new CheckError("Gemini не ответил. Нажмите «Попробовать снова».", 502);
  let dailyLimitHits = 0; // у скольких моделей закончился дневной лимит

  for (const { name: model, timeoutMs } of models) {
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
                { text: mode === "stuck" ? PROMPT_STUCK : PROMPT_CHECK },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: checkResultJsonSchema(mode),
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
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
      // Из ответа 429 смотрим только название лимита (дневной или поминутный).
      const dailyLimit =
        response.status === 429 && (await response.text().catch(() => "")).includes("PerDay");
      console.error(`[api/check] ${model}: HTTP ${response.status}${dailyLimit ? " (дневной лимит)" : ""}`);
      if (dailyLimit) dailyLimitHits++;
      lastError =
        dailyLimitHits === models.length
          ? new CheckError(
              "Бесплатные проверки Gemini на сегодня закончились. Попробуйте завтра.",
              429,
            )
          : new CheckError(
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
    const result = parseCheckResult(parsed, mode);
    if (result) return result;

    console.error(`[api/check] ${model}: ответ не подходит под схему`);
    lastError = new CheckError("Gemini ответил в неожиданном формате. Попробуйте ещё раз.", 502);
  }

  throw lastError;
}
