"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import {
  EXAMPLE,
  TEXT_LIMIT,
  meetingText,
  validateText,
  type Meeting,
} from "../lib/meeting";
import { summarizeWithTimeout } from "../lib/summarize";
import { Header } from "./Header";
import { Icon } from "./Icon";
import { ExportButton } from "./ExportButton";
import { Divider } from "./Divider";
import { CopyButton, Placeholder, Results } from "./Results";

function goTo(element: HTMLElement | null) {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}

export default function Home() {
  const [text, setText] = useState("");
  const [validation, setValidation] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const confirm = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);
  useEffect(() => {
    if (meeting && matchMedia("(width < 960px)").matches) goTo(heading.current);
  }, [meeting]);

  function edit(value: string) {
    setText(value);
    setMeeting(null);
    setCollapsed(false);
    setFailure("");
    setValidation(value.length > TEXT_LIMIT ? validateText(value) : "");
  }

  async function submit(event: MouseEvent<HTMLButtonElement>) {
    // Быстрый ответ может разблокировать кнопку до второго клика.
    if (event.detail > 1 || request.current) return;
    const error = validateText(text);
    if (error) {
      setValidation(error);
      input.current?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setCollapsed(false);
    setFailure("");
    setMeeting(null);
    try {
      const result = await summarizeWithTimeout(text, controller);
      if (controller !== request.current) return;
      if (typeof result === "string") setFailure(result);
      else setMeeting(result);
    } finally {
      if (controller === request.current) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function toggleEditor() {
    setCollapsed(!collapsed);
    requestAnimationFrame(() => (collapsed ? input : show).current?.focus());
  }

  return (
    <>
      <Header />
      <main className={collapsed ? "collapsed" : ""}>
        <section id="editor" aria-labelledby="source">
          <div className="bar">
            <h1 id="source">
              <label htmlFor="text">Текст встречи</label>
            </h1>
            <div className="actions">
              {text ? (
                <button
                  disabled={busy}
                  onClick={() => confirm.current?.showModal()}
                >
                  <Icon name="trash" />
                  Очистить
                </button>
              ) : (
                <button
                  onClick={() => {
                    edit(EXAMPLE);
                    input.current?.focus();
                  }}
                >
                  <Icon name="sample" />
                  Вставить пример
                </button>
              )}
              {meeting && (
                <button
                  className="desktop square"
                  onClick={toggleEditor}
                  title="Свернуть текст"
                  aria-label="Свернуть текст"
                >
                  <Icon name="panel" />
                </button>
              )}
            </div>
          </div>
          <div className="field">
            <textarea
              ref={input}
              id="text"
              placeholder="Вставьте расшифровку разговора…"
              value={text}
              readOnly={busy}
              aria-invalid={!!validation}
              aria-describedby="feedback counter"
              onChange={(e) => edit(e.target.value)}
            />
            <div className="fieldFoot">
              <span role="alert" id="feedback">
                {validation}
              </span>
              <span id="counter">
                {text.length.toLocaleString("ru")} /{" "}
                {TEXT_LIMIT.toLocaleString("ru")}
              </span>
            </div>
          </div>
          <p className="note">
            <Icon name="info" size={18} />
            <span>
              Для анализа текст передаётся через Polza&nbsp;AI языковой модели
            </span>
          </p>
          <div role="alert">
            {failure && <p className="error">{failure}</p>}
          </div>
          <button className="primary" disabled={busy} onClick={submit}>
            {busy ? (
              <>
                <span className="spinner" />
                Анализируем встречу…
              </>
            ) : failure ? (
              <>
                <Icon name="retry" />
                Повторить
              </>
            ) : (
              <>
                Создать резюме
                <Icon name="arrow" />
              </>
            )}
          </button>
          <dialog ref={confirm} aria-labelledby="question">
            <h3 id="question">
              {meeting ? "Очистить текст и итоги?" : "Очистить текст?"}
            </h3>
            <div className="actions">
              <button onClick={() => confirm.current?.close()}>Отмена</button>
              <button
                className="danger"
                onClick={() => {
                  confirm.current?.close();
                  edit("");
                  input.current?.focus();
                }}
              >
                Очистить
              </button>
            </div>
          </dialog>
        </section>
        <Divider />
        <section className="output" aria-labelledby="result" aria-busy={busy}>
          <div className="bar">
            {collapsed && (
              <button className="desktop" ref={show} onClick={toggleEditor}>
                <Icon name="panel" />
                Показать текст
              </button>
            )}
            <h2 id="result" ref={heading} tabIndex={-1}>
              Итоги встречи
            </h2>
            {meeting && (
              <div className="actions">
                <button className="mobile" onClick={() => goTo(input.current)}>
                  <Icon name="up" />К тексту
                </button>
                <CopyButton text={meetingText(meeting)} />
                <ExportButton meeting={meeting} />
              </div>
            )}
          </div>
          {meeting ? (
            <Results meeting={meeting} />
          ) : (
            <Placeholder busy={busy} />
          )}
        </section>
        <span role="status" className="sr-only">
          {busy
            ? "Анализируем встречу…"
            : meeting
              ? "Итоги готовы. Задач: " + meeting.tasks.length
              : ""}
        </span>
      </main>
    </>
  );
}
