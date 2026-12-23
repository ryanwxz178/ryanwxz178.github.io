/* Shared controls for the two upstream-built games. The frame stays a separate page. */
(() => {
'use strict';
const main = document.querySelector('.original-page[data-original]');
if (!main) return;
const cabinet = main.querySelector('.cabinet');
const frame = main.querySelector('iframe');
const curtain = main.querySelector('#original-curtain');
const pause = main.querySelector('#pause');
const reset = main.querySelector('#reset');
const wide = main.querySelector('#wide');
const sound = main.querySelector('#sound');
const swap = main.querySelector('#swap');
const resume = main.querySelector('#original-resume');
const en = document.documentElement.lang === 'en';
const text = (zh, eng) => en ? eng : zh;
let paused = false, big = false, soundOn = false;

function gameWindow() {
  try { return frame.contentWindow; } catch (_) { return null; }
}
function gameEngine() {
  try { const win = gameWindow(); return win && win.cc ? win.cc : null; } catch (_) { return null; }
}
function applySound() {
  const cc = gameEngine();
  if (!cc || !cc.audioEngine) return;
  try {
    const audio = cc.audioEngine;
    audio.setEffectsVolume?.(soundOn ? 1 : 0);
    audio.setMusicVolume?.(soundOn ? 1 : 0);
    if (!soundOn) audio.stopAllEffects?.();
  } catch (_) { /* The original engine decides which audio calls exist. */ }
}
function applyPause() {
  const cc = gameEngine();
  if (!cc) return;
  try {
    if (paused) {
      cc.director?.pause?.();
      cc.audioEngine?.pauseAll?.();
    } else {
      cc.director?.resume?.();
      cc.audioEngine?.resumeAll?.();
      applySound();
    }
  } catch (_) { /* A still-loading original has no director yet. */ }
}
function setPaused(value) {
  if (paused === value) return;
  paused = value;
  curtain.hidden = !value;
  pause.setAttribute('aria-pressed', String(value));
  pause.textContent = value ? text('继续', 'Resume') : text('暂停', 'Pause');
  applyPause();
}
function setWide(value) {
  big = value;
  cabinet.classList.toggle('enlarged', value);
  wide.setAttribute('aria-pressed', String(value));
  wide.textContent = value ? '×' : '⛶';
  const label = value ? text('退出放大', 'Exit expanded view') : text('放大画面', 'Expand view');
  wide.title = label;
  wide.setAttribute('aria-label', label);
  if (!value) pause.focus({preventScroll: true});
}
function isTyping(event) {
  const node = event.target;
  return !!(node && (node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName || '')));
}
function keydown(event) {
  if (isTyping(event) || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === 'Escape' && big) { event.preventDefault(); setWide(false); return; }
  if (event.code === 'KeyP' && !event.repeat) { event.preventDefault(); setPaused(!paused); }
}
function connectFrameKeys() {
  try {
    const doc = frame.contentDocument;
    if (doc && !doc.documentElement.dataset.workshopKeys) {
      doc.documentElement.dataset.workshopKeys = '1';
      doc.addEventListener('keydown', keydown, true);
    }
  } catch (_) { /* Same-origin by design; ignore a transient loading document. */ }
}
function swapFruit() {
  const cc = gameEngine();
  if (!cc) return;
  try {
    const node = cc.find('Canvas/mainGameUi');
    const owner = (node && node._components || []).find(part => typeof part.adsButtonFunc === 'function');
    owner?.adsButtonFunc?.();
  } catch (_) { /* The scene may still be loading or have restarted. */ }
}
function onFrameLoad() {
  connectFrameKeys();
  // Cocos injects its engine asynchronously near the end of the original page.
  setTimeout(applySound, 80);
  setTimeout(() => { applySound(); if (paused) applyPause(); connectFrameKeys(); }, 900);
}
frame.addEventListener('load', onFrameLoad);
document.addEventListener('keydown', keydown);
if (resume) resume.addEventListener('click', () => setPaused(false));
pause.addEventListener('click', () => setPaused(!paused));
wide.addEventListener('click', () => setWide(!big));
reset.addEventListener('click', () => {
  setPaused(false);
  try { frame.contentWindow.location.reload(); } catch (_) { frame.src = frame.src; }
});
if (sound) sound.addEventListener('click', () => {
  soundOn = !soundOn;
  sound.setAttribute('aria-pressed', String(soundOn));
  applySound();
});
if (swap) swap.addEventListener('click', swapFruit);
if (curtain) curtain.addEventListener('click', event => {
  if (event.target === curtain) setPaused(false);
});
onFrameLoad();
})();
