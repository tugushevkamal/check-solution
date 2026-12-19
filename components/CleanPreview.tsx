"use client";

import type { CleanResult } from "@/lib/cleanPhoto";

// Фото «до» и «после» рядом, одна фраза «зачем это» и раскрывающийся блок
// с картинкой каждого этапа очистки (режим debug) — для тех, кому интересно.
// Обычные <img>: фото существуют только в памяти браузера, next/image тут не подходит.
/* eslint-disable @next/next/no-img-element */

type Props = {
  beforeUrl: string;
  cleaned: CleanResult | null; // null — пока очистка идёт
  sizeInfo: string; // «Сжато: 3 МБ → 300 КБ…» — техническая строка, прячем внутрь блока
};

export default function CleanPreview({ beforeUrl, cleaned, sizeInfo }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 items-start gap-3">
        <figure className="flex flex-col gap-2">
          <figcaption className="font-semibold">До</figcaption>
          <img src={beforeUrl} alt="Фото до обработки" className="card w-full" />
        </figure>
        <figure className="flex flex-col gap-2">
          <figcaption className="font-semibold">После</figcaption>
          {cleaned ? (
            <img src={cleaned.url} alt="Фото после очистки" className="card w-full" />
          ) : (
            <div className="inset-panel flex aspect-[4/3] items-center justify-center">
              <span className="spinner" />
            </div>
          )}
        </figure>
      </div>
      <p>Убираем тени и фон, чтобы ИИ лучше прочитал твой почерк.</p>

      {cleaned && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted underline underline-offset-4">
            Как обработано фото
          </summary>
          <p className="mt-4 text-muted">{sizeInfo}</p>
          <ol className="mt-4 flex flex-col gap-6">
            {cleaned.debug.map((step) => (
              <li key={step.title} className="flex flex-col gap-2">
                <h3 className="font-semibold">{step.title}</h3>
                <p className="text-muted">{step.description}</p>
                <img src={step.url} alt={step.title} className="w-full border border-ink" />
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
