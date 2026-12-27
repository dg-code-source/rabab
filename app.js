import { RababAudioEngine } from './audio-engine.js';
import { PRELOADED_SHABADS, DEFAULT_SHABAD_ID, buildDeckSwars } from './shabads.js';

const audio = new RababAudioEngine();
const shabadSelect = document.getElementById('shabadSelect');
const shabadSubtitle = document.getElementById('shabadSubtitle');
const padDeck = document.getElementById('padDeck');
const activePointers = new Map();

let shabads = [...PRELOADED_SHABADS];
let activeShabad = shabads.find((s) => s.id === DEFAULT_SHABAD_ID) || shabads[0];
let deckSwars = [];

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
      audio.unlock();
      audio.preload(deckSwars);
      audio.playNote(swar);
      pad.classList.add('is-pressed');
      activePointers.set(e.pointerId, pad);
    });

    padDeck.appendChild(pad);
  }
}

function selectShabad(id) {
  const found = shabads.find((s) => s.id === id);
  if (!found) return;
  activeShabad = found;
  shabadSubtitle.textContent = activeShabad.subtitle || '';
  renderDeck();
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
window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

populateShabadSelector();
shabadSubtitle.textContent = activeShabad.subtitle || '';
renderDeck();
