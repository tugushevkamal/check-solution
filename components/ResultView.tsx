"use client";

import { useState } from "react";
import type { CheckResult } from "@/lib/checkResult";
import FeedbackLink from "./FeedbackLink";

// Экран результата (шаги 4–7 User Flow из Concept Pack):
// шаги карточками, неверный выделен → «Подсказка» (главная кнопка) → «Показать ответ»
// → «Проверить исправленное». Ответ скрыт, пока ученик сам не нажмёт кнопку.
// Подсказка и ответ живут только в памяти вкладки, никуда не сохраняются.

type Props = {
  result: CheckResult; // только ok или error_found — «не читается» показывается на экране загрузки
  fixedAfterError: boolean; // ученик исправил ошибку после прошлой проверки
  onRetake: () => void; // «Проверить исправленное»
  onNewTask: () => void; // «Проверить другую задачу»
};

export default function ResultView({ result, fixedAfterError, onRetake, onNewTask }: Props) {
  const [hintShown, setHintShown] = useState(false);
  const [answerShown, setAnswerShown] = useState(false);
  const hasError = result.status === "error_found";

  return (
    <div className="flex flex-col gap-5">
      {/* Заголовок результата. Это подсказка ИИ, а не оценка — пишем «Похоже». */}
      <header className="flex flex-col gap-2">
        <span className="w-fit rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">
          Подсказка ИИ, а не оценка
        </span>
        <h1 className="text-2xl font-bold">
          {hasError ? `Похоже, ошибка в шаге ${result.wrongStep}` : "Похоже, все шаги верны"}
        </h1>
        {fixedAfterError && !hasError && (
          <p className="rounded-xl bg-green-50 p-3 font-medium text-green-900">
            🎉 Ты нашёл(ла) и исправил(а) ошибку сам(а)!
          </p>
        )}
        {result.topic && <p className="text-slate-600">Тема: {result.topic}</p>}
      </header>

      {/* Шаги решения карточками. Выделяем только шаг с ошибкой — без «верно/неверно» у остальных. */}
      <ol className="flex flex-col gap-3">
        {result.steps.map((step) => {
          const isWrong = hasError && step.index === result.wrongStep;
          return (
            <li
              key={step.index}
              className={`flex items-start gap-3 rounded-xl border-2 p-4 ${
                isWrong ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  isWrong ? "bg-red-500 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {step.index}
              </span>
              <div className="flex flex-col gap-1">
                <p className="font-mono text-lg break-words">{step.text}</p>
                {isWrong && (
                  <p className="text-sm font-medium text-red-700">Похоже, ошибка здесь</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Подсказка — главная кнопка. Без готового ответа. */}
      {hasError && !hintShown && (
        <button
          type="button"
          onClick={() => setHintShown(true)}
          className="rounded-xl bg-blue-600 px-6 py-4 text-lg font-semibold text-white hover:bg-blue-700"
        >
          💡 Подсказка
        </button>
      )}
      {hasError && hintShown && result.hint && (
        <section className="flex flex-col gap-2 rounded-xl border-2 border-blue-300 bg-blue-50 p-4">
          <h2 className="font-semibold text-blue-900">💡 Подсказка к шагу {result.wrongStep}</h2>
          <p className="text-blue-950">{result.hint}</p>
          <p className="text-sm text-blue-800">Это подсказка ИИ, а не оценка. ИИ тоже может ошибаться.</p>
        </section>
      )}

      {/* Ответ — только по отдельной кнопке. */}
      {result.answer &&
        (answerShown ? (
          <section className="flex flex-col gap-1 rounded-xl border border-slate-300 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-500">Ответ по мнению ИИ</h2>
            <p className="font-mono text-xl font-bold">{result.answer}</p>
            <p className="text-sm text-slate-600">Сравни со своим ответом. ИИ тоже может ошибаться.</p>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setAnswerShown(true)}
            className="rounded-xl border-2 border-slate-300 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-100"
          >
            Показать ответ
          </button>
        ))}

      {/* После подсказки или ответа — предлагаем исправить и проверить заново. */}
      {hasError && (hintShown || answerShown) && (
        <button
          type="button"
          onClick={onRetake}
          className="rounded-xl bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700"
        >
          📸 Проверить исправленное
        </button>
      )}

      <button
        type="button"
        onClick={onNewTask}
        className="self-center text-sm font-medium text-slate-600 underline hover:text-slate-900"
      >
        Проверить другую задачу
      </button>

      <FeedbackLink />
    </div>
  );
}
