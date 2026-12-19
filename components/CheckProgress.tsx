"use client";

import { useEffect, useState } from "react";
import type { CheckMode } from "@/lib/checkResult";

// Что видит ученик, пока ИИ думает (добавлено по отзыву тестера).
// Gemini не сообщает, чем занят прямо сейчас, поэтому пункты переключаются по времени.
// Последний пункт остаётся, пока не придёт настоящий ответ.

const STAGES: Record<CheckMode, string[]> = {
  check: ["Рассматриваю задачу", "Анализирую решение", "Ищу ошибку", "Почти готово"],
  stuck: ["Рассматриваю задачу", "Проверяю написанные шаги", "Думаю над следующим шагом", "Почти готово"],
};
// На какой секунде начинается каждый пункт.
const STARTS = [0, 3, 7, 13];
const SLOW_AFTER = 30;

export default function CheckProgress({ mode }: { mode: CheckMode }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(timer);
  }, []);

  const current = STARTS.filter((s) => seconds >= s).length - 1;

  return (
    <section aria-label="Ход проверки" className="inset-panel flex flex-col gap-3 p-4">
      <ol className="flex flex-col gap-3">
        {STAGES[mode].map((title, i) => (
          <li
            key={title}
            className={`flex items-center gap-3 ${i === current ? "font-bold" : "text-muted"}`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center border-2 border-ink text-sm font-bold ${
                i < current ? "bg-ink text-paper" : ""
              }`}
            >
              {i < current ? "✓" : i + 1}
            </span>
            <span>{title}</span>
            {i === current && <span className="spinner" />}
          </li>
        ))}
      </ol>
      <p role="status" className="text-sm text-muted">
        {seconds < SLOW_AFTER
          ? "Обычно это меньше 30 секунд."
          : "ИИ сейчас загружен, нужно ещё немного времени. Не закрывай страницу."}
      </p>
    </section>
  );
}
