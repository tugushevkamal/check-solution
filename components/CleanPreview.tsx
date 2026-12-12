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
          <img src={beforeUrl} alt="Фото до обработки" className="card w-full" />
        </figure>
        <figure className="flex flex-col gap-2">
          <figcaption className="font-semibold">После</figcaption>
          {cleaned ? (
            <img src={cleaned.url} alt="Фото после очистки" className="card w-full" />
          ) : (
            <div className="inset-panel flex aspect-[4/3] items-center justify-center gap-3 text-muted">
              <span className="spinner" />
              Очищаю фото…
            </div>
          )}
        </figure>
      </div>

      {cleaned && (
        <details className="card p-5">
          <summary className="cursor-pointer font-semibold underline underline-offset-4">Как обработано фото</summary>
          <ol className="mt-4 flex flex-col gap-6">
            {cleaned.debug.map((step) => (
              <li key={step.title} className="flex flex-col gap-2">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-sm text-muted">{step.description}</p>
                <img src={step.url} alt={step.title} className="w-full border border-ink" />
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
