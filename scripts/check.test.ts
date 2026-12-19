import test from "node:test";
import assert from "node:assert/strict";
import { validate, requestOptions, model, problem } from "./polza.ts";

const task = {title:"Проверить смету", assignee:"Лена", deadline:null};
const sample = (tasks: unknown) => JSON.stringify({summary:"Проверка сметы", tasks});

test("Одна заданная модель, без подстановки ключа в тело", () => {
  const options = requestOptions("test-value");
  const body = JSON.parse(String(options.body));
  assert.equal(options.method, "POST");
  assert.equal(body.model, model);
  assert.equal(body.models, undefined);
  assert.equal(body.max_tokens, 768);
  assert.ok(!String(options.body).includes("test-value"));
});
test("Правильный вымышленный ответ", () => assert.equal(validate(sample([task])), null));
test("Ошибочный JSON и лишние или пустые поля", () => {
  for (const value of ["", "{", "null", sample(null), sample([null]), sample([{...task,title:" "}]),
    sample([{...task,extra:1}]), sample([{...task, deadline:42}])]) assert.ok(validate(value));
});
test("Корректная структура с неверным содержанием для этого примера", () => {
  for (const tasks of [[], [task, task], [{...task,deadline:"завтра"}], [{...task,assignee:"Ира"}]]) {
    assert.match(validate(sample(tasks)) ?? "", /Структура верна/);
  }
});
test("Разные сообщения при проблемах доступа, оплаты, формата и лимита", () => {
  assert.equal(new Set([401,403,402,422,429,503].map(problem)).size, 6);
});
