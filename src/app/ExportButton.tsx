import { useRef } from "react";
import { meetingText, taskText, type Meeting } from "../lib/meeting";
import { Icon } from "./Icon";

function markdown({ summary, tasks }: Meeting) {
  const escape = (text: string) =>
    text.replace(/[\\`*_[\]<>#~|!&+-]/g, "\\$&");
  const list = tasks.map((task, index) => {
    const prefix = `${index + 1}. `;
    return prefix + escape(taskText(task)).replaceAll("\n", "  \n" + " ".repeat(prefix.length));
  });
  return [
    "# Итоги встречи",
    "## Резюме встречи",
    escape(summary),
    "## Задачи",
    list.join("\n") || "По итогам встречи задач нет",
  ].join("\n\n");
}

export function ExportButton({ meeting }: { meeting: Meeting }) {
  const dialog = useRef<HTMLDialogElement>(null);

  function download(format: "txt" | "md") {
    const plain = format === "txt";
    const file = new Blob([plain ? meetingText(meeting) : markdown(meeting)], {
      type: plain ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "Meetory." + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    dialog.current?.close();
  }

  return (
    <>
      <button className="secondary" onClick={() => dialog.current?.showModal()}>
        <Icon name="download" /> Экспорт
      </button>
      <dialog ref={dialog} aria-labelledby="export-title" className="exportDialog">
        <h3 id="export-title">Экспорт итогов</h3>
        <button className="secondary" onClick={() => download("txt")}>Текст (.txt)</button>
        <button className="secondary" onClick={() => download("md")}>Markdown (.md)</button>
        <button className="secondary" onClick={() => {
          dialog.current?.close();
          window.print();
        }}>PDF через печать</button>
        <p>Для PDF выберите «Сохранить как PDF» в окне печати.</p>
        <button onClick={() => dialog.current?.close()}>Закрыть</button>
      </dialog>
    </>
  );
}
