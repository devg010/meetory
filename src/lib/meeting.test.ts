import test from "node:test";
import assert from "node:assert/strict";
import { isMeeting, meetingText, validateText, TEXT_LIMIT } from "./meeting.ts";

test("Пробелы, переносы и граница длины", () => {
  for (const empty of ["", "  ", "\n\t "])
    assert.equal(validateText(empty), "Введите текст встречи");
  assert.match(validateText("я".repeat(TEXT_LIMIT + 7)), /на 7 /);
});
test("Результат без задач и неверные структуры", () => {
  const summary = "Обсудили сроки.";
  assert.ok(isMeeting({ summary, tasks: [] }));
  for (const tasks of [
    null,
    [null],
    [{ title: "Проверить" }],
    [{ title: " ", assignee: null, deadline: null }],
    [{ title: "Проверить", assignee: 5, deadline: null }],
  ])
    assert.ok(!isMeeting({ summary, tasks }));
  assert.match(meetingText({ summary, tasks: [] }), /задач нет/);
});
test("Дата выпуска не попадает в поручение без срока", () => {
  const meeting = {
    summary: "Релиз в пятницу.",
    tasks: [{ title: "Подготовить макет", assignee: "Аня", deadline: null }],
  };
  assert.ok(isMeeting(meeting));
  const text = meetingText(meeting);
  assert.match(text, /Аня/);
  assert.doesNotMatch(text.split("Задачи")[1], /пятницу|Срок|null/);
});

test("Счётчик учитывает пробелы и переносы до проверки пустого ввода", () => {
  assert.equal(TEXT_LIMIT, 50_000);
  const text = "я".repeat(49_999);
  assert.equal(validateText(text), "");
  assert.equal(validateText(text + "\n"), "");
  assert.equal(validateText(text + "\n "), "Сократите текст на 1 симв.");
  assert.equal(validateText(" ".repeat(50_000)), "Введите текст встречи");
});
