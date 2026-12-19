"use client";

import { useState } from "react";
import type { CheckResult } from "@/lib/checkResult";
import FeedbackLink from "./FeedbackLink";
import PixelIcon from "./PixelIcon";
import StepMeter from "./StepMeter";

// Экран результата (шаги 4–7 User Flow из Concept Pack):
// шаги карточками, неверный выделен → «Подсказка» (главная кнопка) → «Показать ответ»
// → «Проверить исправленное». Ответ скрыт, пока ученик сам не нажмёт кнопку.
// Функция 3 «Я застрял(а)»: статус next_step — шаги без выделения, подсказка к следующему
// шагу и кнопка «Сфотографировать продолжение». Ответа в этом режиме нет вообще.
// Подсказка и ответ живут только в памяти вкладки, никуда не сохраняются.

type Props = {
  result: CheckResult; // ok, error_found или next_step — «не читается» показывается на экране загрузки
  fixedAfterError: boolean; // ученик исправил ошибку после прошлой проверки
  onRetake: () => void; // «Проверить исправленное»
  onContinue: () => void; // «Сфотографировать продолжение» (после подсказки следующего шага)
  onReshoot: () => void; // «Переснять фото» — ИИ прочитал неточно
  onNewTask: () => void; // «Проверить другую задачу»
};

export default function ResultView({ result, fixedAfterError, onRetake, onContinue, onReshoot, onNewTask }: Props) {
  const [hintShown, setHintShown] = useState(false);
  const [answerShown, setAnswerShown] = useState(false);
  const hasError = result.status === "error_found";
  const isNextStep = result.status === "next_step";

  return (
    <div className="flex flex-col gap-5">
      {/* Заголовок результата. Это подсказка ИИ, а не оценка — пишем «Похоже». */}
      <header className="flex flex-col gap-3">
        <span className="chip">
          Подсказка ИИ, а не оценка
        </span>
        <h1 className="title text-5xl sm:text-6xl">
          {hasError
            ? `Похоже, ошибка в шаге ${result.wrongStep}`
            : isNextStep
              ? "Что делать дальше"
              : "Похоже, все шаги верны"}
        </h1>
        {fixedAfterError && !hasError && (
          <p className="alert alert-success font-medium">
            Ты нашёл(ла) и исправил(а) ошибку сам(а)!
          </p>
        )}
        {result.topic && <p className="text-muted">Тема: {result.topic}</p>}
        <p className="flex items-center justify-between border-y-[3px] border-dotted border-ink py-2 text-sm font-semibold">
          <span>Шагов: {result.steps.length}</span>
          <StepMeter total={result.steps.length} wrong={hasError ? result.wrongStep : null} />
        </p>
      </header>

      {/* Шаги решения карточками. Выделяем только шаг с ошибкой — без «верно/неверно» у остальных. */}
      <ol className="flex flex-col gap-4">
        {result.steps.map((step) => {
          const isWrong = hasError && step.index === result.wrongStep;
          return (
            <li
              key={step.index}
              className={`flex items-start gap-3 p-4 ${
                isWrong ? "step-wrong" : "card"
              }`}
            >
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center text-sm font-bold ${
                  isWrong ? "bg-signal text-screen" : "bg-ink text-paper"
                }`}
              >
                {step.index}
              </span>
              <div className="flex flex-col gap-1">
                <p className="font-mono text-lg break-words">{step.text}</p>
                {isWrong && (
                  <p className="text-sm font-semibold text-signal">Похоже, ошибка здесь</p>
                )}
              </div>
            </li>
          );
        })}
        {/* Место для следующего шага, который ученик напишет сам */}
        {isNextStep && (
          <li className="inset-panel flex items-center gap-3 p-4 text-muted">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-dashed border-ink text-sm font-bold">
              {result.steps.length + 1}
            </span>
            <p>Следующий шаг — твой</p>
          </li>
        )}
      </ol>
      <p className="text-sm text-muted">
        Так ИИ прочитал твоё фото. Есть неточность?{" "}
        <button type="button" onClick={onReshoot} className="cursor-pointer underline underline-offset-4">
          Переснять фото
        </button>
      </p>

      {/* «Я застрял(а)»: подсказка к следующему шагу сразу, без готового результата и ответа */}
      {isNextStep && result.hint && (
        <>
          <section className="alert alert-success flex flex-col gap-2">
            <h2 className="flex items-center gap-3 font-bold">
              <PixelIcon name="bulb" />
              Подсказка к шагу {result.steps.length + 1}
            </h2>
            <p>{result.hint}</p>
            <p className="text-sm">Это подсказка ИИ, а не оценка. ИИ тоже может ошибаться.</p>
          </section>
          <button type="button" onClick={onContinue} className="btn btn-primary text-lg">
            <PixelIcon name="camera" />
            Сфотографировать продолжение
          </button>
        </>
      )}

      {/* Подсказка — главная кнопка. Без готового ответа. */}
      {hasError && !hintShown && (
        <button
          type="button"
          onClick={() => setHintShown(true)}
          className="btn btn-primary text-lg"
        >
          <PixelIcon name="bulb" />
          Подсказка
        </button>
      )}
      {hasError && hintShown && result.hint && (
        <section className="alert alert-success flex flex-col gap-2">
          <h2 className="flex items-center gap-3 font-bold">
            <PixelIcon name="bulb" />
            Подсказка к шагу {result.wrongStep}
          </h2>
          <p>{result.hint}</p>
          <p className="text-sm">Это подсказка ИИ, а не оценка. ИИ тоже может ошибаться.</p>
        </section>
      )}

      {/* Ответ — только по отдельной кнопке. */}
      {result.answer &&
        (answerShown ? (
          <section className="card flex flex-col gap-1 p-5">
            <h2 className="text-sm font-semibold text-muted">Ответ по мнению ИИ</h2>
            <p className="font-mono text-xl font-bold">{result.answer}</p>
            <p className="text-sm text-muted">Сравни со своим ответом. ИИ тоже может ошибаться.</p>
          </section>
        ) : (
          <button
            type="button"
            onClick={() => setAnswerShown(true)}
            className="btn"
          >
            Показать ответ
          </button>
        ))}

      {/* После подсказки или ответа — предлагаем исправить и проверить заново. */}
      {hasError && (hintShown || answerShown) && (
        <button
          type="button"
          onClick={onRetake}
          className="btn btn-primary"
        >
          <PixelIcon name="camera" />
          Проверить исправленное
        </button>
      )}

      <button
        type="button"
        onClick={onNewTask}
        className="link-btn"
      >
        Проверить другую задачу
      </button>

      <FeedbackLink />
    </div>
  );
}
