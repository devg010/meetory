import { errors, type ErrorCode } from "./errors.ts";
import { isMeeting, type Meeting } from "./meeting.ts";

const timeout = errors.TIMEOUT[1];
const invalid = "Не удалось прочитать ответ сервера. Попробуйте ещё раз.";

async function explain(response: Response) {
  const body = await response.json().catch(() => null);
  const code = body?.error?.code;
  if (typeof code === "string" && Object.hasOwn(errors, code)) {
    const [status, message] = errors[code as ErrorCode];
    if (status === response.status) return message;
  }
  if (response.status === 408) return timeout;
  if (response.status === 502) return errors.PROVIDER_ERROR[1];
  return (
    Object.values(errors).find(([status]) => status === response.status)?.[1] ??
    errors.INTERNAL_ERROR[1]
  );
}

export async function summarize(text: string, signal: AbortSignal): Promise<Meeting | string> {
  try {
    const response = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
      redirect: "error",
    });
    if (!response.ok) return explain(response);
    const data: unknown = await response.json();
    return isMeeting(data) ? data : invalid;
  } catch (error) {
    if (signal.aborted) return timeout;
    return error instanceof SyntaxError
      ? invalid
      : "Нет связи с сервером. Проверьте подключение.";
  }
}

export async function summarizeWithTimeout(text: string, controller: AbortController) {
  const { signal } = controller;
  if (signal.aborted) return timeout;

  const timer = setTimeout(() => controller.abort(), 65_000);
  try {
    // Освобождаем форму и в случае, когда транспорт не реагирует на отмену.
    const cancelled = new Promise<string>((resolve) => {
      signal.onabort = () => resolve(timeout);
    });
    return await Promise.race([summarize(text, signal), cancelled]);
  } finally {
    clearTimeout(timer);
    signal.onabort = null;
  }
}
