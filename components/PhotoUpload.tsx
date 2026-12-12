"use client";
// "use client" — этот компонент работает в браузере: ему нужны кнопки,
// выбор файла, память (useState) и OpenCV.js.
//
// Весь путь ученика на странице /check:
// загрузка фото → очистка → «Проверить» → экран результата (ResultView)
// → «Проверить исправленное» → новое фото → проверка запускается сама.
// Все данные живут только в памяти вкладки (useState) и нигде не сохраняются.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { compressImage, formatSize, type CompressedImage } from "@/lib/compressImage";
import { loadOpenCV, type OpenCV } from "@/lib/opencv";
import { cleanPhoto, type CleanResult } from "@/lib/cleanPhoto";
import { checkPhoto } from "@/lib/checkPhoto";
import type { CheckResult } from "@/lib/checkResult";
import CleanPreview from "./CleanPreview";
import ResultView from "./ResultView";

type Photo = CompressedImage & { originalSize: number };
type CvState = { status: "loading" } | { status: "ready"; cv: OpenCV } | { status: "error"; message: string };

export default function PhotoUpload() {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  // «Флажок» идущей проверки. В отличие от useState, меняется мгновенно,
  // поэтому два быстрых нажатия подряд не отправят два запроса.
  const checkingRef = useRef(false);
  const isPhone = useIsTouchScreen();
  const [cvState, setCvState] = useState<CvState>({ status: "loading" });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [cleaned, setCleaned] = useState<CleanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "compress" | "clean" | "check">(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  // Номер шага, который ученик исправляет (режим «Проверить исправленное»), или null.
  const [retakeStep, setRetakeStep] = useState<number | null>(null);
  // Сколько проверок было — чтобы экран результата каждый раз начинался заново
  // (подсказка и ответ снова скрыты).
  const [checkCount, setCheckCount] = useState(0);

  // Как только страница открылась — начинаем грузить OpenCV.js.
  useEffect(() => {
    let cancelled = false;
    loadOpenCV().then(
      (cv) => !cancelled && setCvState({ status: "ready", cv }),
      (e: Error) => !cancelled && setCvState({ status: "error", message: e.message }),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  // Освобождаем временные ссылки на старые фото — они нигде не остаются.
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);
  useEffect(() => () => {
    if (cleaned) URL.revokeObjectURL(cleaned.url);
  }, [cleaned]);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // чтобы можно было выбрать тот же файл ещё раз
    if (!file || cvState.status !== "ready") return;

    setError(null);
    setPhoto(null);
    setCleaned(null);
    setResult(null);
    setCheckError(null);
    if (!file.type.startsWith("image/")) {
      setError("Это не фото. Выберите картинку (JPG или PNG).");
      return;
    }

    let clean: CleanResult;
    try {
      setBusy("compress");
      const compressed = await compressImage(file);
      setPhoto({ ...compressed, originalSize: file.size });

      setBusy("clean");
      clean = await cleanPhoto(cvState.cv, compressed.blob);
      setCleaned(clean);
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("Не получилось")
          ? e.message
          : "Не получилось обработать фото. Сфотографируйте при хорошем свете, без наклона.",
      );
      return;
    } finally {
      setBusy(null);
    }

    // Режим «Проверить исправленное»: проверка запускается сама, без кнопки.
    if (retakeStep !== null) await runCheck(clean.blob);
  }

  // Отправляем очищенное фото на сервер, а он — в Gemini.
  async function runCheck(blob: Blob) {
    if (checkingRef.current) return; // кнопка не сработает дважды
    checkingRef.current = true;
    setBusy("check");
    setResult(null);
    setCheckError(null);
    try {
      setResult(await checkPhoto(blob));
      setCheckCount((n) => n + 1);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : "Что-то пошло не так. Попробуйте ещё раз.");
    } finally {
      checkingRef.current = false;
      setBusy(null);
    }
  }

  // «Проверить исправленное»: запоминаем номер шага и ждём новое фото.
  function startRetake() {
    setRetakeStep(result?.wrongStep ?? null);
    resetPhoto();
    window.scrollTo({ top: 0 });
  }

  // «Проверить другую задачу»: начинаем с чистого листа.
  function startNewTask() {
    setRetakeStep(null);
    resetPhoto();
    window.scrollTo({ top: 0 });
  }

  function resetPhoto() {
    setPhoto(null);
    setCleaned(null);
    setResult(null);
    setError(null);
    setCheckError(null);
  }

  // Есть понятный результат — показываем экран результата.
  if (result && result.status !== "unreadable") {
    return (
      <ResultView
        key={checkCount}
        result={result}
        fixedAfterError={retakeStep !== null}
        onRetake={startRetake}
        onNewTask={startNewTask}
      />
    );
  }

  const buttonText =
    cvState.status === "loading"
      ? "Подождите, загружается OpenCV.js…"
      : busy === "compress"
        ? "Сжимаю фото…"
        : busy === "clean"
          ? "Очищаю фото…"
          : busy === "check"
            ? "Идёт проверка…"
          : photo
            ? "Выбрать другое фото"
            : "Выбрать фото";

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold">
        {retakeStep !== null ? "Проверим исправленное решение" : "Загрузи фото решения"}
      </h1>

      {/* Напоминание в режиме «Проверить исправленное» */}
      {retakeStep !== null && (
        <p className="rounded-xl border border-green-300 bg-green-50 p-4 font-medium text-green-900">
          ✏️ Исправь шаг {retakeStep} в тетради и сфотографируй заново. Проверка запустится сама.
        </p>
      )}

      {/* Предупреждение о личных данных — обязательное правило проекта */}
      <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 font-medium text-amber-900">
        ⚠️ Закройте на фото имя, класс и другие личные данные
      </p>

      {/* Индикатор загрузки OpenCV.js */}
      {cvState.status === "loading" && (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-blue-50 p-4 text-blue-900">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-blue-300 border-t-blue-700" />
          <span>
            Загружаю OpenCV.js — библиотеку для обработки фото (~10 МБ). Обычно это 5–20 секунд.
          </span>
        </div>
      )}
      {cvState.status === "error" && (
        <div className="flex flex-col items-start gap-3 rounded-xl bg-red-50 p-4 text-red-800">
          <p>{cvState.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
          >
            Попробовать снова
          </button>
        </div>
      )}

      {/* Настоящие поля выбора файла спрятаны, вместо них — красивые кнопки.
          capture="environment" просит телефон сразу открыть заднюю камеру. */}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleFile}
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={cvState.status !== "ready" || busy !== null}
          className="flex-1 rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {buttonText}
        </button>
        {isPhone && cvState.status === "ready" && busy === null && (
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex-1 rounded-xl border-2 border-blue-600 px-6 py-3 font-semibold text-blue-700 hover:bg-blue-50"
          >
            📷 Сфотографировать
          </button>
        )}
      </div>

      {error && <p className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}

      {photo && (
        <p className="text-sm text-slate-600">
          Сжато: {formatSize(photo.originalSize)} → {formatSize(photo.blob.size)} · {photo.width}×
          {photo.height} пикселей
        </p>
      )}

      {photo && <CleanPreview beforeUrl={photo.url} cleaned={cleaned} />}

      {cleaned && !result && (
        <button
          type="button"
          onClick={() => runCheck(cleaned.blob)}
          disabled={busy !== null}
          className="rounded-xl bg-green-600 px-6 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
        >
          {busy === "check" ? "Проверяю…" : checkError ? "Попробовать снова" : "Проверить"}
        </button>
      )}

      {/* Что видит ученик, пока Gemini думает */}
      {busy === "check" && (
        <div role="status" className="flex items-center gap-3 rounded-xl bg-green-50 p-4 text-green-900">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-green-300 border-t-green-700" />
          <span>ИИ проверяет каждый шаг. Обычно это 10–40 секунд.</span>
        </div>
      )}

      {checkError && <p className="rounded-xl bg-red-50 p-4 text-red-800">{checkError}</p>}

      {/* Фото не читается — просим переснять */}
      {result?.status === "unreadable" && (
        <p className="rounded-xl bg-amber-50 p-4 text-amber-900">
          Не получилось прочитать решение. Сфотографируйте при хорошем свете, без наклона.
        </p>
      )}

      {retakeStep !== null && (
        <button
          type="button"
          onClick={startNewTask}
          className="self-center text-sm font-medium text-slate-600 underline hover:text-slate-900"
        >
          Проверить другую задачу
        </button>
      )}
    </div>
  );
}

// Кнопку «Сфотографировать» показываем только на телефоне/планшете
// (там, где экран нажимают пальцем). На компьютере она открыла бы просто выбор файла.
const TOUCH_QUERY = "(pointer: coarse)";

function subscribeTouch(onChange: () => void) {
  const media = window.matchMedia(TOUCH_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsTouchScreen(): boolean {
  return useSyncExternalStore(
    subscribeTouch,
    () => window.matchMedia(TOUCH_QUERY).matches, // в браузере
    () => false, // на сервере экрана нет
  );
}
