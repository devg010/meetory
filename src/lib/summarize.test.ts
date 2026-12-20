import test from "node:test";
import assert from "node:assert/strict";
import { summarize, summarizeWithTimeout } from "./summarize.ts";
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

test("Через 65 секунд клиент завершает ожидание даже при зависшем fetch", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const controller = new AbortController();
  const late = Promise.withResolvers<Response>();
  const call = t.mock.method(globalThis, "fetch", () => late.promise);
  const pending = summarizeWithTimeout("Встреча", controller);
  t.mock.timers.tick(64_999);
  assert.equal(controller.signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(controller.signal.aborted, true);
  assert.equal(await pending, errors.TIMEOUT[1]);
  late.resolve(Response.json({ summary: "Поздний ответ", tasks: [] }));
  assert.equal(call.mock.callCount(), 1);
});

test("Таймер очищается после ответа, запрос не отменяется задним числом", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const controller = new AbortController();
  const result = { summary: "Обсудили проект.", tasks: [] };
  t.mock.method(globalThis, "fetch", async () => Response.json(result));
  assert.deepEqual(await summarizeWithTimeout("Встреча", controller), result);
  t.mock.timers.tick(65_000);
  assert.equal(controller.signal.aborted, false);
});

test("При уходе со страницы отменяется активное ожидание", async (t) => {
  const controller = new AbortController();
  const call = t.mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
  const pending = summarizeWithTimeout("Встреча", controller);
  controller.abort();
  assert.equal(await pending, errors.TIMEOUT[1]);
  assert.equal(call.mock.callCount(), 1);
});
