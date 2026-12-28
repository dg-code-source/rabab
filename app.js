import { RababAudioEngine } from './audio-engine.js';
import {
  PRELOADED_SHABADS,
  DEFAULT_SHABAD_ID,
  buildDeckSwars,
  parseShabadText,
  serializeShabadToText
} from './shabads.js';

const audio = new RababAudioEngine();
const shabadSelect = document.getElementById('shabadSelect');
const demoBtn = document.getElementById('demoBtn');
const tanpuraBtn = document.getElementById('tanpuraBtn');
const surBtn = document.getElementById('surBtn');
const pasteBtn = document.getElementById('pasteBtn');
const pasteModal = document.getElementById('pasteModal');
const closePasteBtn = document.getElementById('closePasteBtn');
const cancelPasteBtn = document.getElementById('cancelPasteBtn');
const loadPasteBtn = document.getElementById('loadPasteBtn');
const pasteTitleInput = document.getElementById('pasteTitleInput');
const pasteTextarea = document.getElementById('pasteTextarea');
const pasteError = document.getElementById('pasteError');
const settingsBtn = document.getElementById('settingsBtn');
const settingsBackdrop = document.getElementById('settingsBackdrop');
const closeSettingsBtn = document.getElementById('closeSettingsBtn');
const demoSpeedSlider = document.getElementById('demoSpeedSlider');
const demoSpeedLabel = document.getElementById('demoSpeedLabel');
const resetAudioBtn = document.getElementById('resetAudioBtn');
const audioStatusHint = document.getElementById('audioStatusHint');
const instrumentBtns = [...document.querySelectorAll('[data-instrument]')];
const instrumentStatus = document.getElementById('instrumentStatus');
const customWavInput = document.getElementById('customWavInput');
const customWavStatus = document.getElementById('customWavStatus');
const customWavError = document.getElementById('customWavError');
const pitchMatchSlider = document.getElementById('pitchMatchSlider');
const pitchMatchLabel = document.getElementById('pitchMatchLabel');
const revertRababBtn = document.getElementById('revertRababBtn');
const lineMeta = document.getElementById('lineMeta');
const lyricText = document.getElementById('lyricText');
const swarStrip = document.getElementById('swarStrip');
const shabadSubtitle = document.getElementById('shabadSubtitle');
const restartLineBtn = document.getElementById('restartLineBtn');
const restartShabadBtn = document.getElementById('restartShabadBtn');
const padDeck = document.getElementById('padDeck');

const activePointers = new Map();
const padBySwarId = new Map();
const wrongTimers = new WeakMap();
let padHitAreas = [];

let shabads = [...PRELOADED_SHABADS];
let activeShabad = shabads.find((s) => s.id === DEFAULT_SHABAD_ID) || shabads[0];
let deckSwars = [];
let lineIndex = 0;
let tokenIndex = 0;
let isComplete = false;
let advanceTimer = null;
let isDemoPlaying = false;
let demoStartToken = 0;
let demoTimer = null;
let demoPressTimer = null;
let demoTokenIndex = -1;
let demoSpeed = 1.0;

const BASE_DEMO_STEP_MS = 720;
const HOLD_STEP_RATIO = 0.85;
const INSTRUMENT_KEY = 'rabab-instrument';

function clearDemoTimer() {
  if (demoTimer !== null) {
    clearTimeout(demoTimer);
    demoTimer = null;
  }
  if (demoPressTimer !== null) {
    clearTimeout(demoPressTimer);
    demoPressTimer = null;
  }
}

function updateSurButton() {
  const preset = audio.getSurPreset();
  surBtn.textContent = `${preset.label} · ${preset.note}`;
}

function updateDemoButton() {
  demoBtn.textContent = isDemoPlaying ? '■ Stop' : '▶ Demo';
  demoBtn.classList.toggle('is-active', isDemoPlaying);
  demoBtn.setAttribute('aria-pressed', String(isDemoPlaying));
}

function stopDemo() {
  // Bump start token so any in-flight toggleDemo() unlock await cancels cleanly.
  demoStartToken += 1;
  if (!isDemoPlaying && demoTimer === null && demoPressTimer === null) return;
  clearDemoTimer();
  isDemoPlaying = false;
  demoTokenIndex = -1;
  audio.stopSustained();
  updateDemoButton();
  for (const pad of padBySwarId.values()) {
    pad.classList.remove('is-pressed');
  }
  renderGuide();
}

function scheduleDemoStep() {
  if (!isDemoPlaying) return;
  const line = getCurrentLine();
  if (!line) {
    stopDemo();
    return;
  }

  if (demoTokenIndex >= line.tokens.length) {
    if (lineIndex + 1 < activeShabad.lines.length) {
      demoTimer = window.setTimeout(() => {
        demoTimer = null;
        if (!isDemoPlaying) return;
        lineIndex += 1;
        demoTokenIndex = 0;
        tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[lineIndex].tokens, 0));
        scheduleDemoStep();
      }, Math.round(620 / demoSpeed));
    } else {
      stopDemo();
      lineIndex = 0;
      tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[0].tokens, 0));
      renderGuide();
    }
    return;
  }

  const tok = line.tokens[demoTokenIndex];
  const stepMs = Math.round(BASE_DEMO_STEP_MS / demoSpeed);
  renderGuide();

  for (const pad of padBySwarId.values()) {
    pad.classList.remove('is-pressed');
  }

  let delayMs = stepMs;
  if (tok.kind === 'swar') {
    // Sustained sounds ring through any following '-' holds, with a slight gap before the next note.
    let holds = 0;
    while (line.tokens[demoTokenIndex + 1 + holds]?.kind === 'hold') holds += 1;
    const holdSec = (stepMs * (1 + holds * HOLD_STEP_RATIO) * 0.94) / 1000;
    audio.playNote(tok, { gain: 0.92, holdSec });
    const pad = padBySwarId.get(tok.id);
    if (pad) {
      pad.classList.add('is-pressed');
      if (demoPressTimer !== null) clearTimeout(demoPressTimer);
      demoPressTimer = window.setTimeout(() => {
        demoPressTimer = null;
        pad.classList.remove('is-pressed');
      }, Math.max(180, Math.round(stepMs * 0.72)));
    }
  } else {
    delayMs = Math.round(stepMs * HOLD_STEP_RATIO);
  }

  demoTokenIndex += 1;
  demoTimer = window.setTimeout(() => {
    demoTimer = null;
    scheduleDemoStep();
  }, delayMs);
}

async function toggleDemo() {
  if (isDemoPlaying) {
    stopDemo();
    return;
  }
  const myToken = ++demoStartToken;
  clearAdvanceTimer();
  await audio.unlock();
  // Bail out if another action cancelled or superseded this demo start.
  if (myToken !== demoStartToken || isDemoPlaying) return;
  audio.preload(deckSwars);

  if (isComplete) {
    isComplete = false;
    lineIndex = 0;
  }
  demoTokenIndex = 0;
  isDemoPlaying = true;
  updateDemoButton();
  scheduleDemoStep();
}

async function toggleTanpura() {
  const next = !audio.tanpuraEnabled;
  const active = await audio.setTanpuraEnabled(next);
  const actual = Boolean(audio.tanpuraEnabled && active);
  tanpuraBtn.classList.toggle('is-active', actual);
  tanpuraBtn.setAttribute('aria-pressed', String(actual));
}

function handleCycleSur() {
  stopDemo();
  audio.cycleSur();
  updateSurButton();
  if (audio.ctx) {
    audio.preload(deckSwars);
  }
}

function clearAdvanceTimer() {
  if (advanceTimer !== null) {
    clearTimeout(advanceTimer);
    advanceTimer = null;
  }
}

function getCurrentLine() {
  return activeShabad.lines[lineIndex] || null;
}

function findNextSwarIndex(tokens, fromIdx) {
  for (let i = fromIdx; i < tokens.length; i++) {
    if (tokens[i].kind === 'swar') return i;
  }
  return -1;
}

function getTargetSwar() {
  if (isComplete) return null;
  const line = getCurrentLine();
  if (!line) return null;
  const idx = isDemoPlaying ? demoTokenIndex : tokenIndex;
  const tok = line.tokens[idx];
  return tok && tok.kind === 'swar' ? tok : null;
}

function createPadGlyph(swar) {
  const glyph = document.createElement('span');
  glyph.className = 'pad-glyph';

  const topMarks = document.createElement('span');
  topMarks.className = 'pad-mark-top';
  if (swar.accidental === 'tivra') {
    const tivra = document.createElement('span');
    tivra.className = 'tivra-mark';
    topMarks.appendChild(tivra);
  }
  if (swar.octave > 0) {
    const dot = document.createElement('span');
    dot.className = 'dot-mark';
    topMarks.appendChild(dot);
  }

  const base = document.createElement('span');
  base.className = 'pad-base';
  base.textContent = swar.base;

  const bottomMarks = document.createElement('span');
  bottomMarks.className = 'pad-mark-bottom';
  if (swar.accidental === 'komal') {
    const komal = document.createElement('span');
    komal.className = 'komal-mark';
    bottomMarks.appendChild(komal);
  }
  if (swar.octave < 0) {
    const dot = document.createElement('span');
    dot.className = 'dot-mark';
    bottomMarks.appendChild(dot);
  }

  glyph.append(topMarks, base, bottomMarks);
  return glyph;
}

function populateShabadSelector() {
  shabadSelect.innerHTML = '';
  for (const shabad of shabads) {
    const option = document.createElement('option');
    option.value = shabad.id;
    option.textContent = shabad.title;
    option.selected = shabad.id === activeShabad.id;
    shabadSelect.appendChild(option);
  }
}

function refreshPadHitAreas() {
  padHitAreas = [];
  for (const swar of deckSwars) {
    const pad = padBySwarId.get(swar.id);
    if (!pad) continue;
    padHitAreas.push({ swar, pad, rect: pad.getBoundingClientRect() });
  }
}

function findPadAtPoint(clientX, clientY) {
  for (const area of padHitAreas) {
    const r = area.rect;
    if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
      return area;
    }
  }
  const el = document.elementFromPoint(clientX, clientY);
  const pad = el ? el.closest('.swar-pad') : null;
  if (!pad) return null;
  const swar = deckSwars.find((s) => s.id === pad.dataset.swarId);
  return swar ? { swar, pad } : null;
}

function isPadStillHeld(pad, excludePointerId = null) {
  for (const [id, entry] of activePointers.entries()) {
    if (id !== excludePointerId && entry.pad === pad) return true;
  }
  return false;
}

function clearActivePointers() {
  for (const entry of activePointers.values()) {
    if (entry.voice) entry.voice.stop(0.03);
  }
  activePointers.clear();
}

function renderDeck() {
  clearActivePointers();
  deckSwars = buildDeckSwars(activeShabad);
  padDeck.innerHTML = '';
  padBySwarId.clear();

  const portraitCols = deckSwars.length <= 8 ? 4 : deckSwars.length <= 12 ? 4 : 5;
  padDeck.style.setProperty('--portrait-cols', String(portraitCols));

  for (const swar of deckSwars) {
    const pad = document.createElement('button');
    pad.type = 'button';
    pad.className = 'swar-pad';
    if (swar.key === 'S') pad.classList.add('is-sa');
    if (swar.accidental !== 'shuddha') pad.classList.add('is-altered');
    pad.dataset.swarId = swar.id;
    pad.setAttribute('aria-label', swar.label);

    if (swar.key === 'S') {
      const marker = document.createElement('span');
      marker.className = 'pad-sa-tag';
      marker.setAttribute('aria-hidden', 'true');
      pad.appendChild(marker);
    }

    pad.appendChild(createPadGlyph(swar));

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      handlePadPress(swar, pad, e.pointerId);
    });

    padDeck.appendChild(pad);
    padBySwarId.set(swar.id, pad);
  }
  updateTargetHighlight();
  window.requestAnimationFrame(refreshPadHitAreas);
}

function updateTargetHighlight() {
  const target = getTargetSwar();
  for (const [swarId, pad] of padBySwarId.entries()) {
    pad.classList.toggle('is-target', Boolean(target && target.id === swarId));
  }
}

const graphemeSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('hi', { granularity: 'grapheme' })
    : null;

/**
 * Splits a lyric line into display grapheme clusters (Devanagari aksharas kept
 * intact with their matras, nukta, virama conjuncts, and anusvara marks).
 */
function splitLyricGraphemes(text) {
  if (!text) return [];
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (part) => part.segment);
  }
  // Fallback for older WebViews lacking Intl.Segmenter.
  const re = /[\u0904-\u0939\u0958-\u095F]\u093C?(?:\u094D[\u0915-\u0939\u0958-\u095F]\u093C?)*[\u093E-\u094C\u0900-\u0903\u0951\u0952]*|\S/gu;
  const result = [];
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) {
      result.push(text.slice(last, match.index));
    }
    result.push(match[0]);
    last = re.lastIndex;
  }
  if (last < text.length) result.push(text.slice(last));
  return result;
}

function isHighlightableAkshara(seg) {
  if (!seg || /^\s+$/.test(seg)) return false;
  return !/^[—–\-|,;।॥.!?"'()[\]{}]+$/.test(seg);
}

/**
 * Maps each token in a line to an active [start, end) range of highlightable
 * lyric aksharas. Hold tokens inherit the previous swar's range smoothly.
 */
function computeLyricHighlightRange(tokens, activeTokenIdx, aksharaCount) {
  if (aksharaCount <= 0 || activeTokenIdx < 0 || !tokens.length) return null;

  let swarCount = 0;
  for (const tok of tokens) {
    if (tok.kind === 'swar') swarCount += 1;
  }
  if (swarCount === 0) return null;

  // Walk up to activeTokenIdx to find the current or held swar ordinal.
  let swarOrdinal = -1;
  for (let i = 0; i <= activeTokenIdx && i < tokens.length; i++) {
    if (tokens[i].kind === 'swar') swarOrdinal += 1;
  }
  if (swarOrdinal < 0) return null;

  const start = Math.min(aksharaCount - 1, Math.floor((swarOrdinal * aksharaCount) / swarCount));
  let end = start + 1;
  if (aksharaCount > swarCount) {
    end = Math.min(aksharaCount, Math.floor(((swarOrdinal + 1) * aksharaCount) / swarCount));
    if (end <= start) end = start + 1;
  }
  return { start, end };
}

function renderLyricLine(text, lineTokens, activeTokenIdx) {
  lyricText.textContent = '';
  if (!text) {
    lyricText.textContent = `पंक्ति ${lineIndex + 1}`;
    return;
  }

  if (!isDemoPlaying || activeTokenIdx < 0) {
    lyricText.textContent = text;
    return;
  }

  const segments = splitLyricGraphemes(text);
  let aksharaCount = 0;
  for (const seg of segments) {
    if (isHighlightableAkshara(seg)) aksharaCount += 1;
  }

  const range = computeLyricHighlightRange(lineTokens, activeTokenIdx, aksharaCount);
  if (!range) {
    lyricText.textContent = text;
    return;
  }

  let aksharaIdx = 0;
  const frag = document.createDocumentFragment();
  for (const seg of segments) {
    if (!isHighlightableAkshara(seg)) {
      frag.appendChild(document.createTextNode(seg));
      continue;
    }
    const span = document.createElement('span');
    span.className = 'lyric-char';
    span.textContent = seg;
    if (aksharaIdx < range.start) {
      span.classList.add('is-done');
    } else if (aksharaIdx >= range.start && aksharaIdx < range.end) {
      span.classList.add('is-active');
    }
    frag.appendChild(span);
    aksharaIdx += 1;
  }
  lyricText.appendChild(frag);
}

/** Keeps the current swar visible when a long line overflows the strip. */
function scrollStripToTarget() {
  const pill = swarStrip.querySelector('.is-target');
  if (!pill) return;
  const strip = swarStrip.getBoundingClientRect();
  const box = pill.getBoundingClientRect();
  swarStrip.scrollLeft += box.left + box.width / 2 - (strip.left + strip.width / 2);
  swarStrip.scrollTop += box.top + box.height / 2 - (strip.top + strip.height / 2);
}

function renderGuide() {
  const line = getCurrentLine();
  const totalLines = activeShabad.lines.length;
  shabadSubtitle.textContent = activeShabad.subtitle || '';

  if (!line) {
    lineMeta.textContent = '';
    lyricText.textContent = '';
    swarStrip.innerHTML = '';
    updateTargetHighlight();
    return;
  }

  const sectionLabel = line.section ? `${line.section} · ` : '';
  lineMeta.textContent = `${sectionLabel}${lineIndex + 1}/${totalLines}`;
  const activeIdx = isDemoPlaying ? demoTokenIndex : tokenIndex;
  renderLyricLine(line.lyric, line.tokens, activeIdx);
  swarStrip.innerHTML = '';

  if (isComplete) {
    const badge = document.createElement('div');
    badge.className = 'complete-badge';
    badge.textContent = 'अभ्यास पूरा हुआ · ';
    const replay = document.createElement('button');
    replay.type = 'button';
    replay.className = 'complete-replay';
    replay.textContent = 'फिर से';
    replay.addEventListener('click', restartShabad);
    badge.appendChild(replay);
    swarStrip.appendChild(badge);
    updateTargetHighlight();
    return;
  }

  line.tokens.forEach((tok, idx) => {
    const pill = document.createElement('span');
    pill.className = 'swar-pill';
    if (tok.kind === 'hold') {
      pill.classList.add('is-hold');
      pill.textContent = '–';
      if (isDemoPlaying && idx === activeIdx) pill.classList.add('is-target');
      pill.setAttribute('aria-hidden', 'true');
    } else {
      pill.textContent = tok.label;
      if (idx < activeIdx) pill.classList.add('is-done');
      if (idx === activeIdx) pill.classList.add('is-target');
    }
    swarStrip.appendChild(pill);
  });
  scrollStripToTarget();

  updateTargetHighlight();
}

function triggerWrongFeedback(pad) {
  const prevTimer = wrongTimers.get(pad);
  if (prevTimer) clearTimeout(prevTimer);
  pad.classList.remove('is-wrong');
  void pad.offsetWidth;
  pad.classList.add('is-wrong');
  const timerId = window.setTimeout(() => {
    wrongTimers.delete(pad);
    pad.classList.remove('is-wrong');
  }, 280);
  wrongTimers.set(pad, timerId);
}

function advanceWaitForMe() {
  const line = getCurrentLine();
  if (!line) return;

  const nextIdx = findNextSwarIndex(line.tokens, tokenIndex + 1);
  if (nextIdx !== -1) {
    tokenIndex = nextIdx;
    renderGuide();
    return;
  }

  // Completed the current line; pause calmly before moving to the next line.
  tokenIndex = line.tokens.length;
  renderGuide();
  clearAdvanceTimer();
  advanceTimer = window.setTimeout(() => {
    advanceTimer = null;
    if (lineIndex + 1 < activeShabad.lines.length) {
      lineIndex += 1;
      tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[lineIndex].tokens, 0));
      renderGuide();
    } else {
      isComplete = true;
      renderGuide();
    }
  }, 420);
}

function handlePadPress(swar, pad, pointerId) {
  if (isDemoPlaying) {
    stopDemo();
  }
  audio.unlock();
  audio.preload(deckSwars);
  refreshPadHitAreas();

  const target = getTargetSwar();
  const isWaitingForAdvance = advanceTimer !== null;
  let voice = null;

  if (isComplete || isWaitingForAdvance || !target) {
    voice = audio.playNote(swar, { gain: 0.9 });
  } else if (swar.id === target.id) {
    voice = audio.playNote(swar, { gain: 1.0 });
    advanceWaitForMe();
  } else {
    // Gentle soft feedback so the beginner hears the pitch difference without harsh buzzers.
    voice = audio.playNote(swar, { gain: 0.42 });
    triggerWrongFeedback(pad);
  }

  pad.classList.add('is-pressed');
  activePointers.set(pointerId, { pad, swar, voice });
}

function handlePadMove(e) {
  const entry = activePointers.get(e.pointerId);
  if (!entry) return;
  e.preventDefault();

  const hit = findPadAtPoint(e.clientX, e.clientY);
  if (!hit || hit.swar.id === entry.swar.id) return;

  if (!isPadStillHeld(entry.pad, e.pointerId)) {
    entry.pad.classList.remove('is-pressed');
  }
  hit.pad.classList.add('is-pressed');

  // Glide smoothly up to 3 semitones from anchor; re-pluck gently beyond that range.
  const glided = audio.glideVoice(entry.voice, hit.swar);
  if (!glided) {
    if (entry.voice) entry.voice.stop(audio.isSustained() ? 0.06 : 0.035);
    entry.voice = audio.playNote(hit.swar, { gain: audio.isSustained() ? 1.0 : 0.85 });
  }

  entry.pad = hit.pad;
  entry.swar = hit.swar;

  const target = getTargetSwar();
  if (!isComplete && advanceTimer === null && target && hit.swar.id === target.id) {
    advanceWaitForMe();
  }
}

function restartLine() {
  stopDemo();
  clearAdvanceTimer();
  isComplete = false;
  const line = getCurrentLine();
  tokenIndex = line ? Math.max(0, findNextSwarIndex(line.tokens, 0)) : 0;
  renderGuide();
}

function restartShabad() {
  stopDemo();
  clearAdvanceTimer();
  isComplete = false;
  lineIndex = 0;
  const firstLine = getCurrentLine();
  tokenIndex = firstLine ? Math.max(0, findNextSwarIndex(firstLine.tokens, 0)) : 0;
  renderGuide();
}

function selectShabad(id) {
  const found = shabads.find((s) => s.id === id);
  if (!found) return;
  stopDemo();
  clearAdvanceTimer();
  activeShabad = found;
  isComplete = false;
  lineIndex = 0;
  tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[0].tokens, 0));
  renderDeck();
  renderGuide();
  if (audio.ctx) {
    audio.preload(deckSwars);
  }
}

function releasePointer(e) {
  const entry = activePointers.get(e.pointerId);
  if (!entry) return;
  activePointers.delete(e.pointerId);
  if (entry.voice && entry.voice.sustained) entry.voice.release();
  if (!isPadStillHeld(entry.pad)) {
    entry.pad.classList.remove('is-pressed');
  }
}

function openPasteModal() {
  stopDemo();
  pasteTitleInput.value = activeShabad.title;
  pasteTextarea.value = serializeShabadToText(activeShabad);
  pasteError.hidden = true;
  pasteError.textContent = '';
  pasteModal.hidden = false;
  // On touch screens, wait for a tap so the keyboard does not cover the instructions.
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  window.setTimeout(() => (isTouch ? closePasteBtn : pasteTextarea).focus(), 40);
}

function closePasteModal() {
  pasteModal.hidden = true;
  pasteBtn.focus();
}

function handleLoadPaste() {
  const result = parseShabadText(pasteTextarea.value, pasteTitleInput.value);
  if (!result.ok) {
    pasteError.textContent = result.error;
    pasteError.hidden = false;
    return;
  }

  // Session-only custom shabad list. Avoid confusing duplicate names when editing a preloaded piece.
  const newShabad = result.shabad;
  if (activeShabad.isCustom && newShabad.title === activeShabad.title) {
    const idx = shabads.findIndex((s) => s.id === activeShabad.id);
    if (idx !== -1) shabads[idx] = newShabad;
    else shabads.push(newShabad);
  } else {
    if (!activeShabad.isCustom && newShabad.title === activeShabad.title) {
      newShabad.title = `${newShabad.title} (Edited)`;
    }
    shabads.push(newShabad);
  }

  closePasteModal();
  activeShabad = newShabad;
  populateShabadSelector();
  clearAdvanceTimer();
  isComplete = false;
  lineIndex = 0;
  tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[0].tokens, 0));
  renderDeck();
  renderGuide();
  if (audio.ctx) {
    audio.preload(deckSwars);
  }
}

function openSettings() {
  stopDemo();
  settingsBackdrop.hidden = false;
}

function closeSettings() {
  settingsBackdrop.hidden = true;
  settingsBtn.focus();
}

function updateDemoSpeedLabel() {
  if (demoSpeed < 0.85) demoSpeedLabel.textContent = 'Slow';
  else if (demoSpeed > 1.2) demoSpeedLabel.textContent = 'Brisk';
  else demoSpeedLabel.textContent = 'Calm';
}

function updatePitchMatchLabel() {
  const val = audio.customFineTuneSemitones;
  const sign = val > 0 ? '+' : '';
  pitchMatchLabel.textContent = `${sign}${val.toFixed(2)} st`;
}

async function handleResetAudio() {
  stopDemo();
  clearActivePointers();
  resetAudioBtn.disabled = true;
  audioStatusHint.textContent = 'Resetting audio…';
  try {
    await audio.resetAudio(deckSwars);
    audioStatusHint.textContent = 'Audio reset and ready.';
  } finally {
    resetAudioBtn.disabled = false;
    tanpuraBtn.classList.toggle('is-active', audio.tanpuraEnabled);
    tanpuraBtn.setAttribute('aria-pressed', String(audio.tanpuraEnabled));
  }
}

function updateInstrumentUi(message = '') {
  for (const btn of instrumentBtns) {
    const selected = !audio.customBuffer && btn.dataset.instrument === audio.instrument;
    btn.classList.toggle('is-active', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  instrumentStatus.textContent =
    message ||
    (audio.customBuffer
      ? 'Using your custom sound.'
      : audio.instrument === 'harmonium'
        ? 'Real harmonium recordings. Hold a pad to keep the note sounding.'
        : 'Plucked rabab-like sound.');
}

async function selectInstrument(id) {
  if (id === 'harmonium') updateInstrumentUi('Loading harmonium…');
  const result = await audio.setInstrument(id);
  if (result === 'superseded') return;
  if (result === 'failed') {
    updateInstrumentUi('Could not load the harmonium. Check your connection and try again.');
    return;
  }
  try {
    localStorage.setItem(INSTRUMENT_KEY, id);
  } catch {
    // Storage may be blocked; the choice then lasts for this session only.
  }
  updateInstrumentUi();
  if (audio.ctx) audio.preload(deckSwars);
}

async function handleInstrumentClick(id) {
  stopDemo();
  if (audio.customBuffer) handleRevertCustom();
  await selectInstrument(id);
}

function restoreInstrument() {
  try {
    if (localStorage.getItem(INSTRUMENT_KEY) === 'harmonium') selectInstrument('harmonium');
  } catch {
    // Storage may be blocked; keep the default sound.
  }
}

async function handleCustomWavSelected(e) {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  customWavError.hidden = true;
  customWavStatus.textContent = 'Loading audio file…';
  const result = await audio.loadCustomWav(file);
  if (!result.ok) {
    customWavError.textContent = result.error;
    customWavError.hidden = false;
    customWavStatus.textContent = audio.customBuffer
      ? `Custom: ${audio.customFileName}`
      : 'No custom sound loaded.';
    return;
  }
  customWavStatus.textContent = `Custom: ${result.name}`;
  revertRababBtn.hidden = false;
  audio.stopSustained();
  updateInstrumentUi();
}

function handleRevertCustom() {
  audio.clearCustomWav();
  customWavInput.value = '';
  customWavError.hidden = true;
  customWavStatus.textContent = 'No custom sound loaded.';
  revertRababBtn.hidden = true;
  updateInstrumentUi();
  if (audio.ctx) audio.preload(deckSwars);
}

shabadSelect.addEventListener('change', (e) => selectShabad(e.target.value));
demoBtn.addEventListener('click', toggleDemo);
tanpuraBtn.addEventListener('click', toggleTanpura);
surBtn.addEventListener('click', handleCycleSur);
pasteBtn.addEventListener('click', openPasteModal);
closePasteBtn.addEventListener('click', closePasteModal);
cancelPasteBtn.addEventListener('click', closePasteModal);
loadPasteBtn.addEventListener('click', handleLoadPaste);
pasteModal.addEventListener('click', (e) => {
  if (e.target === pasteModal) closePasteModal();
});
settingsBtn.addEventListener('click', openSettings);
closeSettingsBtn.addEventListener('click', closeSettings);
settingsBackdrop.addEventListener('click', (e) => {
  if (e.target === settingsBackdrop) closeSettings();
});
demoSpeedSlider.addEventListener('input', (e) => {
  demoSpeed = Number(e.target.value) || 1.0;
  updateDemoSpeedLabel();
});
resetAudioBtn.addEventListener('click', handleResetAudio);
customWavInput.addEventListener('change', handleCustomWavSelected);
pitchMatchSlider.addEventListener('input', (e) => {
  audio.setCustomFineTune(e.target.value);
  updatePitchMatchLabel();
});
revertRababBtn.addEventListener('click', handleRevertCustom);
for (const btn of instrumentBtns) {
  btn.addEventListener('click', () => handleInstrumentClick(btn.dataset.instrument));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    audio.resumeIfNeeded();
  } else {
    // A held note would otherwise keep sounding after leaving the app.
    if (audio.isSustained()) stopDemo();
    audio.stopSustained();
  }
});
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!pasteModal.hidden) closePasteModal();
  if (!settingsBackdrop.hidden) closeSettings();
});
restartLineBtn.addEventListener('click', restartLine);
restartShabadBtn.addEventListener('click', restartShabad);
padDeck.addEventListener('pointermove', handlePadMove);
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);
window.addEventListener('resize', refreshPadHitAreas);
if (typeof ResizeObserver === 'function') {
  // Pads also move when the guide above them changes height.
  new ResizeObserver(refreshPadHitAreas).observe(padDeck);
}
window.addEventListener('orientationchange', () => window.setTimeout(refreshPadHitAreas, 120));

populateShabadSelector();
updateSurButton();
updateDemoButton();
updateDemoSpeedLabel();
updatePitchMatchLabel();
updateInstrumentUi();
tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[0].tokens, 0));
renderDeck();
renderGuide();

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const { protocol, hostname } = window.location;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  if (protocol !== 'https:' && !isLocal) return;

  const doRegister = () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Service worker registration may be blocked in private/restricted browsing.
    });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

restoreInstrument();
registerServiceWorker();
