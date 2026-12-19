"use client";
// "use client" — этот компонент работает в браузере: ему нужны кнопки,
// выбор файла, память (useState) и OpenCV.js.
//
// Весь путь ученика на странице /check:
// загрузка фото → очистка → «Проверить» → экран результата (ResultView)
// → «Проверить исправленное» → новое фото → проверка запускается сама.
// Функция 3: вместо «Проверить» можно нажать «Я застрял(а)» → подсказка следующего шага
// → «Сфотографировать продолжение» → новое фото → снова «Проверить» или «Я застрял(а)».
// Все данные живут только в памяти вкладки (useState) и нигде не сохраняются.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { compressImage, formatSize, type CompressedImage } from "@/lib/compressImage";
import { loadOpenCV, type OpenCV } from "@/lib/opencv";
import { cleanPhoto, type CleanResult } from "@/lib/cleanPhoto";
import { checkPhoto } from "@/lib/checkPhoto";
import type { CheckMode, CheckResult } from "@/lib/checkResult";
import CheckProgress from "./CheckProgress";
import CleanPreview from "./CleanPreview";
import PixelIcon from "./PixelIcon";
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
  // Какой кнопкой отправили последний запрос: «Проверить» или «Я застрял(а)».
  const [lastMode, setLastMode] = useState<CheckMode>("check");
  // Ученик получил подсказку следующего шага и дописывает решение.
  const [afterHint, setAfterHint] = useState(false);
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
  async function runCheck(blob: Blob, mode: CheckMode = "check") {
    if (checkingRef.current) return; // кнопка не сработает дважды
    checkingRef.current = true;
    setLastMode(mode);
    setBusy("check");
    setResult(null);
    setCheckError(null);
    try {
      setResult(await checkPhoto(blob, mode));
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
    setAfterHint(false);
    setRetakeStep(result?.wrongStep ?? null);
    resetPhoto();
    window.scrollTo({ top: 0 });
  }

  // «Переснять фото»: ИИ прочитал неточно, та же задача снимается заново.
  function startReshoot() {
    resetPhoto();
    window.scrollTo({ top: 0 });
  }

  // «Проверить другую задачу»: начинаем с чистого листа.
  function startNewTask() {
    setAfterHint(false);
    setRetakeStep(null);
    resetPhoto();
    window.scrollTo({ top: 0 });
  }

  // «Сфотографировать продолжение» после подсказки следующего шага.
  function startContinue() {
    setAfterHint(true);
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
        onContinue={startContinue}
        onReshoot={startReshoot}
        onNewTask={startNewTask}
      />
    );
  }

  const buttonText =
    cvState.status === "loading"
      ? "Подождите, загружаю…"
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
      <h1 className="title text-5xl sm:text-6xl">
        {retakeStep !== null
          ? "Проверим исправленное решение"
          : afterHint
            ? "Продолжим решение"
            : "Загрузи фото решения"}
      </h1>

      {/* Напоминание в режиме «Проверить исправленное» */}
      {retakeStep !== null && (
        <p className="alert alert-success font-medium">
          Исправь шаг {retakeStep} в тетради и сфотографируй заново. Проверка запустится сама.
        </p>
      )}

      {/* Напоминание после подсказки следующего шага */}
      {afterHint && retakeStep === null && (
        <p className="alert alert-success font-medium">
          Допиши следующий шаг в тетради и сфотографируй решение. Потом нажми «Проверить» или снова
          «Я застрял(а)».
        </p>
      )}

      {/* Предупреждение о личных данных — обязательное правило проекта */}
      <p className="alert alert-warning flex items-center gap-4 font-semibold">
        <PixelIcon name="warning" size={33} />
        Закройте на фото имя, класс и другие личные данные
      </p>

      {/* Индикатор загрузки OpenCV.js */}
      {cvState.status === "loading" && (
        <div role="status" className="inset-panel flex items-center gap-3 p-4">
          <span className="spinner" />
          <span>
            Готовлю обработку фото. Обычно это 5–20 секунд.
          </span>
        </div>
      )}
      {cvState.status === "error" && (
        <div className="alert alert-error flex flex-col items-start gap-3">
          <p>{cvState.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn"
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
          className={`btn flex-1 ${photo ? "" : "btn-primary"}`}
        >
          {buttonText}
        </button>
        {isPhone && cvState.status === "ready" && busy === null && (
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="btn flex-1"
          >
            <PixelIcon name="camera" />
            Сфотографировать
          </button>
        )}
      </div>

      {error && <p className="alert alert-error">{error}</p>}

      {/* Советы, как снять, — пока фото не выбрано */}
      {!photo && cvState.status === "ready" && (
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="font-bold">Чтобы ИИ точно прочитал почерк</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            <li>напиши условие задачи первой строкой;</li>
            <li>каждый шаг — с новой строки;</li>
            <li>на фото одна задача, весь лист в кадре, без тени.</li>
          </ul>
        </section>
      )}

      {photo && (
        <CleanPreview
          beforeUrl={photo.url}
          cleaned={cleaned}
          sizeInfo={`Сжато: ${formatSize(photo.originalSize)} → ${formatSize(photo.blob.size)} · ${photo.width}×${photo.height} пикселей`}
        />
      )}

      {/* Две кнопки: проверить готовое решение или попросить подсказку следующего шага */}
      {cleaned && !result && busy !== "check" && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={() => runCheck(cleaned.blob, "check")}
            disabled={busy !== null}
            className="btn btn-primary flex-1 text-lg"
          >
            Проверить
          </button>
          <button
            type="button"
            onClick={() => runCheck(cleaned.blob, "stuck")}
            disabled={busy !== null}
            className="btn flex-1 text-lg"
          >
            <PixelIcon name="question" />
            Я застрял(а)
          </button>
        </div>
      )}

      {/* Что видит ученик, пока Gemini думает */}
      {busy === "check" && <CheckProgress mode={lastMode} />}

      {checkError && cleaned && (
        <div className="alert alert-error flex flex-col items-start gap-3">
          <p>{checkError}</p>
          <button
            type="button"
            onClick={() => runCheck(cleaned.blob, lastMode)}
            disabled={busy !== null}
            className="btn"
          >
            Попробовать снова
          </button>
        </div>
      )}

      {/* Фото не читается — просим переснять */}
      {result?.status === "unreadable" && (
        <p className="alert alert-warning">
          Не получилось прочитать решение. Сфотографируйте при хорошем свете, без наклона.
        </p>
      )}

      {(retakeStep !== null || afterHint) && (
        <button
          type="button"
          onClick={startNewTask}
          className="link-btn"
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
