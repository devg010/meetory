import { isMeeting, type Meeting } from "../lib/meeting.ts";
import type { ErrorCode } from "../lib/errors.ts";
import { BodyTooLarge, readJson } from "./body.ts";
import { systemPrompt } from "./prompt.ts";
import { finish, tryStart } from "./limit.ts";

function providerError(status: number): ErrorCode {
  console.warn("POLZA_ERROR", status);
  if ([401, 402, 403].includes(status)) return "SERVICE_UNAVAILABLE";
  if (status === 429) return "RATE_LIMITED";
  if (status === 408 || status === 504) return "TIMEOUT";
  return "PROVIDER_ERROR";
}

function parseResult(data: unknown, model: string): Meeting | ErrorCode {
  if (!data || typeof data !== "object") return "INVALID_MODEL_RESPONSE";
  if ("error" in data && data.error != null) {
    const error = data.error;
    const code = typeof error === "object" && "code" in error ? error.code : null;
    return providerError(typeof code === "number" && code >= 400 && code < 600 ? code : 200);
  }
  if (!("model" in data) || data.model !== model) console.warn("POLZA_MODEL_MISMATCH");
  const choice = "choices" in data && Array.isArray(data.choices) && data.choices[0];
  if (choice?.error || choice?.message?.error) return providerError(200);
  const content = choice?.message?.content;
  if (choice?.finish_reason !== "stop" || typeof content !== "string")
    return "INVALID_MODEL_RESPONSE";

  const result: unknown = JSON.parse(content);
  return isMeeting(result) ? result : "INVALID_MODEL_RESPONSE";
}

export async function analyze(
  text: string,
  client: AbortSignal,
): Promise<Meeting | ErrorCode> {
  const key = process.env.POLZA_API_KEY?.trim();
  const model = process.env.POLZA_MODEL;
  if (!key || model !== "deepseek/deepseek-v4.1-flash-1214") {
    console.warn(!key ? "POLZA_KEY_MISSING" : "POLZA_MODEL_INVALID");
    return "SERVICE_UNAVAILABLE";
  }
  if (client.aborted) return "PROVIDER_ERROR";
  const timeout = AbortSignal.timeout(50_000);
  if (!tryStart()) return "RATE_LIMITED";

  try {
    const response = await fetch("https://polza.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([client, timeout]),
      body: JSON.stringify({
        model,
        stream: false,
        max_tokens: 4096,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: text },
        ],
      }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      return providerError(response.status);
    }
    return parseResult(await readJson(response), model);
  } catch (error) {
    if (timeout.aborted || (error instanceof Error && error.name === "TimeoutError"))
      return "TIMEOUT";
    if (error instanceof SyntaxError || error instanceof BodyTooLarge)
      return "INVALID_MODEL_RESPONSE";
    return "PROVIDER_ERROR";
  } finally {
    finish();
  }
}
