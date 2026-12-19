// Обращение к Gemini. Этот файл работает ТОЛЬКО на сервере (его импортирует только
// app/api/check/route.ts), поэтому ключ GEMINI_API_KEY никогда не попадает в браузер.
// Мы ничего не сохраняем и не пишем в логи содержимое фото и ответов — только технические коды.

import { checkResultJsonSchema, parseCheckResult, type CheckMode, type CheckResult } from "./checkResult";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Бесплатные модели по очереди (список моделей ключа проверен 13.12.2026).
// У бесплатного ключа у каждой модели свой дневной лимит (у Flash — 20 запросов в день).
// Flash-Lite — последняя: она быстрая и с отдельным лимитом. Одну модель можно задать через GEMINI_MODEL.
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite"];
// Если модель ответила ошибкой — сразу спрашиваем следующую. Если молчит 12 секунд —
// спрашиваем следующую параллельно, а первую не бросаем: берём тот ответ, что придёт раньше.
const NEXT_MODEL_AFTER_MS = 12_000;
// Всё вместе — не дольше 100 секунд: маршрут /api/check может работать 120 секунд.
const TOTAL_TIMEOUT_MS = 100_000;

// Инструкция для Gemini в режиме «Проверить»: что делать с фото.
const PROMPT_CHECK = `Ты — внимательный помощник учителя математики. На фото — рукописное решение
школьной задачи (9–10 класс). Фото уже очищено: чёрный текст на белом фоне.

1. Сначала прочитай всё фото целиком, потом разбей запись на шаги.
   Шаг 1 — ВСЕГДА условие задачи: исходное уравнение, выражение или текст условия, даже если
   перед ним написано «Реши:» или «Упрости:». Не пропускай его. У шага 1 isCorrect = true.
   Дальше — шаги так, как их записал ученик: одна строка или одно преобразование — один шаг.
   Если условие и первое преобразование написаны в одной строке через «=», раздели их на два шага.
   Перепиши каждый шаг текстом. Формулы пиши обычными символами: x^2, √, ≤, ≥, ≠, дроби через «/».
   Неразборчивый символ (4 и 9, 1 и 7, знак, степень) сверь с соседними строками.
   Но ошибки ученика не исправляй: пиши то, что на фото.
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

export function checkSolution(
  apiKey: string,
  imageBase64: string,
  mimeType: string,
  mode: CheckMode = "check",
): Promise<CheckResult> {
  const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : DEFAULT_MODELS;
  const requestBody = JSON.stringify({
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
  });

  return new Promise((resolve, reject) => {
    const stop = new AbortController(); // останавливает лишние запросы, когда ответ уже есть
    const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(TOTAL_TIMEOUT_MS)]);
    const failures: ModelFailure[] = [];
    let started = 0;
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function finish(action: () => void) {
      finished = true;
      clearTimeout(timer);
      stop.abort();
      action();
    }

    function startNext() {
      clearTimeout(timer);
      if (finished || started >= models.length) return;
      const model = models[started++];
      if (started < models.length) timer = setTimeout(startNext, NEXT_MODEL_AFTER_MS);

      askModel(model, apiKey, requestBody, mode, signal).then(
        (result) => {
          if (!finished) finish(() => resolve(result));
        },
        (reason: unknown) => {
          if (finished) return;
          const failure =
            reason instanceof ModelFailure
              ? reason
              : new ModelFailure(new CheckError("Gemini не ответил. Нажмите «Попробовать снова».", 502));
          console.error(`[api/check] ${model}: ${failure.message}`);
          failures.push(failure);
          if (failure.fatal) finish(() => reject(failure.userError));
          else if (started < models.length) startNext();
          else if (failures.length === models.length) {
            const allDaily = failures.every((f) => f.dailyLimit);
            finish(() =>
              reject(
                allDaily
                  ? new CheckError("Бесплатные проверки Gemini на сегодня закончились. Попробуйте завтра.", 429)
                  : failure.userError,
              ),
            );
          }
        },
      );
    }

    startNext();
  });
}

// Почему модель не дала ответ. message — короткая техническая причина для лога (без содержимого),
// userError — что увидит ученик.
class ModelFailure extends Error {
  constructor(
    readonly userError: CheckError,
    message = "нет ответа (сеть)",
    readonly dailyLimit = false, // закончился дневной лимит этой модели
    readonly fatal = false, // другая модель не поможет
  ) {
    super(message);
  }
}

// Один запрос к одной модели: либо проверенный по схеме результат, либо ModelFailure.
async function askModel(
  model: string,
  apiKey: string,
  requestBody: string,
  mode: CheckMode,
  signal: AbortSignal,
): Promise<CheckResult> {
  let status: number;
  let raw: string;
  try {
    const response = await fetch(`${API_URL}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: requestBody,
      signal,
    });
    status = response.status;
    raw = await response.text();
  } catch {
    throw new ModelFailure(
      new CheckError("Gemini думал слишком долго. Нажмите «Попробовать снова».", 504),
      "нет ответа (таймаут или сеть)",
    );
  }

  if (status === 429 || status >= 500) {
    // Модель перегружена или превышен бесплатный лимит.
    // Из ответа 429 смотрим только название лимита (дневной или поминутный).
    const dailyLimit = status === 429 && raw.includes("PerDay");
    throw new ModelFailure(
      new CheckError("Gemini сейчас перегружен. Подождите минуту и нажмите «Попробовать снова».", 503),
      `HTTP ${status}${dailyLimit ? " (дневной лимит)" : ""}`,
      dailyLimit,
    );
  }
  if (status < 200 || status >= 300) {
    // 400/403/404 — проблема с ключом или запросом, другая модель не поможет.
    throw new ModelFailure(
      new CheckError(
        status === 400 || status === 403
          ? "Сервер не смог обратиться к Gemini (проблема с ключом или запросом)."
          : "Gemini не смог обработать запрос. Попробуйте ещё раз.",
        502,
      ),
      `HTTP ${status}`,
      false,
      true,
    );
  }

  // Достаём текст ответа (это JSON-строка) и проверяем его по схеме.
  let parsed: unknown = null;
  try {
    const body = JSON.parse(raw) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    };
    const text = body.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  const result = parseCheckResult(parsed, mode);
  if (!result) {
    throw new ModelFailure(
      new CheckError("Gemini ответил в неожиданном формате. Попробуйте ещё раз.", 502),
      "ответ не подходит под схему",
    );
  }
  return result;
}
