import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "./summarize.ts";
import { errors } from "./errors.ts";

test("Клиент различает два кода HTTP 502 и игнорирует чужие сообщения", async (t) => {
  for (const code of ["INVALID_MODEL_RESPONSE", "PROVIDER_ERROR", "TIMEOUT", "__proto__"]) {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json({ error: { code, message: "secret-details" } }, { status: 502 }),
    );
    const result = await summarize("Встреча", new AbortController().signal);
    const expected =
      code === "INVALID_MODEL_RESPONSE"
        ? errors.INVALID_MODEL_RESPONSE
        : errors.PROVIDER_ERROR;
    assert.equal(result, expected[1]);
    t.mock.restoreAll();
  }
});

test("Истечение ожидания в браузере не вызывает повтор", async (t) => {
  const signal = AbortSignal.abort(new DOMException("Deadline", "TimeoutError"));
  const call = t.mock.method(globalThis, "fetch", async () => {
    throw signal.reason;
  });
  assert.equal(await summarize("Встреча", signal), errors.TIMEOUT[1]);
  assert.equal(call.mock.callCount(), 1);
});
