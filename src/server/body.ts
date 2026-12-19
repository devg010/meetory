export class BodyTooLarge extends Error {}

export async function readJson(message: Request | Response): Promise<unknown> {
  const limit = 256 * 1024;
  const reader = message.body?.getReader();
  if (!reader) throw new SyntaxError();

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > limit) {
      void reader.cancel().catch(() => {});
      throw new BodyTooLarge();
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}
