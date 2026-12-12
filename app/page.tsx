import Link from "next/link";
import FeedbackLink from "@/components/FeedbackLink";

// Лендинг — главная страница (шаг 1 User Flow и эскиз из Concept Pack):
// заголовок, кнопка «Проверить задачу», пример «до / после», 3 преимущества.

const LINES = ["2x + 3 = 11", "2x = 11 + 3", "2x = 14", "x = 7"];
const WRONG_LINE = 1; // вторая строка: при переносе не поменяли знак

const ADVANTAGES = [
  { icon: "🎯", title: "Покажет шаг с ошибкой", text: "Не просто «неправильно», а в какой строке решения ошибка." },
  { icon: "💡", title: "Сначала подсказка", text: "Исправишь решение своими силами. Ответ откроется только по кнопке." },
  { icon: "🔒", title: "Фото не сохраняем", text: "Без регистрации. Фото нужно только для проверки — его читает ИИ Gemini от Google." },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-6 py-12">
      <section className="flex flex-col items-center gap-5 text-center">
        <p className="font-semibold text-blue-700">Проверь решение · математика, 9–10 класс</p>
        <h1 className="text-4xl font-bold sm:text-5xl">Сфоткай задачу — найдём ошибку</h1>
        <p className="max-w-xl text-lg text-slate-600">
          Сфоткай решённую задачу: покажу, где ошибка, без готового ответа.
        </p>
        <Link
          href="/check"
          className="rounded-xl bg-blue-600 px-8 py-4 text-lg font-semibold text-white hover:bg-blue-700"
        >
          Проверить задачу
        </Link>
      </section>

      {/* Пример «до / после» нарисован стилями, это не настоящее фото */}
      <section aria-label="Пример проверки" className="grid gap-6 sm:grid-cols-2">
        <figure className="flex flex-col gap-3">
          <figcaption className="text-center font-semibold">До: твоё решение</figcaption>
          <div className="flex flex-1 items-center justify-center rounded-2xl bg-stone-600 p-6">
            <div
              className="w-full max-w-56 -rotate-3 bg-amber-50 p-5 text-2xl leading-10 text-indigo-900 italic shadow-lg"
              style={{
                backgroundImage:
                  "linear-gradient(#c7d2fe 1px, transparent 1px), linear-gradient(90deg, #c7d2fe 1px, transparent 1px)",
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
          <ol className="flex flex-1 flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4">
            {LINES.map((line, i) => (
              <li
                key={line}
                className={`rounded-lg border-2 px-4 py-2 ${
                  i === WRONG_LINE ? "border-red-400 bg-red-50" : "border-slate-200"
                }`}
              >
                <span className="font-mono">
                  {i + 1}. {line}
                </span>
                {i === WRONG_LINE && (
                  <span className="block text-sm font-medium text-red-700">Похоже, ошибка здесь</span>
                )}
              </li>
            ))}
          </ol>
        </figure>
      </section>

      <section aria-label="Преимущества" className="grid gap-4 sm:grid-cols-3">
        {ADVANTAGES.map((a) => (
          <div key={a.title} className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-5">
            <span className="text-3xl" aria-hidden="true">{a.icon}</span>
            <h2 className="font-semibold">{a.title}</h2>
            <p className="text-sm text-slate-600">{a.text}</p>
          </div>
        ))}
      </section>

      <footer className="flex flex-col items-center gap-4 text-center text-sm text-slate-500">
        <FeedbackLink />
        <p>Результат — подсказка ИИ, а не оценка. ИИ тоже может ошибаться.</p>
      </footer>
    </main>
  );
}
