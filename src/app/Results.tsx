import { useEffect, useRef, useState } from "react";
import { taskText, type Meeting } from "../lib/meeting";
import { Icon } from "./Icon";

export function CopyButton({ text, index }: { text: string; index?: number }) {
  const [copied, setCopied] = useState(false);
  const manual = useRef<HTMLDialogElement>(null);
  const label =
    index === undefined
      ? "Скопировать итоги"
      : "Скопировать задачу " + (index + 1);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      manual.current?.showModal();
      manual.current?.querySelector("textarea")?.select();
    }
  }
  return (
    <>
      <button
        onClick={copy}
        className={index === undefined ? "secondary" : "square"}
        aria-label={label}
        title={label}
      >
        <Icon name={copied ? "check" : "copy"} />
        {index === undefined && (
          <span className="copy-label" aria-hidden="true">
            <span className={copied ? "invisible" : ""}>{label}</span>
            {copied && <span>Скопировано</span>}
          </span>
        )}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Скопировано" : ""}
      </span>
      <dialog ref={manual} aria-label="Копирование вручную">
        <h3>Скопируйте текст вручную</h3>
        <textarea
          aria-label="Текст для копирования"
          readOnly
          value={text}
          onFocus={(event) => event.target.select()}
        />
        <button className="secondary" onClick={() => manual.current?.close()}>
          Закрыть
        </button>
      </dialog>
    </>
  );
}

export function Results({ meeting }: { meeting: Meeting }) {
  return (
    <article>
      <h3>Резюме встречи</h3>
      <p>{meeting.summary}</p>
      <h3>
        Задачи <span className="count">{meeting.tasks.length}</span>
      </h3>
      {meeting.tasks.length === 0 && <p>По итогам встречи задач нет</p>}
      <ol>
        {meeting.tasks.map((task, index) => (
          <li key={index}>
            <div className="task">
              <strong>{task.title}</strong>
              {(task.assignee || task.deadline) && (
                <div className="meta">
                  {task.assignee && (
                    <span>
                      <Icon name="user" size={18} />
                      <span className="sr-only">Ответственный </span>
                      {task.assignee}
                    </span>
                  )}
                  {task.deadline && (
                    <span>
                      <Icon name="calendar" size={18} />
                      <span className="sr-only">Срок </span>
                      {task.deadline}
                    </span>
                  )}
                </div>
              )}
            </div>
            <CopyButton index={index} text={taskText(task)} />
          </li>
        ))}
      </ol>
    </article>
  );
}

export function Placeholder({ busy }: { busy: boolean }) {
  if (busy)
    return (
      <div className="skeleton" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
    );
  return (
    <div className="empty">
      <svg
        width="66"
        height="66"
        viewBox="0 0 66 66"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect
          x="8"
          y="14"
          width="34"
          height="42"
          rx="5"
          transform="rotate(-12 8 14)"
          fill="var(--tint)"
          stroke="var(--pale)"
        />
        <g transform="rotate(7 40 33)" stroke="currentColor">
          <path
            d="M26 10h18l12 12v30q0 5-5 5H26q-5 0-5-5V15q0-5 5-5Z"
            fill="var(--surface)"
          />
          <path d="M44 10v9q0 3 3 3h9M29 26h8M29 33h18M29 40h14M29 47h9" />
        </g>
      </svg>
      <p>Здесь появятся договорённости и задачи</p>
    </div>
  );
}
