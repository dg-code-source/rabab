import { RababAudioEngine } from './audio-engine.js';

// Temporary static 1-octave deck for Increment 1 core audio validation.
const INITIAL_SWARS = [
  { id: 'S0', label: 'सा', ratio: 1 },
  { id: 'R0', label: 'रे', ratio: 9 / 8 },
  { id: 'G0', label: 'ग', ratio: 5 / 4 },
  { id: 'M0', label: 'म', ratio: 4 / 3 },
  { id: 'P0', label: 'प', ratio: 3 / 2 },
  { id: 'D0', label: 'ध', ratio: 5 / 3 },
  { id: 'N0', label: 'नि', ratio: 15 / 8 },
  { id: 'S1', label: 'सां', ratio: 2 }
];

const audio = new RababAudioEngine();
const padDeck = document.getElementById('padDeck');
const activePointers = new Map();

function renderPads() {
  padDeck.innerHTML = '';
  for (const swar of INITIAL_SWARS) {
    const pad = document.createElement('button');
    pad.type = 'button';
    pad.className = 'swar-pad';
    pad.dataset.swarId = swar.id;
    pad.setAttribute('aria-label', swar.label);

    const label = document.createElement('span');
    label.className = 'pad-label';
    label.textContent = swar.label;
    pad.appendChild(label);

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio.unlock();
      audio.preload(INITIAL_SWARS);
      audio.playNote(swar);
      pad.classList.add('is-pressed');
      activePointers.set(e.pointerId, pad);
    });

    padDeck.appendChild(pad);
  }
}

function releasePointer(e) {
  const pad = activePointers.get(e.pointerId);
  if (pad) {
    pad.classList.remove('is-pressed');
    activePointers.delete(e.pointerId);
  }
}

window.addEventListener('pointerup', releasePointer);
window.addEventListener('pointercancel', releasePointer);

renderPads();
