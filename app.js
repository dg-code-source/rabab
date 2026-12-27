import { RababAudioEngine } from './audio-engine.js';
import { PRELOADED_SHABADS, DEFAULT_SHABAD_ID, buildDeckSwars } from './shabads.js';

const audio = new RababAudioEngine();
const shabadSelect = document.getElementById('shabadSelect');
const lineMeta = document.getElementById('lineMeta');
const lyricText = document.getElementById('lyricText');
const swarStrip = document.getElementById('swarStrip');
const shabadSubtitle = document.getElementById('shabadSubtitle');
const restartLineBtn = document.getElementById('restartLineBtn');
const restartShabadBtn = document.getElementById('restartShabadBtn');
const padDeck = document.getElementById('padDeck');

const activePointers = new Map();
const padBySwarId = new Map();

let shabads = [...PRELOADED_SHABADS];
let activeShabad = shabads.find((s) => s.id === DEFAULT_SHABAD_ID) || shabads[0];
let deckSwars = [];
let lineIndex = 0;
let tokenIndex = 0;
let isComplete = false;
let advanceTimer = null;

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
  const tok = line.tokens[tokenIndex];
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

function renderDeck() {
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
}

function updateTargetHighlight() {
  const target = getTargetSwar();
  for (const [swarId, pad] of padBySwarId.entries()) {
    pad.classList.toggle('is-target', Boolean(target && target.id === swarId));
  }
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
  lyricText.textContent = line.lyric || `पंक्ति ${lineIndex + 1}`;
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
      pill.setAttribute('aria-hidden', 'true');
    } else {
      pill.textContent = tok.label;
      if (idx < tokenIndex) pill.classList.add('is-done');
      if (idx === tokenIndex) pill.classList.add('is-target');
    }
    swarStrip.appendChild(pill);
  });

  updateTargetHighlight();
}

function triggerWrongFeedback(pad) {
  pad.classList.remove('is-wrong');
  void pad.offsetWidth;
  pad.classList.add('is-wrong');
  window.setTimeout(() => pad.classList.remove('is-wrong'), 280);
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
  audio.unlock();
  audio.preload(deckSwars);

  const target = getTargetSwar();
  const isWaitingForAdvance = advanceTimer !== null;

  if (isComplete || isWaitingForAdvance || !target) {
    audio.playNote(swar, { gain: 0.9 });
  } else if (swar.id === target.id) {
    audio.playNote(swar, { gain: 1.0 });
    advanceWaitForMe();
  } else {
    // Gentle soft feedback so the beginner hears the pitch difference without harsh buzzers.
    audio.playNote(swar, { gain: 0.42 });
    triggerWrongFeedback(pad);
  }

  pad.classList.add('is-pressed');
  activePointers.set(pointerId, pad);
}

function restartLine() {
  clearAdvanceTimer();
  isComplete = false;
  const line = getCurrentLine();
  tokenIndex = line ? Math.max(0, findNextSwarIndex(line.tokens, 0)) : 0;
  renderGuide();
}

function restartShabad() {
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
  const pad = activePointers.get(e.pointerId);
  if (pad) {
    pad.classList.remove('is-pressed');
    activePointers.delete(e.pointerId);
  }
}

shabadSelect.addEventListener('change', (e) => selectShabad(e.target.value));
restartLineBtn.addEventListener('click', restartLine);
restartShabadBtn.addEventListener('click', restartShabad);
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

populateShabadSelector();
tokenIndex = Math.max(0, findNextSwarIndex(activeShabad.lines[0].tokens, 0));
renderDeck();
renderGuide();
