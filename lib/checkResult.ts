// Форма ответа проверки — та самая «фиксированная схема» из CLAUDE.md и Concept Pack.
// Этот файл используют и сервер (чтобы проверить ответ Gemini), и браузер (чтобы его показать).
// Секретов здесь нет.

// Режим запроса: check — «Проверить» (функции 1–2), stuck — «Я застрял(а)» (функция 3).
export type CheckMode = "check" | "stuck";

// next_step бывает только в режиме stuck: написанные шаги верны, подсказка — к следующему шагу.
export type CheckStatus = "ok" | "error_found" | "next_step" | "unreadable";

export type CheckStep = {
  index: number; // номер шага: 1, 2, 3…
  text: string; // как Gemini прочитал шаг
  isCorrect: boolean; // верен ли шаг
};

export type CheckResult = {
  status: CheckStatus; // ok — всё верно, error_found — есть ошибка, next_step — подсказка следующего шага, unreadable — фото не читается
  topic: string; // тема задачи
  steps: CheckStep[];
  wrongStep: number | null; // номер первого неверного шага
  hint: string | null; // подсказка без ответа (к неверному шагу или к следующему шагу)
  answer: string | null; // правильный ответ (только по кнопке); в режиме stuck всегда null
};

// Ответ сервера браузеру: либо результат, либо понятная ошибка.
export type CheckResponse = { result: CheckResult } | { error: string };

// JSON-схема, которую мы отправляем Gemini: модель обязана ответить строго в этой форме.
// В режиме stuck в списке статусов добавляется next_step.
export function checkResultJsonSchema(mode: CheckMode) {
  return {
    type: "object",
    properties: {
      status: {
        type: "string",
        enum: mode === "stuck" ? ["ok", "error_found", "next_step", "unreadable"] : ["ok", "error_found", "unreadable"],
      },
      topic: { type: "string" },
      steps: {
        type: "array",
        items: {
          type: "object",
          properties: {
            index: { type: "integer" },
            text: { type: "string" },
            isCorrect: { type: "boolean" },
          },
          required: ["index", "text", "isCorrect"],
        },
      },
      wrongStep: { type: ["integer", "null"] },
      hint: { type: ["string", "null"] },
      answer: { type: ["string", "null"] },
    },
    required: ["status", "topic", "steps", "wrongStep", "hint", "answer"],
  };
}

// Проверяем, что ответ Gemini действительно подходит под схему, и наводим порядок.
// Если что-то не так — возвращаем null, и пользователь увидит понятную ошибку.
export function parseCheckResult(data: unknown, mode: CheckMode = "check"): CheckResult | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as Record<string, unknown>;

  const allowed = mode === "stuck" ? ["ok", "error_found", "next_step", "unreadable"] : ["ok", "error_found", "unreadable"];
  if (typeof d.status !== "string" || !allowed.includes(d.status)) return null;
  if (!Array.isArray(d.steps)) return null;

  const steps: CheckStep[] = [];
  for (const raw of d.steps) {
    if (typeof raw !== "object" || raw === null) return null;
    const s = raw as Record<string, unknown>;
    if (typeof s.text !== "string" || typeof s.isCorrect !== "boolean") return null;
    if (s.text.trim() === "") continue;
    steps.push({ index: steps.length + 1, text: s.text.trim(), isCorrect: s.isCorrect });
  }

  const text = (value: unknown) =>
    typeof value === "string" && value.trim() !== "" ? value.trim() : null;
  const topic = text(d.topic) ?? "";

  // Фото не читается — шаги и ответ не показываем.
  if (d.status === "unreadable" || steps.length === 0) {
    return { status: "unreadable", topic, steps: [], wrongStep: null, hint: null, answer: null };
  }

  // В режиме «Я застрял(а)» ответ задачи не передаём в браузер совсем.
  const answer = mode === "stuck" ? null : text(d.answer);
  const firstWrong = steps.find((s) => !s.isCorrect)?.index ?? null;

  if (d.status === "next_step" && firstWrong === null) {
    // Написанные шаги верны, решение не закончено: подсказка к следующему шагу.
    return {
      status: "next_step",
      topic,
      steps: steps.map((s) => ({ ...s, isCorrect: true })),
      wrongStep: null,
      hint: text(d.hint) ?? "Посмотри на последнюю строку: какое правило или действие можно применить дальше?",
      answer: null,
    };
  }

  if (d.status === "ok" || firstWrong === null) {
    // Все шаги верны: неверного шага и подсказки нет.
    return {
      status: "ok",
      topic,
      steps: steps.map((s) => ({ ...s, isCorrect: true })),
      wrongStep: null,
      hint: null,
      answer,
    };
  }

  // Есть ошибка: неверный шаг — первый, помеченный как неверный.
  return {
    status: "error_found",
    topic,
    steps,
    wrongStep: firstWrong,
    hint: text(d.hint) ?? "Перепроверь этот шаг: сравни его с предыдущей строкой.",
    answer,
  };
}
