export const model = "deepseek/deepseek-v4.1-flash-1214";
export const base = "https://polza.ai/api/v1";

export function requestOptions(key: string): RequestInit {
  return {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      model, stream: false, max_tokens: 768,
      messages: [
        { role: "system", content: 'Верни только JSON без Markdown. Формат {"summary":"краткое резюме на русском","tasks":[{"title":"действие","assignee":"имя","deadline":"срок"}]}. Для неизвестного имени или срока ставь null. Не выдумывай факты.' },
        { role: "user", content: "Лена проверит смету." }
      ]
    })
  };
}

export function problem(status: number) {
  switch (status) {
    case 401: return "Проверьте ключ в .env.local.";
    case 403: return "Доступ запрещён. Проверьте права ключа и доступ к модели.";
    case 402: return "Проверьте баланс и ограничения расходов в Polza.";
    case 429: return "Достигнут лимит запросов. Подождите и проверьте квоту.";
    case 404: return "Проверьте адрес API и доступность модели.";
    case 400: case 422: return "API отклонил формат или параметры запроса.";
    default: return status >= 500 ? "Ошибка сервиса или провайдера." : "Запрос отклонён.";
  }
}

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function fields(value: unknown, names: string[]): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.keys(value).length === names.length && names.every(k => Object.hasOwn(value, k));
}

export function validate(content: string) {
  let result: unknown;
  try { result = JSON.parse(content); } catch { return "Ответ модели не является JSON."; }
  if (!fields(result, ["summary","tasks"]) || !nonempty(result.summary)
      || !Array.isArray(result.tasks) || !result.tasks.every(task =>
        fields(task, ["title","assignee","deadline"]) && nonempty(task.title)
        && (task.assignee === null || nonempty(task.assignee))
        && (task.deadline === null || nonempty(task.deadline)))) {
    return "JSON не соответствует структуре результата.";
  }
  const [task] = result.tasks;
  if (result.tasks.length !== 1 || task.assignee !== "Лена" || task.deadline !== null
      || !/провер/iu.test(task.title) || !/смет/iu.test(task.title)) {
    return "Структура верна, но ожидалась одна задача Лены по проверке сметы без срока.";
  }
  return null;
}
