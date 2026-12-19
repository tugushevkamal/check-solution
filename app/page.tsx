import Link from "next/link";
import FeedbackLink from "@/components/FeedbackLink";
import PixelIcon from "@/components/PixelIcon";
import StepMeter from "@/components/StepMeter";

// Лендинг — главная страница (шаг 1 User Flow и эскиз из Concept Pack):
// заголовок, кнопка «Проверить задачу», пример «до / после», 3 преимущества.

const LINES = ["2x + 3 = 11", "2x = 11 + 3", "2x = 14", "x = 7"];
const WRONG_LINE = 1; // вторая строка: при переносе не поменяли знак

const ADVANTAGES = [
  { icon: "target", title: "Покажет шаг с ошибкой", text: "Не просто «неправильно», а в какой строке решения ошибка." },
  { icon: "bulb", title: "Сначала подсказка", text: "Исправишь решение своими силами. Ответ откроется только по кнопке." },
  { icon: "question", title: "Застрял(а)? Подскажем шаг", text: "Сфоткай недорешённую задачу — подскажем только следующий шаг, без ответа." },
  { icon: "lock", title: "Фото не сохраняем", text: "Без регистрации. Фото нужно только для проверки — его читает ИИ Gemini от Google." },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-6 py-12">
      <section className="flex flex-col items-center gap-6 text-center">
        <p className="ticker w-full">Проверь решение • математика • 9–10 класс</p>
        <h1 className="title text-6xl text-balance sm:text-8xl">Сфоткай задачу&nbsp;— найдём ошибку</h1>
        <p className="max-w-xl text-pretty text-muted">
          Сфоткай решённую задачу: покажу, где ошибка, без готового ответа.
        </p>
        <Link
          href="/check"
          className="btn btn-primary px-8 text-lg"
        >
          Проверить задачу
        </Link>
      </section>

      {/* Пример «до / после» нарисован стилями, это не настоящее фото */}
      <section aria-label="Пример проверки" className="grid gap-6 sm:grid-cols-2">
        <figure className="flex flex-col gap-3">
          <figcaption className="text-center font-semibold">До: твоё решение</figcaption>
          <div className="inset-panel flex flex-1 items-center justify-center p-6">
            <div
              className="w-full max-w-56 -rotate-3 border-2 border-ink bg-paper p-5 text-xl leading-10 text-ink italic"
              style={{
                backgroundImage:
                  "linear-gradient(#d3c7b4 1px, transparent 1px), linear-gradient(90deg, #d3c7b4 1px, transparent 1px)",
                backgroundSize: "20px 20px",
              }}
            >
              {LINES.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
        </figure>
        <figure className="flex flex-col gap-3">
          <figcaption className="text-center font-semibold">После: видно, где ошибка</figcaption>
          <div className="screen flex flex-1 flex-col gap-3 p-4">
            <p className="flex items-center justify-between text-sm" aria-hidden="true">
              <span>ШАГИ</span>
              <StepMeter total={LINES.length} wrong={WRONG_LINE + 1} />
            </p>
            <ol className="flex flex-col gap-2">
            {LINES.map((line, i) => (
              <li
                key={line}
                className={`px-4 py-2 ${
                  i === WRONG_LINE ? "step-wrong" : "screen-row"
                }`}
              >
                <span className="font-mono">
                  {i + 1}. {line}
                </span>
                {i === WRONG_LINE && (
                  <span className="block text-sm font-semibold text-signal">Похоже, ошибка здесь</span>
                )}
              </li>
            ))}
            </ol>
          </div>
        </figure>
      </section>

      <section aria-label="Преимущества" className="grid gap-4 sm:grid-cols-2">
        {ADVANTAGES.map((a) => (
          <div key={a.title} className="card flex flex-col gap-2 p-5">
            <PixelIcon name={a.icon} size={44} />
            <h2 className="title mt-2 text-2xl">{a.title}</h2>
            <p className="text-sm text-muted">{a.text}</p>
          </div>
        ))}
      </section>

      <footer className="flex flex-col items-center gap-4 text-center text-sm text-muted">
        <FeedbackLink />
        <p>Результат — подсказка ИИ, а не оценка. ИИ тоже может ошибаться.</p>
      </footer>
    </main>
  );
}
