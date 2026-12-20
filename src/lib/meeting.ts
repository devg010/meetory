export const TEXT_LIMIT = 50_000;
export const EXAMPLE =
  "Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.";

export type Task = {
  title: string;
  assignee: string | null;
  deadline: string | null;
};
export type Meeting = { summary: string; tasks: Task[] };

function hasText(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const text = value.trim();
  return text.length > 0 && !/^(?:null|undefined)\.?$/iu.test(text);
}

const placeholder =
  /^(?:не\s+(?:указан|определ[её]н|назначен|задан|уточн[её]н)[аоы]?|не\s+уточнял(?:ся|ась|ось|ись)|неизвест(?:ен|н[оаы]?)|нет данных|n\/a|[-—–])\.?$/iu;

function knownOrNull(value: unknown) {
  return value === null || (hasText(value) && !placeholder.test(value.trim()));
}

export function isMeeting(data: unknown): data is Meeting {
  return (
    !!data &&
    typeof data === "object" &&
    Object.keys(data).length === 2 &&
    "summary" in data &&
    hasText(data.summary) &&
    "tasks" in data &&
    Array.isArray(data.tasks) &&
    data.tasks.every(
      (task) =>
        task &&
        typeof task === "object" &&
        Object.keys(task).length === 3 &&
        hasText(task.title) &&
        knownOrNull(task.assignee) &&
        knownOrNull(task.deadline),
    )
  );
}

export function textError(text: string) {
  if (!/[^\s\u200B]/u.test(text)) return "EMPTY_TEXT";
  return text.length > TEXT_LIMIT ? "TEXT_TOO_LONG" : null;
}

export function validateText(text: string) {
  const code = textError(text);
  if (code === "EMPTY_TEXT") return "Введите текст встречи";
  if (code === "TEXT_TOO_LONG")
    return "Сократите текст на " + (text.length - TEXT_LIMIT).toLocaleString("ru") + " симв.";
  return "";
}

export function taskText(task: Task) {
  return [
    task.title,
    task.assignee && "Ответственный: " + task.assignee,
    task.deadline && "Срок: " + task.deadline,
  ]
    .filter(Boolean)
    .join("\n");
}
export function meetingText({ summary, tasks }: Meeting) {
  const list = tasks.map((task, i) => i + 1 + ". " + taskText(task)).join("\n\n");
  return ["Резюме встречи", summary, "Задачи", list || "По итогам встречи задач нет"].join(
    "\n\n",
  );
}
