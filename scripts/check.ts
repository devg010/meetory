import { existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { base, model, problem, requestOptions, validate } from "./polza.ts";

const live = process.argv.includes("--live");
function fail(message: string): never {
  throw new Error(message);
}

async function run() {
  let key = "";
  if (live) {
    if (!existsSync(".env.local")) fail("Создайте .env.local по инструкции.");
    process.loadEnvFile(".env.local");
    key = process.env.POLZA_API_KEY?.trim() ?? "";
    if (!key) fail("В .env.local отсутствует POLZA_API_KEY. Запрос не отправлен.");
    if (process.env.POLZA_MODEL !== model) fail("Сверьте POLZA_MODEL с .env.example.");
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    try {
      console.log("Один платный запрос к " + model + ". Пример «Лена проверит смету». Лимит ответа 768 токенов.");
      const answer = await terminal.question("Если бюджет согласован, введите ДА и нажмите Enter. Для отмены нажмите Enter. ");
      if (answer.trim() !== "ДА") return console.log("Отменено до отправки.");
    } finally { terminal.close(); }
  }

  const started = Date.now();
  try {
    const response = live
      ? await fetch(base + "/chat/completions", requestOptions(key))
      : await fetch(base + "/models", { signal: AbortSignal.timeout(90000) });
    console.log("HTTP", response.status);
    if (!response.ok) fail(problem(response.status));
    const data = await response.json();
    if (!live) {
      if (!Array.isArray(data?.data)) fail("Неожиданный формат каталога.");
      const item = data.data.find((m: {id?: string}) => m?.id === model);
      if (!item) fail("Точный ID в каталоге не найден.");
      console.log("Найдена модель", model);
      console.log("Параметры по каталогу", item.supported_parameters ?? "не указаны");
      console.log("Строгая схема на маршруте и генерация не проверены.");
      return;
    }
    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    const present = typeof content === "string" && !!content.trim();
    const actual = data?.model;
    console.log("Модель в ответе", typeof actual === "string" && /^[\w./:-]{1,120}$/.test(actual)
      && !actual.includes(key) ? actual : "не определена");
    console.log("Текст ответа получен", present ? "да" : "нет");
    if (!present || choice.finish_reason !== "stop") fail("Нет полного ответа. Проверьте лимит токенов и формат.");
    const error = validate(content);
    if (error) fail(error);
    console.log("JSON и контрольные поля задачи верны. Смысл резюме отдельно не проверялся.");
    if (actual !== model) fail("Точный ID модели в ответе не подтверждён.");
  } finally {
    console.log("Время запроса, мс", Date.now() - started);
  }
}

run().catch(error => {
  const message = error.name === "TimeoutError" ? "Время ожидания истекло."
    : error instanceof SyntaxError ? "Сервис вернул некорректный JSON."
    : error instanceof TypeError ? "Проверьте соединение с Polza AI."
    : error.code ? "Проверьте файл настроек и терминал." : error.message;
  console.error(message);
  process.exitCode = 1;
});
