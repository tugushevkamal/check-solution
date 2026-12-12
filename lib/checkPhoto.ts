// Отправка очищенного фото на наш сервер (/api/check). Работает в браузере.
// Ключа Gemini здесь нет и быть не может — его знает только сервер.

import type { CheckResponse, CheckResult } from "./checkResult";

const TIMEOUT_MS = 130_000; // чуть дольше, чем сервер ждёт Gemini

export async function checkPhoto(photo: Blob): Promise<CheckResult> {
  const form = new FormData();
  form.append("photo", photo, photo.type === "image/png" ? "solution.png" : "solution.jpg");

  let response: Response;
  try {
    response = await fetch("/api/check", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    throw new Error(
      e instanceof DOMException && e.name === "TimeoutError"
        ? "Проверка заняла слишком много времени. Нажмите «Попробовать снова»."
        : "Нет связи с сервером. Проверьте интернет и нажмите «Попробовать снова».",
    );
  }

  let data: CheckResponse;
  try {
    data = (await response.json()) as CheckResponse;
  } catch {
    throw new Error("Сервер ответил непонятно. Нажмите «Попробовать снова».");
  }
  if ("error" in data) throw new Error(data.error);
  return data.result;
}
