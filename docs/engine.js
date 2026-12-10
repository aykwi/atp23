export function shuffle(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function createSession(pool, count, mode = 'training') {
  return {
    version: 1,
    mode,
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
  const ids = new Set();
  return value.questions.every(q => {
    if (!q || typeof q !== 'object') return false;
    const original = pool.find(p => p.id === q.id);
    if (!original || ids.has(q.id) || q.text !== original.text || !Array.isArray(q.answers) || q.answers.length !== original.answers.length) return false;
    ids.add(q.id);
    if (q.answers.some(a => !a || typeof a !== 'object')) return false;
    const answerIds = new Set(q.answers.map(a => a.id));
    if (answerIds.size !== q.answers.length) return false;
    return q.answers.every(a => original.answers.some(o => a.id === o.id && a.text === o.text && a.correct === o.correct)) && (value.answers[q.id] === undefined || answerIds.has(value.answers[q.id]));
  });
}
