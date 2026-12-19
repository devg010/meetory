import { errors, type ErrorCode } from "../../../lib/errors.ts";
import { textError } from "../../../lib/meeting.ts";
import { readJson, BodyTooLarge } from "../../../server/body.ts";
import { analyze } from "../../../server/polza.ts";

const headers = { "Cache-Control": "no-store" };

function failure(code: ErrorCode) {
  const [status, message] = errors[code];
  return Response.json({ error: { code, message } }, { status, headers });
}

export async function POST(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return failure("UNSUPPORTED_MEDIA_TYPE");

  let body: unknown;
  try {
    body = await readJson(request);
  } catch (error) {
    return failure(error instanceof BodyTooLarge ? "TEXT_TOO_LONG" : "INVALID_INPUT");
  }
  if (!body || typeof body !== "object" || !("text" in body) || typeof body.text !== "string")
    return failure("INVALID_INPUT");
  const error = textError(body.text);
  if (error) return failure(error);

  try {
    const result = await analyze(body.text, request.signal);
    return typeof result === "string" ? failure(result) : Response.json(result, { headers });
  } catch {
    console.error("INTERNAL_ERROR");
    return failure("INTERNAL_ERROR");
  }
}
