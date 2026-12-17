import { resetDepth } from './effects.js';
import { createSession, getStats, isCorrect, validSession, QUESTION_POOLS, questionPool, poolQuestions, sessionPool } from './engine.js';

const $ = (selector) => document.querySelector(selector);
const app = $('#app');
const esc = (text) => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icons = {
  spark: '<path d="m12 2 2.7 6.8L22 12l-7.3 2.8L12 22l-2.8-7.2L2 12l7.2-3.2Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M3 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H3Zm18 0h-6a3 3 0 0 0-3 3v14a4 4 0 0 1 4-3h5Z"/>',
  cap: '<path d="m2 8 10-5 10 5-10 5Zm4 3v6c4 3 8 3 12 0v-6m4-3v8"/>',
  shuffle: '<path d="M3 6h3c5 0 7 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 4-3 6-6m3-4c1-1 2-2 3-2h3m-4-4 4 4-4 4"/>',
  repeat: '<path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/>',
  chart: '<path d="M5 20V10m7 10V4m7 16v-7"/>',
  play: '<path d="m9 5 10 7-10 7Z"/>',
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5M12 12 3 7m9 5v10M7.5 4.5l9 5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  back: '<path d="m14 6-6 6 6 6"/>',
  flag: '<path d="M5 22V3c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-8Z"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.spark}</svg>`;
const storage = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`zachet:${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`zachet:${key}`, JSON.stringify(value)); return true; } catch { return false; } },
  remove(key) { try { localStorage.removeItem(`zachet:${key}`); } catch {} },
};
let questions = [], screen = 'home', count = 20, mode = 'training', session = null, active = false;
let history = storage.get('history', []), mistakes = storage.get('mistakes', []);
let selectedPool = storage.get('pool', 'fazolaeva');
if (!Object.hasOwn(QUESTION_POOLS, selectedPool)) selectedPool = 'fazolaeva';
let pendingMistakePool = selectedPool;
const selectedQuestions = () => poolQuestions(questions, selectedPool);
const sourceLabel = q => `${QUESTION_POOLS[questionPool(q)]}${q.sourcePart ? ` · ч. ${q.sourcePart}` : ''} · №${q.sourceNumber ?? q.id}`;
let reviewFilter = 'wrong', historyResult = false, toastTimer;
let saved = null, timerLast = Date.now(), timerCarry = 0;
let inputModality = 'pointer';
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const liveAnimations = new Set();
const liveCounters = new Map();
let questionTransition = 0;
let questionBusy = false;
function stopMotion() {
  for (const [element, counter] of liveCounters) { cancelAnimationFrame(counter.frame); clearTimeout(counter.timer); element.textContent = counter.final; }
  liveCounters.clear();
  for (const animation of liveAnimations) animation.cancel();
  liveAnimations.clear();
}
function trackAnimation(animation, timeout) {
  liveAnimations.add(animation);
  // An inactive document can stop delivering animation frames. Always reveal its final state.
  const deadline = setTimeout(() => {
    if (liveAnimations.has(animation)) { try { animation.finish(); } catch {} }
  }, timeout + 80);
  animation.finished.catch(() => {}).finally(() => { clearTimeout(deadline); liveAnimations.delete(animation); });
}
function enter(element, { x = 0, y = 8, scale = 1, delay = 0, duration = 220 } = {}) {
  if (!element || reducedMotion.matches || inputModality === 'keyboard' || !element.animate) return;
  const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim();
  const animation = element.animate([
    { opacity: 0, transform: `translate(${x}px, ${y}px) scale(${scale})` },
    { opacity: 1, transform: 'translate(0, 0) scale(1)' },
  ], { duration, delay, easing, fill: 'backwards' });
  trackAnimation(animation, duration + delay);
}
function play(element, keyframes, options = {}) {
  if (!element || reducedMotion.matches || inputModality === 'keyboard' || !element.animate) return;
  const animation = element.animate(keyframes, { duration: 260, easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim(), ...options });
  trackAnimation(animation, (options.duration ?? 260) + (options.delay ?? 0));
  return animation;
}
function countScore() {
  const element = $('.score-live');
  if (!element || reducedMotion.matches || inputModality === 'keyboard') return;
  const final = Number(element.dataset.value);
  let started;
  const counter = { frame: 0, timer: 0, final: String(final) };
  liveCounters.set(element, counter);
  function settle() {
    cancelAnimationFrame(counter.frame);
    clearTimeout(counter.timer);
    if (element.isConnected) element.textContent = String(final);
    liveCounters.delete(element);
  }
  function step(now) {
    if (!element.isConnected) { settle(); return; }
    // Use the same clock for both endpoints, including the first frame after a paused tab.
    started ??= now;
    const progress = Math.max(0, Math.min(1, (now - started) / 650));
    element.textContent = Math.round(final * (1 - Math.pow(1 - progress, 3)));
    if (progress < 1) counter.frame = requestAnimationFrame(step);
    else settle();
  }
  element.textContent = '0';
  counter.frame = requestAnimationFrame(step);
  counter.timer = setTimeout(settle, 700);
}
function reflection() { return '<span class="surface-glint" aria-hidden="true"><span class="surface-reflection"></span></span>'; }
function trendChart() {
  const values = [...history].reverse().map(h => getStats(h).percent);
  const points = values.map((value, i) => [values.length === 1 ? 160 : 18 + i / (values.length - 1) * 284, 96 - value * .76]);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p[0]},${p[1]}`).join(' ');
  return `<div class="history-trend"><div class="trend-caption"><span>Результаты по попыткам</span><b>${values.length}</b></div><svg viewBox="0 0 320 112" role="img" aria-label="Результаты от старых к новым: ${values.map(v => v + '%').join(', ')}"><path class="trend-grid" d="M18 20H302M18 58H302M18 96H302"/><path class="trend-trace" d="${line}" pathLength="1"/><path class="trend-sheen" d="${line}" pathLength="1" aria-hidden="true"/>${points.length ? `<circle class="trend-halo" cx="${points.at(-1)[0]}" cy="${points.at(-1)[1]}" r="11" aria-hidden="true"/>` : ''}${points.map(([x,y],i) => `<circle class="trend-point" cx="${x}" cy="${y}" r="${i === points.length - 1 ? 5 : 3}"/>`).join('')}</svg><div class="trend-axis"><span>Раньше</span><span>Сейчас</span></div></div>`;
}
document.addEventListener('pointerdown', () => {
  inputModality = 'pointer'; document.documentElement.dataset.input = 'pointer';
}, { capture: true });
document.addEventListener('pointermove', event => {
  if (event.pointerType === 'mouse' && inputModality !== 'pointer') {
    inputModality = 'pointer';
    document.documentElement.dataset.input = 'pointer';
  }
}, { capture: true, passive: true });
document.addEventListener('keydown', () => {
  inputModality = 'keyboard'; document.documentElement.dataset.input = 'keyboard'; stopMotion();
}, { capture: true });
reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) stopMotion(); });

if (!Array.isArray(history)) history = [];
if (!Array.isArray(mistakes)) mistakes = [];
let theme = storage.get('theme', 'light');
if (!['light', 'dark'].includes(theme)) theme = 'light';
document.documentElement.dataset.theme = theme;
const plural = (n, one = 'вопрос', few = 'вопроса', many = 'вопросов') => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const duration = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const date = (time) => new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(time);
function announce(text) { $('#announcer').textContent = text; }
function toast(text) { clearTimeout(toastTimer); $('#toast').textContent = text; $('#toast').hidden = false; toastTimer = setTimeout(() => $('#toast').hidden = true, 3500); }
function header() {
  return `<header class="header"><button class="brand" data-action="home" aria-label="АТП-23 — на главную"><span class="brand-mark">${icon('cube')}</span><span>АТП-23</span></button><nav class="nav" aria-label="Основная навигация"><button class="nav-item ${screen === 'home' ? 'current' : ''}" data-action="home">Тренажёр</button><button class="nav-item ${screen === 'history' ? 'current' : ''}" data-action="history">Мои результаты${history.length ? `<span class="nav-count">${history.length}</span>` : ''}</button></nav><div class="header-end"><button class="icon-button theme-button" data-action="theme" aria-label="Включить ${theme === 'light' ? 'тёмную' : 'светлую'} тему">${icon(theme === 'light' ? 'moon' : 'sun')}</button></div></header>`;
}
function footer() {
  return `<footer class="footer"><span>Прогресс сохраняется в браузере</span><span>${icon('book')} По материалам АТП-23 · ${questions.length} вопросов</span></footer>`;
}
function mount(html, focus = true) {
  questionTransition++;
  questionBusy = false;
  document.documentElement.dataset.page = screen;
  const wasQuiz = !!$('.quiz-page');
  resetDepth();
  stopMotion();
  app.innerHTML = header() + html + footer();
  if (focus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    const main = $('#main');
    requestAnimationFrame(() => { if (main?.isConnected) main.focus({ preventScroll: true }); });
    if ($('.home')) {
      enter($('.home-heading'), { y: 6, duration: 180 });
      enter($('.count-panel'), { y: 12 });
      enter($('.mode-panel'), { y: 12, delay: 40 });
      enter($('.preparation-summary'), { y: 6, delay: 70, duration: 180 });
    } else if ($('.quiz-page')) {
      if (!wasQuiz) enter($('.quiz-sidebar'), { y: 8 });
    } else if ($('.results-page')) {
      enter($('.result-copy'), { y: 10 });
      enter($('.score-stage'), { y: 0, scale: .94, delay: 40, duration: 260 });
      document.querySelectorAll('.metric').forEach((element, i) => enter(element, { y: 14, delay: 60 + i * 45, duration: 240 }));
      countScore();
    } else if ($('.history-page')) {
      enter($('.history-overview'), { y: 12, duration: 260 });
      document.querySelectorAll('.history-item').forEach((element, i) => {
        enter(element, { x: 16, y: 0, delay: Math.min(i, 4) * 45, duration: 240 });
        const bar = element.querySelector('.history-bar i');
        play(bar, [{ transform: 'scaleX(0)' }, { transform: bar.style.transform }], { duration: 600, delay: Math.min(i, 4) * 45 });
      });
      enter($('.empty-state'), { y: 12, scale: .97 });
    } else enter(main, { y: 8 });
  }
}
function home(focus = true) {
  screen = 'home'; active = false;
  const pool = selectedQuestions();
  count = Math.max(1, Math.min(count, pool.length));
  const poolHistory = history.filter(h => selectedPool === 'all' || sessionPool(h) === selectedPool);
  const poolMistakes = pool.filter(q => mistakes.includes(q.id));
  const best = poolHistory.length ? Math.max(...poolHistory.map(h => getStats(h).percent)) : null;
  mount(`<main id="main" tabindex="-1" class="home page-enter">
    <div class="home-heading"><h1>Тестирование</h1><span class="quiet">${plural(pool.length)} в базе</span><span class="heading-line" aria-hidden="true"></span><span class="heading-accent" aria-hidden="true">${icon('cube')}</span></div>
    ${saved ? `<section class="resume-banner" aria-label="Сохранённая попытка"><span class="resume-icon">${icon('play')}</span><div><strong>Незавершённая попытка</strong><p>${QUESTION_POOLS[sessionPool(saved)]} · ${saved.mode === 'training' ? 'Тренировка' : 'Экзамен'} · отвечено ${getStats(saved).answered} из ${saved.questions.length}</p></div><button class="button tonal small" data-action="resume">Продолжить</button><button class="icon-button" data-action="discard" aria-label="Удалить незавершённую попытку">${icon('close')}</button></section>` : ''}
    <section class="pool-picker" aria-labelledby="pool-title"><h2 id="pool-title">Пул вопросов</h2><div class="pool-options" role="group" aria-label="Пул вопросов">${Object.entries(QUESTION_POOLS).map(([id, label]) => `<button class="pool-option ${selectedPool === id ? 'selected' : ''}" data-action="pool" data-value="${id}" aria-pressed="${selectedPool === id}"><span class="pool-check">${icon('check')}</span><span>${label}</span><span class="pool-size">${poolQuestions(questions, id).length}</span></button>`).join('')}</div></section>
    <section class="setup" aria-labelledby="setup-title"><h2 id="setup-title" class="sr-only">Настройки теста</h2><div class="setup-grid">
      <div class="count-panel depth-panel" data-depth><span class="surface-glint" aria-hidden="true"><span class="surface-reflection"></span></span><div class="spatial-object" aria-hidden="true"><span class="spatial-orbit orbit-back"></span><span class="solid-shadow"></span><div class="solid-rotor"><span class="solid-face face-front">?</span><span class="solid-face face-back">${icon('cube')}</span><span class="solid-face face-right">${icon('grid')}</span><span class="solid-face face-left">${icon('book')}</span><span class="solid-face face-top"><i></i><i></i><i></i><i></i></span><span class="solid-face face-bottom"></span></div><span class="spatial-orbit orbit-front"></span><span class="spatial-point point-one"></span><span class="spatial-point point-two"></span></div><div class="panel-title"><h3>Количество вопросов</h3><span class="count-pill">из ${pool.length}</span></div><div class="count-display"><input id="question-count" type="number" min="1" max="${pool.length}" value="${count}" aria-label="Количество вопросов"><div><span id="count-word">${plural(count).replace(/^\d+ /, '')}</span></div></div><input id="count-range" class="range" type="range" min="1" max="${pool.length}" value="${count}" aria-label="Выбрать количество вопросов" style="--fill:${(count - 1) / (pool.length - 1) * 100}%"><div class="range-labels"><span>1 вопрос</span><span>Все вопросы</span></div><div class="count-presets" aria-label="Быстрый выбор количества">${[...new Set([10, 20, 40, 80].filter(n => n < pool.length).concat(pool.length))].map(n => `<button class="preset ${count === n ? 'selected' : ''}" data-action="count" data-value="${n}" aria-pressed="${count === n}">${n === pool.length ? 'Все ' + n : n}</button>`).join('')}</div><div class="count-hint">${icon('shuffle')} Вопросы и варианты ответа перемешиваются.</div></div>
      <div class="mode-panel depth-panel" data-depth><span class="surface-glint" aria-hidden="true"><span class="surface-reflection"></span></span><div class="panel-title"><h3>Режим</h3><span class="panel-heading-icon" aria-hidden="true">${icon('cap')}</span></div><div class="mode-options" role="group" aria-label="Режим подготовки">${modeOption('training', 'book', 'Тренировка', 'Проверка после каждого ответа')}${modeOption('exam', 'cap', 'Экзамен', 'Проверка в конце попытки')}</div><button class="button primary start-button" data-action="start">${icon('play')} Начать ${mode === 'training' ? 'тренировку' : 'экзамен'}<span id="start-count">${count}</span></button><p class="start-note">${icon('clock')} <span id="time-estimate">Около ${Math.max(1, Math.round(count * .65))} мин</span><span>·</span> Без ограничения времени</p></div>
    </div></section>
    <section class="preparation-summary" aria-label="Статистика"><div class="summary-best"><span class="summary-icon" aria-hidden="true">${icon('chart')}</span><span class="quiet">Лучший результат</span><strong>${best === null ? '—' : best + '%'}</strong></div><button class="mistakes-button" data-action="mistakes" ${poolMistakes.length ? '' : 'disabled'}>${icon('repeat')} Повторить ошибки <span>${poolMistakes.length}</span></button></section>
  </main>`, focus);
}
function modeOption(value, symbol, title, description) {
  return `<button data-depth data-depth-strength="0.3" class="mode-option depth-panel ${mode === value ? 'selected' : ''}" data-action="mode" data-value="${value}" aria-pressed="${mode === value}">${reflection()}<span class="mode-icon">${icon(symbol)}</span><span><strong>${title}</strong><small>${description}</small></span><span class="radio-mark">${mode === value ? icon('check') : ''}</span></button>`;
}
function updateCount(value) {
  count = Math.max(1, Math.min(selectedQuestions().length, Math.trunc(Number(value)) || 1));
  $('#question-count').value = count; $('#count-range').value = count;
  $('#count-range').style.setProperty('--fill', `${(count - 1) / (selectedQuestions().length - 1) * 100}%`);
  $('#count-word').textContent = plural(count).replace(/^\d+ /, '');
  $('#start-count').textContent = count;
  $('#time-estimate').textContent = `Около ${Math.max(1, Math.round(count * .65))} мин`;
  document.querySelectorAll('.preset').forEach(el => { el.classList.toggle('selected', +el.dataset.value === count); el.setAttribute('aria-pressed', +el.dataset.value === count); });
}
function persist() {
  if (!active || !session) return;
  tick(); saved = session;
  storage.set('session', session);
}
function tick() {
  const now = Date.now();
  if (active && document.visibilityState !== 'hidden') {
    timerCarry += Math.max(0, now - timerLast);
    const seconds = Math.floor(timerCarry / 1000);
    session.elapsed += seconds;
    timerCarry -= seconds * 1000;
  }
  timerLast = now;
  if ($('#timer') && session) {
    $('#timer').textContent = duration(session.elapsed);
    const hand = $('.timer-label .icon path');
    if (hand && !reducedMotion.matches && inputModality !== 'keyboard') hand.style.transform = `rotate(${session.elapsed * 6}deg)`;
  }
}
function start(pool = selectedQuestions(), size = count, selectedMode = mode, poolId = selectedPool) {
  if (!pool.length) return;
  session = createSession(pool, size, selectedMode, poolId); active = true; historyResult = false; timerLast = Date.now(); timerCarry = 0;
  screen = 'quiz'; persist(); quiz();
}
function quiz(focus = true, direction = 1) {
  screen = 'quiz';
  const q = session.questions[session.index];
  const selected = session.answers[q.id];
  const checked = !!session.checked[q.id] && session.mode === 'training';
  const correct = isCorrect(q, selected);
  const stats = getStats(session);
  const html = `<main id="main" tabindex="-1" class="quiz-page page-enter"><div class="quiz-topline"><button class="text-button" data-action="exit">${icon('back')} Настройки</button><span class="quiz-mode">${icon(session.mode === 'training' ? 'book' : 'cap')} ${session.mode === 'training' ? 'Тренировка' : 'Экзамен'}</span><span class="timer-label">${icon('clock')}<span id="timer">${duration(session.elapsed)}</span></span><button class="icon-button quiz-map-toggle" data-action="show-map" aria-label="Навигация по вопросам">${icon('grid')}</button></div><div class="quiz-layout"><section class="question-area" aria-labelledby="question-title"><div class="question-scroll" tabindex="0" aria-label="Вопрос и варианты ответа"><div class="question-content"><div class="question-top"><span class="eyebrow">ВОПРОС <b>${String(session.index + 1).padStart(2, '0')}</b> <span class="quiet">/ ${session.questions.length}</span></span><span class="source-label">${sourceLabel(q)}</span></div><div class="progress-track" role="progressbar" aria-label="Отвечено вопросов" aria-valuemin="0" aria-valuemax="${stats.total}" aria-valuenow="${stats.answered}"><span style="transform:scaleX(${stats.answered / stats.total})"></span></div><h1 id="question-title">${esc(q.text)}</h1><p class="answer-instruction">Выберите один ответ</p><div class="answers" role="group" aria-label="Варианты ответа">${q.answers.map((a, i) => `<button data-depth data-depth-strength="0.18" class="answer depth-panel ${selected === a.id ? 'chosen' : ''} ${checked && a.correct ? 'correct' : ''} ${checked && selected === a.id && !a.correct ? 'incorrect' : ''}" data-action="answer" data-value="${a.id}" aria-pressed="${selected === a.id}" ${checked ? 'disabled' : ''}>${reflection()}<span class="answer-letter">${checked && a.correct ? icon('check') : checked && selected === a.id ? icon('close') : String.fromCharCode(65 + i)}</span><span>${esc(a.text)}</span>${checked && a.correct ? '<span class="answer-state">Верно</span>' : ''}</button>`).join('')}</div><div id="answer-feedback">${checked ? `<div class="feedback ${correct ? 'success' : 'error'}" role="status"><span class="feedback-icon">${icon(correct ? 'check' : 'book')}</span><div><strong>${correct ? 'Верно' : 'Неверно'}</strong>${correct ? '' : '<p>Правильный ответ выделен. Вопрос добавлен в список ошибок.</p>'}</div></div>` : ''}</div></div></div><div class="question-actions"><button class="button outline" data-action="previous" ${session.index === 0 ? 'disabled' : ''}>${icon('back')} Назад</button><div class="question-actions-right">${session.mode === 'training' && !checked ? `<button class="text-button" data-action="next">Пропустить</button><button class="button primary" data-action="check" ${selected === undefined ? 'disabled' : ''}>Проверить ответ ${icon('check')}</button>` : `<button class="button primary" data-action="next">${session.index === session.questions.length - 1 ? 'К результатам' : 'Следующий вопрос'} ${icon(session.index === session.questions.length - 1 ? 'chart' : 'play')}</button>`}</div></div><p class="keyboard-hint">Клавиши 1–${q.answers.length} — выбор ответа · Enter — ${checked || session.mode === 'exam' ? 'дальше' : 'проверить'}</p></section><aside class="quiz-sidebar"><div class="side-heading"><span class="side-icon">${icon('grid')}</span><h2>Вопросы</h2></div><p>Можно вернуться к любому вопросу.</p><div class="question-deck" aria-hidden="true"><span class="deck-layer layer-back"></span><span class="deck-layer layer-mid"></span><span class="deck-layer layer-front"><span>${String(session.index + 1).padStart(2, '0')}</span><small>/ ${session.questions.length}</small></span></div><div class="question-map" aria-label="Навигация по вопросам">${session.questions.map((question, i) => {
    const answered = session.answers[question.id] !== undefined;
    const shown = session.mode === 'training' && session.checked[question.id];
    const status = shown ? isCorrect(question, session.answers[question.id]) ? 'right' : 'wrong' : answered ? 'answered' : '';
    return `<button class="map-item ${i === session.index ? 'current' : ''} ${status}" data-action="jump" data-value="${i}" ${i === session.index ? 'aria-current="step"' : ''} aria-label="Вопрос ${i + 1}${shown ? status === 'right' ? ', верно' : ', ошибка' : answered ? ', ответ выбран' : ', без ответа'}">${i + 1}</button>`;
  }).join('')}</div><div class="map-legend"><span><i class="legend-dot answered"></i> ${session.mode === 'training' ? 'Проверен / выбран' : 'Ответ выбран'}</span><span><i class="legend-dot"></i> Без ответа</span></div><div class="sidebar-progress"><strong>${stats.answered}<span> / ${stats.total}</span></strong><span>ответов выбрано</span></div><button class="button tonal finish-button" data-action="finish">${icon('flag')} Завершить попытку</button><p class="save-note">Прогресс сохраняется в этом браузере</p></aside></div></main>`;
  const existing = $('.quiz-page');
  if (existing) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const scroll = $('.question-scroll');
    resetDepth();
    scroll.replaceChildren(...template.content.querySelector('.question-scroll').childNodes);
    $('.question-actions').replaceChildren(...template.content.querySelector('.question-actions').childNodes);
    $('.keyboard-hint').textContent = template.content.querySelector('.keyboard-hint').textContent;
    const mapScroll = $('.question-map').scrollTop;
    $('.quiz-sidebar').replaceChildren(...template.content.querySelector('.quiz-sidebar').childNodes);
    $('.question-map').scrollTop = mapScroll;
    scroll.scrollTop = 0;
  } else mount(html, focus);
  const clockHand = $('.timer-label .icon path');
  if (clockHand && !reducedMotion.matches && inputModality !== 'keyboard') {
    clockHand.style.transition = 'none';
    clockHand.style.transform = `rotate(${session.elapsed * 6}deg)`;
    requestAnimationFrame(() => { if (clockHand.isConnected) clockHand.style.removeProperty('transition'); });
  }
  if (!existing && focus) enter($('.question-content'), { x: 0, y: 10, duration: 180 });
}
async function goToQuestion(index) {
  if (questionBusy || !active || screen !== 'quiz' || index === session.index || index < 0 || index >= session.questions.length) return;
  const card = $('.question-area');
  const version = ++questionTransition;
  const direction = index > session.index ? 1 : -1;
  questionBusy = true;
  card.dataset.transitioning = 'true';
  card.setAttribute('aria-busy', 'true');
  try {
    const outgoing = play($('.question-content'), [
      { opacity: 1, transform: 'perspective(1000px) translateX(0) rotateY(0)' },
      { opacity: 0, transform: `perspective(1000px) translateX(${-direction * 14}px) rotateY(${-direction * 5}deg)` },
    ], { duration: 120, fill: 'forwards' });
    if (outgoing) await outgoing.finished.catch(() => {});
    if (version !== questionTransition || !active || screen !== 'quiz' || !card.isConnected) return;
    session.index = index;
    persist();
    quiz(false, direction);
    const incoming = play($('.question-content'), [
      { opacity: 0, transform: `perspective(1000px) translateX(${direction * 14}px) rotateY(${direction * 5}deg)` },
      { opacity: 1, transform: 'perspective(1000px) translateX(0) rotateY(0)' },
    ], { duration: 180 });
    play($('.layer-front'), [{ transform: 'translateZ(22px) rotateY(-18deg)' }, { transform: 'translateZ(22px) rotateY(0deg)' }], { duration: 180 });
    if (inputModality === 'keyboard') $('.question-scroll').focus({ preventScroll: true });
    announce(`Вопрос ${index + 1} из ${session.questions.length}`);
    if (incoming) await incoming.finished.catch(() => {});
  } finally {
    if (version === questionTransition) {
      questionBusy = false;
      card.removeAttribute('data-transitioning');
      card.removeAttribute('aria-busy');
    }
  }
}
function showQuestionMap() {
  $('#dialog').dataset.kind = 'question-map';
  $('#dialog-body').innerHTML = `<div class="map-dialog-heading"><h2 id="dialog-title">Вопросы</h2><button class="icon-button" data-action="close-dialog" aria-label="Закрыть">${icon('close')}</button></div><div class="dialog-question-map">${$('.question-map').innerHTML}</div><button class="button tonal" data-action="finish">${icon('flag')} Завершить попытку</button>`;
  $('#dialog').showModal();
  enter($('#dialog'), { y: 8, scale: .96, duration: 220 });
}
function selectAnswer(value) {
  if (questionBusy) return;
  const q = session.questions[session.index];
  if (session.mode === 'training' && session.checked[q.id]) return;
  session.answers[q.id] = Number(value);
  persist();
  document.querySelectorAll('.answer').forEach(button => {
    const selected = Number(button.dataset.value) === Number(value);
    button.classList.toggle('chosen', selected);
    button.setAttribute('aria-pressed', selected);
  });
  const check = $('[data-action="check"]');
  if (check) check.disabled = false;
  const stats = getStats(session);
  const progress = $('.progress-track');
  progress.setAttribute('aria-valuenow', stats.answered);
  progress.firstElementChild.style.transform = `scaleX(${stats.answered / stats.total})`;
  const mapButton = $(`[data-action="jump"][data-value="${session.index}"]`);
  mapButton.classList.add('answered');
  mapButton.setAttribute('aria-label', `Вопрос ${session.index + 1}, ответ выбран`);
  $('.sidebar-progress strong').innerHTML = `${stats.answered}<span> / ${stats.total}</span>`;
  $(`[data-action="answer"][data-value="${value}"]`).focus({ preventScroll: true });
  announce('Ответ выбран.');
}
function revealAnswer() {
  const q = session.questions[session.index];
  const selected = session.answers[q.id];
  const correct = isCorrect(q, selected);
  document.querySelectorAll('.answer').forEach(button => {
    const answer = q.answers.find(a => a.id === Number(button.dataset.value));
    button.disabled = true;
    button.classList.toggle('correct', answer.correct);
    button.classList.toggle('incorrect', !answer.correct && answer.id === selected);
    if (answer.correct || answer.id === selected) button.querySelector('.answer-letter').innerHTML = icon(answer.correct ? 'check' : 'close');
    if (answer.correct && !button.querySelector('.answer-state')) button.insertAdjacentHTML('beforeend', '<span class="answer-state">Верно</span>');
  });
  $('#answer-feedback').innerHTML = `<div class="feedback ${correct ? 'success' : 'error'}" role="status"><span class="feedback-icon">${icon(correct ? 'check' : 'book')}</span><div><strong>${correct ? 'Верно' : 'Неверно'}</strong>${correct ? '' : '<p>Правильный ответ выделен. Вопрос добавлен в список ошибок.</p>'}</div><span class="feedback-signal" aria-hidden="true">${icon(correct ? 'check' : 'close')}</span></div>`;
  $('.question-actions-right').innerHTML = `<button class="button primary" data-action="next">${session.index === session.questions.length - 1 ? 'К результатам' : 'Следующий вопрос'} ${icon(session.index === session.questions.length - 1 ? 'chart' : 'play')}</button>`;
  $('.keyboard-hint').textContent = `Клавиши 1–${q.answers.length} — выбор ответа · Enter — дальше`;
  const mapButton = $(`[data-action="jump"][data-value="${session.index}"]`);
  mapButton.classList.remove('answered');
  mapButton.classList.add(correct ? 'right' : 'wrong');
  mapButton.setAttribute('aria-label', `Вопрос ${session.index + 1}, ${correct ? 'верно' : 'ошибка'}`);
  enter($('.feedback'), { x: 0, y: 8, duration: 220 });
  play($('.feedback-signal'), [{ transform: 'scale(.85) rotate(-12deg)', opacity: 0 }, { transform: 'scale(1) rotate(0deg)', opacity: 1 }]);
  play(mapButton, [{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 160 });
}
function selectMode(value) {
  mode = value;
  document.querySelectorAll('.mode-option').forEach(button => {
    const selected = button.dataset.value === mode;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', selected);
    button.querySelector('.radio-mark').innerHTML = selected ? icon('check') : '';
  });
  $('.start-button').innerHTML = `${icon('play')} Начать ${mode === 'training' ? 'тренировку' : 'экзамен'}<span id="start-count">${count}</span>`;
}

function finish() {
  tick(); active = false;
  session.finishedAt = Date.now();
  const wrong = new Set(mistakes);
  session.questions.forEach(q => { if (isCorrect(q, session.answers[q.id])) wrong.delete(q.id); else wrong.add(q.id); });
  mistakes = [...wrong]; storage.set('mistakes', mistakes);
  history = [structuredClone(session), ...history].slice(0, 12);
  const stored = storage.set('history', history);
  storage.remove('session'); saved = null; reviewFilter = 'wrong'; historyResult = false; results();
  if (!stored) toast('История не сохранилась: хранилище браузера недоступно.');
}
function results() {
  screen = 'results'; active = false;
  const s = getStats(session);
  const title = 'Результат';
  const sub = `Верных ответов: ${s.correct} из ${s.total}.`;
  mount(`<main id="main" tabindex="-1" class="results-page page-enter"><div class="results-topline"><span class="eyebrow">${icon('flag')} ${historyResult ? 'СОХРАНЁННЫЙ РЕЗУЛЬТАТ' : 'ПОПЫТКА ЗАВЕРШЕНА'}</span><span class="quiet">${date(session.finishedAt)}</span></div><section class="result-hero"><div class="result-copy"><span class="result-chip">${session.mode === 'training' ? 'Тренировка' : 'Экзамен'} · ${QUESTION_POOLS[sessionPool(session)]}</span><h1>${title}</h1><p>${sub}</p><div class="result-actions"><button class="button primary" data-action="retry-wrong" ${s.wrong + s.skipped ? '' : 'disabled'}>${icon('repeat')} Разобрать ошибки <span class="button-badge">${s.wrong + s.skipped}</span></button><button class="button outline" data-action="new">Новая попытка</button></div></div><div class="score-stage depth-panel" data-depth data-depth-strength="0.6"><span class="score-orbit orbit-a" aria-hidden="true"></span><span class="score-orbit orbit-b" aria-hidden="true"></span><div class="score-ring" style="--score:${s.percent * 3.6}deg" role="img" aria-label="Правильных ответов ${s.percent} процентов"><div><strong class="sr-only">${s.percent}<span>%</span></strong><span class="score-number" aria-hidden="true"><span class="score-live" data-value="${s.percent}">${s.percent}</span><span>%</span></span><span>правильных ответов</span></div></div></div></section><div class="result-distribution" role="img" aria-label="Правильно: ${s.correct}, с ошибкой: ${s.wrong}, пропущено: ${s.skipped}"><span class="distribution-correct" style="flex:${s.correct}"></span><span class="distribution-wrong" style="flex:${s.wrong}"></span><span class="distribution-skipped" style="flex:${s.skipped}"></span></div><section class="result-metrics" aria-label="Статистика попытки"><div class="metric metric-correct depth-panel" data-depth data-depth-strength="0.4">${reflection()}${icon('check')}<strong>${s.correct}</strong><span>Правильно</span></div><div class="metric metric-wrong depth-panel" data-depth data-depth-strength="0.4">${reflection()}${icon('close')}<strong>${s.wrong}</strong><span>С ошибкой</span></div><div class="metric depth-panel" data-depth data-depth-strength="0.4">${reflection()}${icon('flag')}<strong>${s.skipped}</strong><span>Пропущено</span></div><div class="metric depth-panel" data-depth data-depth-strength="0.4">${reflection()}${icon('clock')}<strong>${duration(session.elapsed)}</strong><span>Время подготовки</span></div></section><section class="review-section" aria-labelledby="review-title"><div class="section-heading"><h2 id="review-title">Разбор ответов</h2><div class="filter-group" role="group" aria-label="Фильтр разбора"><button class="filter ${reviewFilter === 'wrong' ? 'selected' : ''}" data-action="filter" data-value="wrong" aria-pressed="${reviewFilter === 'wrong'}">Ошибки и пропуски <span>${s.wrong + s.skipped}</span></button><button class="filter ${reviewFilter === 'all' ? 'selected' : ''}" data-action="filter" data-value="all" aria-pressed="${reviewFilter === 'all'}">Все ${s.total}</button></div></div><div id="review-list">${reviewList()}</div></section></main>`);
}
function reviewList() {
  const filtered = session.questions.filter(q => reviewFilter === 'all' || !isCorrect(q, session.answers[q.id]));
  if (!filtered.length) return `<div class="empty-state compact"><span class="empty-icon">${icon('spark')}</span><h3>Ошибок нет</h3><p>Все ответы доступны во вкладке «Все».</p></div>`;
  return filtered.map(q => {
    const selected = session.answers[q.id];
    const right = q.answers.find(a => a.correct);
    const chosen = q.answers.find(a => a.id === selected);
    const correct = isCorrect(q, selected);
    return `<details class="review-item"><summary class="depth-panel" data-depth data-depth-strength="0.15"><span class="review-status ${correct ? 'right' : 'wrong'}">${icon(correct ? 'check' : selected === undefined ? 'flag' : 'close')}</span><span><small>ВОПРОС ${session.questions.indexOf(q) + 1} · ${sourceLabel(q)}${selected === undefined ? ' · ПРОПУЩЕН' : ''}</small><strong>${esc(q.text)}</strong></span><span class="details-plus" aria-hidden="true">+</span>${reflection()}</summary><div class="review-body">${!correct ? `<div class="review-answer user-answer"><span>${chosen ? 'Выбранный ответ' : 'Ответ не выбран'}</span>${chosen ? `<p>${esc(chosen.text)}</p>` : ''}</div>` : ''}<div class="review-answer right-answer"><span>${icon('check')} Правильный ответ</span><p>${esc(right.text)}</p></div></div></details>`;
  }).join('');
}
function showHistory() {
  screen = 'history'; active = false;
  mount(`<main id="main" tabindex="-1" class="history-page page-enter"><h1>История попыток</h1><p class="page-description">Последние 12 результатов хранятся только в этом браузере.</p>${history.length ? `<section class="history-overview"><div class="history-summary"><div><strong>${history.length}</strong><span>сохранённых попыток</span></div><div><strong>${Math.max(...history.map(h => getStats(h).percent))}%</strong><span>лучший результат</span></div><div><strong>${mistakes.length}</strong><span>вопросов на повторение</span></div><button class="button primary" data-action="mistakes" data-value="all" ${mistakes.length ? '' : 'disabled'}>${icon('repeat')} Поработать над ошибками</button></div>${trendChart()}</section><div class="history-list">${history.map((h, i) => { const s = getStats(h); return `<button class="history-item depth-panel" data-depth data-depth-strength="0.25" data-action="history-detail" data-value="${i}">${reflection()}<span class="history-icon">${icon(h.mode === 'training' ? 'book' : 'cap')}</span><span class="history-item-title"><strong>${h.mode === 'training' ? 'Тренировка' : 'Экзамен'}</strong><small>${QUESTION_POOLS[sessionPool(h)]} · ${date(h.finishedAt)} · ${plural(s.total)} · ${duration(h.elapsed)}</small></span><span class="history-bar"><i style="transform:scaleX(${s.percent / 100})"></i></span><span class="history-percent">${s.percent}%</span><span class="history-detail">Разбор ${icon('book')}</span></button>`; }).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">${icon('chart')}</span><h2>Нет завершённых попыток</h2><p>После завершения теста здесь появятся результат и разбор ответов.</p><button class="button primary" data-action="home">К тестированию</button></div>`}</main>`);
}
function dialog(title, description, buttons) {
  $('#dialog-body').innerHTML = `<span class="dialog-symbol">${icon('flag')}</span><h2 id="dialog-title">${title}</h2><p>${description}</p><div class="dialog-actions">${buttons.map(b => `<button class="button ${b.primary ? 'primary' : 'tonal'}" data-action="${b.action}">${b.text}</button>`).join('')}</div>`;
  $('#dialog').showModal();
  enter($('#dialog'), { y: 8, scale: .96, duration: 250 });
}
function closeDialog() { $('#dialog').getAnimations().forEach(animation => animation.cancel()); $('#dialog').close(); delete $('#dialog').dataset.kind; }
function finishRequest() {
  const s = getStats(session);
  const unchecked = session.mode === 'training' ? session.questions.filter(q => session.answers[q.id] !== undefined && !session.checked[q.id]).length : 0;
  if (s.skipped || unchecked) dialog('Завершить попытку?', `${s.skipped ? `${plural(s.skipped)} без ответа. Они попадут в список на повторение. ` : ''}${unchecked ? 'Выбранные ответы тоже будут проверены.' : ''}`, [{ text: 'Продолжить', action: 'close-dialog' }, { text: 'Завершить', action: 'confirm-finish', primary: true }]);
  else finish();
}
function leave(destination) {
  if (active) { persist(); dialog('Выйти из попытки?', 'Ответы сохранены. Продолжить попытку можно на главной странице.', [{ text: 'Продолжить попытку', action: 'close-dialog' }, { text: destination === 'history' ? 'К результатам' : 'К настройкам', action: destination === 'history' ? 'leave-history' : 'leave-home', primary: true }]); }
  else destination === 'history' ? showHistory() : home();
}
function next() {
  if (questionBusy) return;
  if (session.index < session.questions.length - 1) return goToQuestion(session.index + 1);
  finishRequest();
}
const actions = {
  home: () => leave('home'), history: () => leave('history'), exit: () => leave('home'),
  theme: () => { theme = theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = theme; storage.set('theme', theme); $('meta[name="theme-color"]').content = theme === 'dark' ? '#171c17' : '#f6f7f2'; const button = $('.theme-button'); button.innerHTML = icon(theme === 'light' ? 'moon' : 'sun'); button.setAttribute('aria-label', `Включить ${theme === 'light' ? 'тёмную' : 'светлую'} тему`); },
  count: (value) => { updateCount(value); play($('#question-count'), [{ transform: 'translateY(3px)', opacity: .6 }, { transform: 'translateY(0)', opacity: 1 }], { duration: 160 }); },
  pool: (value) => {
    if (!Object.hasOwn(QUESTION_POOLS, value) || screen !== 'home') return;
    selectedPool = value; storage.set('pool', value); home(false);
    $(`[data-action="pool"][data-value="${value}"]`).focus({ preventScroll: true });
  },
  mode: selectMode,
  start: () => { updateCount($('#question-count').value); if (saved) dialog('Начать новую попытку?', 'Незавершённая попытка будет заменена новой подборкой вопросов.', [{ text: 'Отмена', action: 'close-dialog' }, { text: 'Начать новую', action: 'confirm-start', primary: true }]); else start(); },
  'confirm-start': () => { closeDialog(); start(); },
  resume: () => { session = saved; active = true; historyResult = false; timerLast = Date.now(); timerCarry = 0; quiz(); },
  discard: () => dialog('Удалить эту попытку?', 'Незаконченные ответы будут удалены. Завершённые результаты останутся в истории.', [{ text: 'Оставить', action: 'close-dialog' }, { text: 'Удалить', action: 'confirm-discard', primary: true }]),
  'confirm-discard': () => { closeDialog(); saved = null; storage.remove('session'); home(); },
  answer: selectAnswer,
  check: () => {
    if (questionBusy) return;
    const q = session.questions[session.index];
    if (session.answers[q.id] === undefined) return;
    session.checked[q.id] = true; persist(); revealAnswer();
    $('[data-action="next"]').focus({ preventScroll: true });
    announce(isCorrect(q, session.answers[q.id]) ? 'Ответ верный.' : `Ответ неверный. Правильный ответ: ${q.answers.find(a => a.correct).text}`);
  },
  next,
  previous: () => goToQuestion(session.index - 1),
  jump: (value) => { if ($('#dialog').open && $('#dialog').dataset.kind === 'question-map') closeDialog(); return goToQuestion(Number(value)); },
  'show-map': showQuestionMap,
  finish: () => { if (questionBusy) return; if ($('#dialog').open && $('#dialog').dataset.kind === 'question-map') closeDialog(); finishRequest(); },
  'confirm-finish': () => { closeDialog(); finish(); },
  'close-dialog': closeDialog,
  'leave-home': () => { closeDialog(); active = false; home(); },
  'leave-history': () => { closeDialog(); active = false; showHistory(); },
  filter: (value) => { reviewFilter = value; $('#review-list').innerHTML = reviewList(); enter($('#review-list'), { y: 6, duration: 180 }); document.querySelectorAll('.filter').forEach(el => { el.classList.toggle('selected', el.dataset.value === value); el.setAttribute('aria-pressed', el.dataset.value === value); }); },
  'retry-wrong': () => {
    const pool = session.questions.filter(q => !isCorrect(q, session.answers[q.id]));
    if (!pool.length) return;
    if (saved) dialog('Заменить сохранённую попытку?', 'Начнём тренировку по ошибкам из этого результата. Незавершённая попытка будет заменена.', [{ text: 'Отмена', action: 'close-dialog' }, { text: 'Начать повторение', action: 'confirm-retry', primary: true }]);
    else start(pool, pool.length, 'training', sessionPool(session));
  },
  'confirm-retry': () => { closeDialog(); const pool = session.questions.filter(q => !isCorrect(q, session.answers[q.id])); start(pool, pool.length, 'training', sessionPool(session)); },
  mistakes: (value) => {
    pendingMistakePool = value === 'all' ? 'all' : selectedPool;
    const pool = poolQuestions(questions, pendingMistakePool).filter(q => mistakes.includes(q.id));
    if (!pool.length) return;
    if (saved) dialog('Заменить сохранённую попытку?', 'Будет создана тренировка по вопросам из списка ошибок.', [{ text: 'Отмена', action: 'close-dialog' }, { text: 'Повторить ошибки', action: 'confirm-mistakes', primary: true }]);
    else start(pool, pool.length, 'training', pendingMistakePool);
  },
  'confirm-mistakes': () => { closeDialog(); const pool = poolQuestions(questions, pendingMistakePool).filter(q => mistakes.includes(q.id)); start(pool, pool.length, 'training', pendingMistakePool); },
  new: () => home(),
  'history-detail': (value) => { session = structuredClone(history[Number(value)]); historyResult = true; reviewFilter = 'wrong'; results(); },
};
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (button && !button.disabled) actions[button.dataset.action]?.(button.dataset.value);
});
document.addEventListener('toggle', event => {
  if (event.target.matches?.('.review-item[open]')) enter(event.target.querySelector('.review-body'), { y: 4, duration: 160 });
}, { capture: true });
document.addEventListener('input', event => { if (event.target.id === 'count-range') updateCount(event.target.value); });
document.addEventListener('change', event => { if (event.target.id === 'question-count') updateCount(event.target.value); });
document.addEventListener('keydown', event => {
  if (screen !== 'quiz' || !active || $('#dialog').open || /INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.ctrlKey || event.altKey || event.metaKey || event.repeat || questionBusy) return;
  if (/^[1-5]$/.test(event.key)) { const buttons = [...document.querySelectorAll('[data-action="answer"]')]; buttons[Number(event.key) - 1]?.click(); event.preventDefault(); }
  if (event.key === 'Enter' && event.target.closest('[data-action="answer"]')) {
    const button = $('[data-action="check"]') || $('[data-action="next"]');
    button?.click(); event.preventDefault(); return;
  }
  // Other focused buttons keep their native Enter behavior.
  if (event.key === 'Enter' && !event.target.closest('button, a, summary')) { const check = $('[data-action="check"]'); (check || $('[data-action="next"]'))?.click(); event.preventDefault(); }
});
document.addEventListener('visibilitychange', () => { timerLast = Date.now(); if (active) storage.set('session', session); });
window.addEventListener('pagehide', persist);
setInterval(() => { tick(); if (active) storage.set('session', session); }, 1000);

try {
  const pools = await Promise.all(['questions.json', 'questions-zhanekeshova.json'].map(async file => {
    const response = await fetch(new URL(file, import.meta.url));
    if (!response.ok) throw new Error('Questions unavailable: ' + file);
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error('Invalid question pool');
    return data;
  }));
  questions = pools.flat();
  if (new Set(questions.map(q => q.id)).size !== questions.length || questions.some(q => !q.text || !['fazolaeva', 'zhanekeshova'].includes(q.pool) || !Array.isArray(q.answers) || q.answers.length < 2 || q.answers.filter(a => a.correct).length !== 1)) throw new Error('Invalid questions');
  const candidate = storage.get('session', null);
  saved = validSession(candidate, questions) ? candidate : null;
  if (!saved) storage.remove('session');
  history = history.filter(h => validSession(h, questions) && Number.isFinite(h.finishedAt)).slice(0, 12);
  mistakes = mistakes.filter(id => questions.some(q => q.id === id));
  home();
} catch (error) {
  app.innerHTML = `<main id="main" class="empty-state"><span class="empty-icon">${icon('book')}</span><h1>Вопросы пока не загрузились</h1><p>Проверь соединение и попробуй обновить страницу.</p><button class="button primary" id="reload">Попробовать ещё раз</button></main>`;
  $('#reload').addEventListener('click', () => location.reload());
  console.error(error);
}
