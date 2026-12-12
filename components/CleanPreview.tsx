"use client";

import type { CleanResult } from "@/lib/cleanPhoto";

// Фото «до» и «после» рядом + раскрывающийся блок «Как обработано фото»
// с картинкой каждого этапа очистки (режим debug).
// Обычные <img>: фото существуют только в памяти браузера, next/image тут не подходит.
/* eslint-disable @next/next/no-img-element */

type Props = {
  beforeUrl: string;
  cleaned: CleanResult | null; // null — пока очистка идёт
};

export default function CleanPreview({ beforeUrl, cleaned }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <figure className="flex flex-col gap-2">
          <figcaption className="font-semibold">До</figcaption>
          <img src={beforeUrl} alt="Фото до обработки" className="w-full rounded-xl border border-slate-200 bg-white" />
        </figure>
        <figure className="flex flex-col gap-2">
          <figcaption className="font-semibold">После</figcaption>
          {cleaned ? (
            <img src={cleaned.url} alt="Фото после очистки" className="w-full rounded-xl border border-slate-200 bg-white" />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white text-slate-500">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
              Очищаю фото…
            </div>
          )}
        </figure>
      </div>

      {cleaned && (
        <details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold text-blue-700">Как обработано фото</summary>
          <ol className="mt-4 flex flex-col gap-6">
            {cleaned.debug.map((step) => (
              <li key={step.title} className="flex flex-col gap-2">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-sm text-slate-600">{step.description}</p>
                <img src={step.url} alt={step.title} className="w-full rounded-lg border border-slate-200" />
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
