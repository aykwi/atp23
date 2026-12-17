import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession, getStats, isCorrect, shuffle, validSession, poolQuestions, sessionPool } from '../engine.js';
const pool = JSON.parse(readFileSync(new URL('../questions.json', import.meta.url)));

const newPool = JSON.parse(readFileSync(new URL('../questions-zhanekeshova.json', import.meta.url)));
const catalog = [...pool, ...newPool];

test('all 156 imported questions have five unique options and exactly one marked answer', () => {
  assert.equal(pool.length, 156);
  assert.equal(new Set(pool.map(q => q.id)).size, 156);
  for (const q of pool) {
    assert.ok(q.text.length);
    assert.equal(q.answers.length, 5);
    assert.equal(q.answers.filter(a => a.correct).length, 1);
    assert.equal(new Set(q.answers.map(a => a.text)).size, 5);
  }
});
test('random sessions contain exactly the requested number without repeats or source mutations', () => {
  const before = JSON.stringify(pool);
  for (const count of [1, 10, 20, 80, 156, 200]) {
    const session = createSession(pool, count);
    assert.equal(session.questions.length, Math.min(count, 156));
    assert.equal(new Set(session.questions.map(q => q.id)).size, session.questions.length);
    assert.ok(validSession(session, pool));
  }
  assert.equal(JSON.stringify(pool), before);
  assert.deepEqual(shuffle([1, 2, 3], () => 0), [2, 3, 1]);
});
test('shuffling moves correct answers away from the first position', () => {
  const s = createSession(pool, 156);
  assert.ok(s.questions.some(q => !q.answers[0].correct));
  for (const q of s.questions) {
    const marked = q.answers.find(a => a.correct);
    assert.ok(isCorrect(q, marked.id));
  }
});
test('statistics distinguish correct, wrong, and skipped including answer id zero', () => {
  const s = createSession(pool, 4);
  s.answers[s.questions[0].id] = s.questions[0].answers.find(a => a.correct).id;
  s.answers[s.questions[1].id] = s.questions[1].answers.find(a => !a.correct).id;
  assert.deepEqual(getStats(s), { correct: 1, wrong: 1, skipped: 2, answered: 2, total: 4, percent: 25 });
});
test('all correct and all skipped produce exact percentages', () => {
  const s = createSession(pool, 156);
  assert.equal(getStats(s).percent, 0);
  assert.equal(getStats(s).skipped, 156);
  for (const q of s.questions) s.answers[q.id] = q.answers.find(a => a.correct).id;
  assert.equal(getStats(s).percent, 100);
  assert.equal(getStats(s).skipped, 0);
});
test('saved attempts reject tampered content, invalid selections, and duplicates', () => {
  const s = createSession(pool, 2);
  assert.ok(validSession(JSON.parse(JSON.stringify(s)), pool));
  const invalid = structuredClone(s);
  invalid.questions[0].answers[0].correct = !invalid.questions[0].answers[0].correct;
  assert.equal(validSession(invalid, pool), false);
  s.answers[s.questions[0].id] = 99;
  assert.equal(validSession(s, pool), false);
  const duplicate = createSession(pool, 2);
  duplicate.questions[1] = duplicate.questions[0];
  assert.equal(validSession(duplicate, pool), false);
  assert.equal(validSession({}, pool), false);
  const malformed = createSession(pool, 1);
  malformed.questions = [null];
  assert.equal(validSession(malformed, pool), false);
});

test('new pool preserves all 70 marked questions and variable answer counts', () => {
  assert.equal(newPool.length, 70);
  assert.deepEqual([1, 2, 3].map(part => newPool.filter(q => q.sourcePart === part).length), [30, 30, 10]);
  assert.equal(new Set(catalog.map(q => q.id)).size, 226);
  assert.deepEqual([...new Set(newPool.map(q => q.answers.length))].sort(), [3, 4, 5]);
  for (const q of newPool) {
    assert.equal(q.pool, 'zhanekeshova');
    assert.ok(q.text && !/^\d+\./.test(q.text));
    assert.equal(q.answers.filter(a => a.correct).length, 1);
    assert.ok(q.answers.every(a => a.text));
  }
});
test('pool selection limits sessions and all questions combines both sources', () => {
  for (const [id, count] of [['fazolaeva', 156], ['zhanekeshova', 70], ['all', 226]]) {
    const selected = poolQuestions(catalog, id);
    const attempt = createSession(selected, 999, 'exam', id);
    assert.equal(attempt.questions.length, count);
    assert.equal(sessionPool(attempt), id);
    assert.ok(validSession(attempt, catalog));
    assert.equal(new Set(attempt.questions.map(q => q.id)).size, count);
  }
  const mixed = createSession(catalog, 226);
  assert.equal(sessionPool(mixed), 'all');
  assert.equal(new Set(mixed.questions.map(q => q.pool)).size, 2);
});
test('legacy attempts survive pool metadata migration and pool tampering is rejected', () => {
  const legacy = createSession(pool, 4);
  delete legacy.poolId;
  legacy.questions.forEach(q => delete q.pool);
  assert.ok(validSession(legacy, catalog));
  assert.equal(sessionPool(legacy), 'fazolaeva');
  const attempt = createSession(newPool, 3);
  attempt.poolId = 'fazolaeva';
  assert.equal(validSession(attempt, catalog), false);
});
