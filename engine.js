export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export const QUESTION_POOLS = { fazolaeva: 'Фазолаева Г.', zhanekeshova: 'Жанекешова Г.', all: 'Все вопросы' };
export function questionPool(question) { return question.pool ?? 'fazolaeva'; }
export function poolQuestions(questions, poolId) { return questions.filter(q => poolId === 'all' || questionPool(q) === poolId); }
export function sessionPool(session) {
  if (Object.hasOwn(QUESTION_POOLS, session.poolId)) return session.poolId;
  const ids = new Set(session.questions.map(questionPool));
  return ids.size === 1 ? [...ids][0] : 'all';
}
export function createSession(pool, count, mode = 'training', poolId = sessionPool({ questions: pool })) {
  return {
    version: 1,
    mode,
    poolId,
    startedAt: Date.now(),
    elapsed: 0,
    index: 0,
    questions: shuffle(pool).slice(0, Math.max(1, Math.min(pool.length, Math.trunc(count)))).map(q => ({ ...q, answers: shuffle(q.answers) })),
    answers: {},
    checked: {},
  };
}
export function getStats(session) {
  const correct = session.questions.filter(q => q.answers.some(a => a.id === session.answers[q.id] && a.correct)).length;
  const answered = session.questions.filter(q => session.answers[q.id] !== undefined).length;
  const total = session.questions.length;
  return { correct, wrong: answered - correct, skipped: total - answered, answered, total, percent: Math.round(correct / total * 100) };
}
export function isCorrect(question, answer) {
  return question.answers.some(a => a.id === answer && a.correct);
}
export function validSession(value, pool) {
  if (!value || value.version !== 1 || !['training', 'exam'].includes(value.mode) || !Array.isArray(value.questions) || !value.questions.length || value.questions.length > pool.length) return false;
  if (!Number.isFinite(value.elapsed) || value.elapsed < 0 || !Number.isInteger(value.index) || value.index < 0 || value.index >= value.questions.length) return false;
  if (!value.answers || !value.checked || typeof value.answers !== 'object' || typeof value.checked !== 'object') return false;
  if (value.poolId !== undefined && !Object.hasOwn(QUESTION_POOLS, value.poolId)) return false;
  const ids = new Set();
  return value.questions.every(q => {
    if (!q || typeof q !== 'object') return false;
    const original = pool.find(p => p.id === q.id);
    if (!original || ids.has(q.id) || q.text !== original.text || !Array.isArray(q.answers) || q.answers.length !== original.answers.length) return false;
    if (questionPool(q) !== questionPool(original) || (value.poolId && value.poolId !== 'all' && questionPool(original) !== value.poolId)) return false;
    ids.add(q.id);
    if (q.answers.some(a => !a || typeof a !== 'object')) return false;
    const answerIds = new Set(q.answers.map(a => a.id));
    if (answerIds.size !== q.answers.length) return false;
    return q.answers.every(a => original.answers.some(o => a.id === o.id && a.text === o.text && a.correct === o.correct)) && (value.answers[q.id] === undefined || answerIds.has(value.answers[q.id]));
  });
}
