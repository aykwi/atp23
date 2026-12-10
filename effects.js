// Decorative depth reacts only to a fine pointer. No render loop runs while idle.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
let panel = null;
let frame = 0;
let position = null;
const waves = new Set();

export function resetDepth() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  position = null;
  if (panel) {
    panel.style.removeProperty('transform');
    panel.removeAttribute('data-depth-active');
    panel.querySelector('.solid-rotor')?.style.removeProperty('transform');
    panel.querySelector('.surface-reflection')?.style.removeProperty('transform');
  }
  panel = null;
  for (const wave of waves) { wave.getAnimations().forEach(a => a.cancel()); wave.remove(); }
  waves.clear();
}
function paintDepth() {
  frame = 0;
  if (!panel?.isConnected || !position) return;
  const { x, y } = position;
  const strength = Number(panel.dataset.depthStrength || 1);
  panel.style.transform = `perspective(1100px) rotateX(${-y * 2.3 * strength}deg) rotateY(${x * 2.8 * strength}deg)`;
  panel.dataset.depthActive = 'true';
  const rotor = panel.querySelector('.solid-rotor');
  if (rotor) rotor.style.transform = `rotateX(${-24 - y * 18}deg) rotateY(${-34 + x * 30}deg) rotateZ(${-6 + x * 4}deg)`;
  const reflection = panel.querySelector('.surface-reflection');
  if (reflection) reflection.style.transform = `translate(${x * 20}%, ${y * 15}%) rotate(-25deg)`;
}
document.addEventListener('pointermove', event => {
  if (event.buttons) { if (panel) resetDepth(); return; }
  if (event.pointerType !== 'mouse' || reduced.matches || !finePointer.matches) return;
  const next = event.target.closest('[data-depth]');
  if (!next) { if (panel) resetDepth(); return; }
  if (panel !== next) { resetDepth(); panel = next; }
  const rect = panel.getBoundingClientRect();
  position = { x: Math.max(-1, Math.min(1, (event.clientX - rect.left) / rect.width * 2 - 1)), y: Math.max(-1, Math.min(1, (event.clientY - rect.top) / rect.height * 2 - 1)) };
  if (!frame) frame = requestAnimationFrame(paintDepth);
}, { passive: true });
document.addEventListener('pointerout', event => {
  if (panel && !panel.contains(event.relatedTarget)) resetDepth();
}, { passive: true });
document.addEventListener('pointerdown', event => {
  resetDepth();
  const button = event.target.closest('.button:not(:disabled), .preset:not(:disabled), .answer:not(:disabled), .map-item:not(:disabled), .history-item, .filter, .nav-item, .mode-option');
  if (!button || reduced.matches || !button.animate) return;
  const rect = button.getBoundingClientRect();
  const diameter = Math.max(rect.width, rect.height) * 2;
  const wave = document.createElement('span');
  wave.className = 'press-wave';
  wave.setAttribute('aria-hidden', 'true');
  Object.assign(wave.style, { width: `${diameter}px`, height: `${diameter}px`, left: `${event.clientX - rect.left - diameter / 2}px`, top: `${event.clientY - rect.top - diameter / 2}px` });
  button.append(wave);
  waves.add(wave);
  const animation = wave.animate([{ opacity: .24, transform: 'scale(.3)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
  animation.finished.catch(() => {}).finally(() => { wave.remove(); waves.delete(wave); });
}, { passive: true });
document.addEventListener('keydown', resetDepth, { capture: true });
document.addEventListener('visibilitychange', () => {
  document.documentElement.dataset.backgroundPaused = String(document.hidden);
  if (document.hidden) resetDepth();
});
window.addEventListener('blur', resetDepth);
reduced.addEventListener('change', resetDepth);
finePointer.addEventListener('change', resetDepth);
