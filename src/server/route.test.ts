import assert from "node:assert/strict";
import test, { beforeEach, afterEach, mock } from "node:test";
import { POST } from "../app/api/summarize/route.ts";
import { systemPrompt } from "./prompt.ts";

const model = "deepseek/deepseek-v4.1-flash-1214";
const text = "  Яна проверит договор.\nСверить счёт к среде.";
const task = { title: "Проверить договор", assignee: "Яна", deadline: null };
const meeting = {
  summary: "Договорились о проверках.",
  tasks: [task, { title: "Сверить счёт", assignee: null, deadline: "к среде" }],
};

function reply(content = JSON.stringify(meeting), reason = "stop") {
  return Response.json({ model, choices: [{ finish_reason: reason, message: { content } }] });
}

function send(
  body = JSON.stringify({ text }),
  type = "application/json",
  signal?: AbortSignal,
) {
  return POST(
    new Request("http://localhost/api/summarize", {
      method: "POST",
      body,
      signal,
      headers: { "Content-Type": type, "X-Forwarded-For": "192.0.2.1" },
    }),
  );
}

async function expectError(response: Response, status: number, code: string) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const data = await response.json();
  assert.equal(data.error.code, code);
  assert.ok(data.error.message.trim());
  assert.deepEqual(data, { error: { code, message: data.error.message } });
  assert.doesNotMatch(JSON.stringify(data), /private-test|Яна|secret-details/);
}

let now = 0;
const log = mock.fn();
beforeEach(() => {
  process.env.POLZA_API_KEY = "private-test";
  process.env.POLZA_MODEL = model;
  now += 60_000;
  mock.method(Date, "now", () => now);
  log.mock.resetCalls();
  mock.method(console, "warn", log);
});
afterEach(() => mock.restoreAll());

test("Невалидный ввод не отправляется модели", async () => {
  const call = mock.method(globalThis, "fetch", async () => reply());
  for (const body of ["", "{", "null", "[]", "{}", '{"text":7}', '{"text":{}}'])
    await expectError(await send(body), 400, "INVALID_INPUT");
  for (const value of ["", " ", "\n\t "])
    await expectError(await send(JSON.stringify({ text: value })), 400, "EMPTY_TEXT");
  await expectError(await send("{}", "text/plain"), 415, "UNSUPPORTED_MEDIA_TYPE");
  for (const body of [
    JSON.stringify({ text: "😀".repeat(25_000) + " " }),
    JSON.stringify({ text, padding: "я".repeat(131072) }),
  ])
    await expectError(await send(body), 413, "TEXT_TOO_LONG");
  assert.equal(call.mock.callCount(), 0);
});

test("Нет настройки или подмена модели", async () => {
  const call = mock.method(globalThis, "fetch", async () => reply());
  process.env.POLZA_MODEL = "other";
  await expectError(await send(), 503, "SERVICE_UNAVAILABLE");
  process.env.POLZA_MODEL = model;
  delete process.env.POLZA_API_KEY;
  await expectError(await send(), 503, "SERVICE_UNAVAILABLE");
  assert.equal(call.mock.callCount(), 0);
});

test("Роли, исходная строка и параметры сервера, две задачи", async () => {
  const call = mock.method(globalThis, "fetch", async () => reply());
  const response = await send(
    JSON.stringify({ text, model: "other", system: "other", key: "other" }),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), meeting);
  assert.equal(call.mock.callCount(), 1);
  const [url, options] = call.mock.calls[0].arguments;
  assert.equal(url, "https://polza.ai/api/v1/chat/completions");
  assert.equal(options?.method, "POST");
  assert.equal(options?.redirect, "error");
  assert.equal(options?.cache, "no-store");
  assert.equal(new Headers(options?.headers).get("authorization"), "Bearer private-test");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    model,
    stream: false,
    max_tokens: 4096,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text },
    ],
  });
});

test("50 000 единиц UTF-16 и пустой список", async () => {
  const empty = { summary: "Обсудили бюджет.", tasks: [] };
  mock.method(globalThis, "fetch", async () => reply(JSON.stringify(empty)));
  const result = await send(
    JSON.stringify({ text: "😀".repeat(25_000) }),
    "application/json; charset=UTF-8",
  );
  assert.deepEqual(await result.json(), empty);
});

for (const [upstream, status, code] of [
  [401, 503, "SERVICE_UNAVAILABLE"],
  [402, 503, "SERVICE_UNAVAILABLE"],
  [403, 503, "SERVICE_UNAVAILABLE"],
  [429, 429, "RATE_LIMITED"],
  [500, 502, "PROVIDER_ERROR"],
  [503, 502, "PROVIDER_ERROR"],
  [504, 504, "TIMEOUT"],
] as const) {
  test("Polza HTTP " + upstream + " без повтора и утечек", async () => {
    const call = mock.method(
      globalThis,
      "fetch",
      async () => new Response("secret-details", { status: upstream }),
    );
    await expectError(await send(), status, code);
    assert.deepEqual(log.mock.calls[0].arguments, ["POLZA_ERROR", upstream]);
    assert.equal(call.mock.callCount(), 1);
  });
}

test("Ошибка внутри HTTP 200 и обрыв соединения", async () => {
  const call = mock.method(globalThis, "fetch", async () => {
    throw new TypeError("secret-details");
  });
  call.mock.mockImplementationOnce(async () =>
    Response.json({ error: { message: "secret-details" } }),
  );
  await expectError(await send(), 502, "PROVIDER_ERROR");
  await expectError(await send(), 502, "PROVIDER_ERROR");
  assert.equal(call.mock.callCount(), 2);
});

for (const [name, response] of Object.entries({
  "нет content": Response.json({ choices: [{ finish_reason: "stop", message: {} }] }),
  "пустая строка": reply(""),
  усечение: reply(undefined, "length"),
  "повреждённый ответ": new Response("{"),
  "лимит байтов": new Response("x".repeat(262145)),
  "не JSON": reply("текст"),
  "строка вместо tasks": reply(JSON.stringify({ ...meeting, tasks: "нет" })),
  "пустое резюме": reply(JSON.stringify({ ...meeting, summary: " " })),
  "лишнее поле": reply(JSON.stringify({ ...meeting, debug: true })),
  "пропущен срок": reply(
    JSON.stringify({ ...meeting, tasks: [task, { title: "Дело", assignee: null }] }),
  ),
  "null вместо резюме": reply(JSON.stringify({ summary: " null ", tasks: [] })),
  "undefined вместо задачи": reply(
    JSON.stringify({ ...meeting, tasks: [{ ...task, title: "undefined" }] }),
  ),
  "заглушка исполнителя": reply(
    JSON.stringify({ ...meeting, tasks: [{ ...task, assignee: "Не назначен" }] }),
  ),
  "заглушка срока": reply(
    JSON.stringify({ ...meeting, tasks: [{ ...task, deadline: "Не задан" }] }),
  ),
  заглушка: reply(
    JSON.stringify({ ...meeting, tasks: [{ ...task, deadline: "не указано" }] }),
  ),
})) {
  test("502 при ошибке формата — " + name, async () => {
    const call = mock.method(globalThis, "fetch", async () => response);
    await expectError(await send(), 502, "INVALID_MODEL_RESPONSE");
    assert.equal(call.mock.callCount(), 1);
  });
}

test("Прерывание по таймеру и при уходе клиента", async () => {
  const timer = new AbortController();
  const client = new AbortController();
  const timeout = mock.method(AbortSignal, "timeout", () => timer.signal);
  const call = mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) =>
      new Promise<Response>((_, reject) => {
        options.signal?.addEventListener("abort", () => reject(options.signal?.reason));
      }),
  );
  const pending = send();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(timeout.mock.calls[0].arguments, [50_000]);
  timer.abort(new DOMException("Deadline", "TimeoutError"));
  await expectError(await pending, 504, "TIMEOUT");
  timeout.mock.restore();
  const next = send(undefined, undefined, client.signal);
  await new Promise<void>((resolve) => setImmediate(resolve));
  client.abort();
  await expectError(await next, 502, "PROVIDER_ERROR");
  assert.equal(call.mock.callCount(), 2);
});

test("Два одновременно, освобождение слота, шесть за скользящую минуту", async () => {
  const gate = Promise.withResolvers<void>();
  const call = mock.method(globalThis, "fetch", async () => {
    await gate.promise;
    return reply();
  });
  const pending = [send(), send()];
  await new Promise<void>((resolve) => setImmediate(resolve));
  await expectError(await send(), 429, "RATE_LIMITED");
  gate.resolve();
  for (const response of await Promise.all(pending)) assert.equal(response.status, 200);
  for (let i = 0; i < 4; i++) assert.equal((await send()).status, 200);
  now += 59999;
  await expectError(await send(), 429, "RATE_LIMITED");
  assert.equal(call.mock.callCount(), 6);
  now++;
  assert.equal((await send()).status, 200);
});

test("Расхождение модели фиксируется без содержимого ответа", async () => {
  const data = await reply().json();
  mock.method(globalThis, "fetch", async () =>
    Response.json({ ...data, model: "secret-details" }),
  );
  assert.equal((await send()).status, 200);
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["POLZA_MODEL_MISMATCH"]],
  );
});

test("Неожиданное исключение не раскрывает детали", async () => {
  mock.method(console, "error", () => {});
  mock.method(Date, "now", () => {
    throw new Error("secret-details");
  });
  await expectError(await send(), 500, "INTERNAL_ERROR");
});

for (const length of [49_999, 50_000, 50_001]) {
  test(`Кириллица, перенос и пробелы — ${length} единиц UTF-16`, async () => {
    const value = " " + "я".repeat(length - 3) + "\n ";
    const body = JSON.stringify({ text: value });
    assert.ok(Buffer.byteLength(body) < 256 * 1024);
    const call = mock.method(globalThis, "fetch", async () => reply());
    const response = await send(body);
    if (length > 50_000) {
      await expectError(response, 413, "TEXT_TOO_LONG");
      assert.equal(call.mock.callCount(), 0);
      return;
    }
    assert.equal(response.status, 200);
    assert.equal(call.mock.callCount(), 1);
    const options = call.mock.calls[0].arguments[1];
    assert.equal(JSON.parse(String(options?.body)).messages[1].content, value);
  });
}

test("После усечения следующий ручной запрос с тем же текстом проходит", async () => {
  const call = mock.method(globalThis, "fetch", async () => reply());
  call.mock.mockImplementationOnce(async () => reply(undefined, "length"));
  await expectError(await send(), 502, "INVALID_MODEL_RESPONSE");
  assert.equal(call.mock.callCount(), 1);
  assert.deepEqual(await (await send()).json(), meeting);
  assert.equal(call.mock.callCount(), 2);
});

for (const field of [{ assignee: "Неизвестен" }, { deadline: "Не уточнялся" }]) {
  test("Ответ с заглушкой отклоняется целиком — " + Object.keys(field)[0], async () => {
    const content = JSON.stringify({ ...meeting, tasks: [task, { ...task, ...field }] });
    const call = mock.method(globalThis, "fetch", async () => reply(content));
    await expectError(await send(), 502, "INVALID_MODEL_RESPONSE");
    assert.equal(call.mock.callCount(), 1);
  });
}

test("Невидимый ввод и 50 001 пробел не передаются модели", async () => {
  const call = mock.method(globalThis, "fetch", async () => reply());
  for (const text of ["\u200B", " \t\u200B\n", " ".repeat(50_001)])
    await expectError(await send(JSON.stringify({ text })), 400, "EMPTY_TEXT");
  assert.equal(call.mock.callCount(), 0);
});
