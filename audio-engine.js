import { HARMONIUM_SAMPLES } from './harmonium-samples.js';

export const SUR_ORDER = ['low', 'medium', 'high'];

export const SUR_PRESETS = {
  low: { id: 'low', label: 'Low', note: 'A#3', freq: 233.08 },
  medium: { id: 'medium', label: 'Medium', note: 'C#4', freq: 277.18 },
  high: { id: 'high', label: 'High', note: 'E4', freq: 329.63 }
};

export const DEFAULT_SUR = 'medium';

// Ratios relative to Sa for subtle sympathetic taraf resonance (scale-neutral Sa/Pa/upper harmonics).
const TARAF_RATIOS = [
  { mult: 1.0,  q: 26, gain: 0.30 }, // Sa (madhya)
  { mult: 1.5,  q: 28, gain: 0.24 }, // Pa (madhya)
  { mult: 2.0,  q: 30, gain: 0.22 }, // Sa (taar)
  { mult: 2.25, q: 32, gain: 0.14 }, // Re (taar)
  { mult: 2.5,  q: 32, gain: 0.15 }, // Ga (taar)
  { mult: 3.0,  q: 34, gain: 0.16 }  // Pa (taar)
];

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Computes exact fractional delay length in samples for the Karplus-Strong loop
 * including phase delay compensation for both the 2-point averaging filter and
 * the extra one-pole gut-string damping filter.
 */
export function computeDelaySamples(freq, sampleRate, damping) {
  const w0 = (2 * Math.PI * freq) / sampleRate;
  const avgDelay = 0.5;
  const dampDelay = Math.atan2(damping * Math.sin(w0), 1 - damping * Math.cos(w0)) / w0;
  return Math.max(4, sampleRate / freq - avgDelay - dampDelay);
}

/**
 * Synthesizes a single gut/nylon rabab string excitation & Karplus-Strong decay.
 */
function renderGutString(freq, sampleRate, length, seed, options = {}) {
  const {
    dampingScale = 1.0,
    decayScale = 1.0,
    pluckRatio = 0.24,
    brightnessShift = 1.0
  } = options;

  const pitchNorm = Math.max(0, Math.min(1, (freq - 180) / 520));
  const damping = Math.min(0.32, Math.max(0.05, (0.08 + 0.12 * (1 - pitchNorm)) * dampingScale));
  const decaySec = (1.78 - 0.20 * pitchNorm) * decayScale;
  const loopGain = Math.min(0.9965, Math.pow(0.0022, 1 / (freq * decaySec)));

  const delaySamples = computeDelaySamples(freq, sampleRate, damping);
  const periodLen = Math.max(4, Math.ceil(delaySamples));
  const stringBuf = new Float32Array(length);
  const rand = createSeededRandom((seed + Math.round(freq * 100)) >>> 0);

  // Warm filtered noise burst for a soft wooden jawa/plectrum on thick gut string.
  const exc = new Float32Array(periodLen);
  const excCutoff = (1280 + 680 * pitchNorm) * brightnessShift;
  const excAlpha = Math.min(0.46, Math.max(0.07, (2 * Math.PI * excCutoff) / sampleRate));
  let lp1 = 0;
  let lp2 = 0;
  for (let i = 0; i < periodLen; i++) {
    const white = rand() * 2 - 1;
    lp1 += excAlpha * (white - lp1);
    lp2 += excAlpha * (lp1 - lp2);
    // Raised rounded window + gentle half-cycle cosine thump for woody attack weight.
    const env = Math.sin((Math.PI * (i + 0.5)) / periodLen);
    const thump = 0.18 * Math.sin((2 * Math.PI * i) / periodLen) * env;
    exc[i] = lp2 * (0.42 + 0.58 * env) + thump * 0.28;
  }

  // Pluck-position comb filter creates natural hollow harmonic nulls along the neck.
  const pluckOffset = Math.max(1, Math.round(periodLen * pluckRatio));
  for (let i = 0; i < periodLen; i++) {
    stringBuf[i] = exc[i] - 0.34 * exc[(i - pluckOffset + periodLen) % periodLen];
  }

  let prevAvgInput = stringBuf[0];
  let prevDamp = stringBuf[0];
  for (let i = periodLen; i < length; i++) {
    const readPos = i - delaySamples;
    const idx0 = Math.floor(readPos);
    const frac = readPos - idx0;
    const delayed = stringBuf[idx0] * (1 - frac) + stringBuf[idx0 + 1] * frac;

    const avg = 0.5 * (delayed + prevAvgInput);
    prevAvgInput = delayed;

    const damped = (1 - damping) * avg + damping * prevDamp;
    prevDamp = damped;

    stringBuf[i] = damped * loopGain;
  }

  return stringBuf;
}

/**
 * Synthesizes a short goatskin-over-carved-mulberry-wood resonator impulse response
 * for Web Audio ConvolverNode (normalize = false). Energy-normalized for consistent level.
 */
export function synthesizeRababBodyIR(sampleRate) {
  const durationSec = 0.11;
  const length = Math.ceil(durationSec * sampleRate);
  const ir = new Float32Array(length);

  // Coupled membrane + hollow wooden body modes inspired by Punjabi/Afghan rabab acoustics.
  const modes = [
    { freq: 196, decay: 0.036, amp: 0.50 }, // Goatskin / air cavity fundamental thump
    { freq: 312, decay: 0.044, amp: 0.42 }, // Primary carved wood chest warmth
    { freq: 540, decay: 0.030, amp: 0.26 }, // Upper coupled chamber resonance
    { freq: 830, decay: 0.022, amp: 0.18 }, // Skin bridge articulation
    { freq: 1380, decay: 0.012, amp: 0.11 } // Dry parchment snap (short, non-metallic)
  ];

  // Intimate mulberry-wood early chamber reflections (milliseconds).
  const reflections = [
    { ms: 0.0,  amp: 0.55 },
    { ms: 3.4,  amp: 0.20 },
    { ms: 7.8,  amp: -0.14 },
    { ms: 13.5, amp: 0.10 },
    { ms: 21.0, amp: -0.07 },
    { ms: 31.5, amp: 0.04 }
  ];

  for (const r of reflections) {
    const idx = Math.round((r.ms / 1000) * sampleRate);
    if (idx >= 0 && idx < length) ir[idx] += r.amp;
  }

  const rand = createSeededRandom(9091);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    let body = 0;
    for (const m of modes) {
      body += m.amp * Math.exp(-t / m.decay) * Math.sin(2 * Math.PI * m.freq * t);
    }
    // Tiny fast-fading skin texture grain at initial impact.
    const skinNoise = (rand() * 2 - 1) * 0.08 * Math.exp(-t / 0.008);
    ir[i] += body * 0.22 + skinNoise;
  }

  // Smooth one-pole low-pass (~2.6 kHz) to keep the body warm and never harsh/metallic.
  const lpAlpha = Math.min(0.42, (2 * Math.PI * 2600) / sampleRate);
  let lp = 0;
  for (let i = 0; i < length; i++) {
    lp += lpAlpha * (ir[i] - lp);
    ir[i] = lp;
  }

  // Short tail fade + energy normalization so volume is predictable across sample rates.
  const fadeLen = Math.min(length, Math.round(0.02 * sampleRate));
  let energy = 0;
  for (let i = 0; i < length; i++) {
    if (i >= length - fadeLen) {
      const rem = (length - 1 - i) / fadeLen;
      ir[i] *= 0.5 - 0.5 * Math.cos(Math.PI * rem);
    }
    energy += ir[i] * ir[i];
  }

  const rmsScale = energy > 1e-9 ? 0.85 / Math.sqrt(energy) : 1.0;
  for (let i = 0; i < length; i++) {
    ir[i] *= rmsScale;
  }

  return ir;
}

/**
 * Pre-renders a warm, dry, woody Punjabi rabab pluck into a Float32Array.
 * Models a paired gut-string course, subtle wooden jawa/skin transient, and
 * organic per-variant pluck nuance without live DelayNode tuning errors.
 */
export function synthesizeRababNote(freq, sampleRate, seed = 1337, variant = 0) {
  const clampedFreq = Math.max(80, Math.min(1800, freq));
  const durationSec = Math.max(1.30, Math.min(2.10, 1.96 - (clampedFreq - 200) * 0.0011));
  const length = Math.ceil(durationSec * sampleRate);
  const out = new Float32Array(length);

  const pitchNorm = Math.max(0, Math.min(1, (clampedFreq - 180) / 520));
  const isAlt = variant % 2 === 1;
  const variantSeed = (seed + variant * 7919) >>> 0;

  // Primary gut string + subtly detuned/staggered paired course string for organic depth.
  const primary = renderGutString(clampedFreq, sampleRate, length, variantSeed, {
    pluckRatio: isAlt ? 0.21 : 0.25,
    brightnessShift: isAlt ? 1.07 : 0.96,
    dampingScale: isAlt ? 0.95 : 1.02,
    decayScale: 1.0
  });

  const detuneRatio = Math.pow(2, (isAlt ? -1.4 : 1.35) / 1200);
  const companion = renderGutString(clampedFreq * detuneRatio, sampleRate, length, variantSeed + 313, {
    pluckRatio: isAlt ? 0.29 : 0.19,
    brightnessShift: 0.88,
    dampingScale: 1.08,
    decayScale: 0.94
  });

  // 3.2 ms plectrum sweep stagger between paired strings.
  const staggerSamples = Math.round((isAlt ? 0.0028 : 0.0036) * sampleRate);

  // Subtle goatskin/jawa attack thump + micro-scrape transient.
  const rand = createSeededRandom((variantSeed + 503) >>> 0);
  const bodyFreq = (isAlt ? 236 : 250) + 34 * pitchNorm;
  const bodyOmega = (2 * Math.PI * bodyFreq) / sampleRate;
  const bodyDecay = Math.exp(-1 / (0.024 * sampleRate));
  let bodyEnv = 0.075;
  let scrapeEnv = 0.048;
  const scrapeDecay = Math.exp(-1 / (0.0065 * sampleRate));
  let scrapeLp = 0;

  let dcX = 0;
  let dcY = 0;

  for (let i = 0; i < length; i++) {
    const s2 = i >= staggerSamples ? companion[i - staggerSamples] : 0;
    const stringSum = primary[i] * 0.74 + s2 * 0.34;

    const skinKnock = bodyEnv * Math.sin(bodyOmega * i);
    bodyEnv *= bodyDecay;

    const white = rand() * 2 - 1;
    scrapeLp += 0.26 * (white - scrapeLp);
    const jawaScrape = scrapeLp * scrapeEnv;
    scrapeEnv *= scrapeDecay;

    const mixed = stringSum + skinKnock + jawaScrape;
    // Gentle DC blocker keeps the waveform centered.
    const dcFree = mixed - dcX + 0.995 * dcY;
    dcX = mixed;
    dcY = dcFree;
    out[i] = dcFree;
  }

  // Smooth fade-in (2.5 ms) and tail fade-out (70 ms) + consistent peak normalization.
  const fadeInLen = Math.min(length, Math.max(8, Math.round(0.0025 * sampleRate)));
  const fadeOutLen = Math.min(length, Math.max(32, Math.round(0.07 * sampleRate)));
  let peak = 0;
  for (let i = 0; i < length; i++) {
    let gain = 1;
    if (i < fadeInLen) {
      gain = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInLen);
    } else if (i >= length - fadeOutLen) {
      const rem = (length - 1 - i) / fadeOutLen;
      gain = Math.max(0, 0.5 - 0.5 * Math.cos(Math.PI * rem));
    }
    const sample = out[i] * gain;
    out[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  if (peak > 1e-6) {
    const scale = 0.78 / peak;
    for (let i = 0; i < length; i++) {
      out[i] *= scale;
    }
  }

  return out;
}

export class RababAudioEngine {
  constructor() {
    this.ctx = null;
    this.instrument = 'rabab';
    this.harmoniumNotes = null;
    this._harmoniumPromise = null;
    this._instrumentRequest = 0;
    this.sustainedVoices = new Set();
    this.sur = DEFAULT_SUR;
    this.buffers = new Map();
    this.variantToggle = new Map();
    this.bodyInput = null;
    this.cleanInput = null;
    this.masterGain = null;
    this.tarafFilters = [];
    this.tanpura = null;
    this.tanpuraEnabled = false;
    this.customBuffer = null;
    this.customFileName = '';
    this.customFineTuneSemitones = 0;
    this._resetPromise = null;
  }

  getSurPreset() {
    return SUR_PRESETS[this.sur] || SUR_PRESETS[DEFAULT_SUR];
  }

  getFrequency(swar) {
    return this.getSurPreset().freq * swar.ratio;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._buildGraph();
    }
    return this.ctx;
  }

  _buildGraph() {
    const ctx = this.ctx;

    // Input node for synthesized rabab strings.
    const bodyInput = ctx.createGain();
    bodyInput.gain.value = 1.0;

    // Dry direct path preserves crisp woody pluck articulation.
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.44;

    // Convolved goatskin-over-carved-mulberry-wood body chamber.
    const bodyIrData = synthesizeRababBodyIR(ctx.sampleRate);
    const bodyIrBuffer = ctx.createBuffer(1, bodyIrData.length, ctx.sampleRate);
    bodyIrBuffer.copyToChannel(bodyIrData, 0);

    const convolver = ctx.createConvolver();
    convolver.normalize = false;
    convolver.buffer = bodyIrBuffer;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.62;

    // Subtle body warmth & smooth top-end roll-off (no metallic sitar buzz).
    const bodyWarmth = ctx.createBiquadFilter();
    bodyWarmth.type = 'peaking';
    bodyWarmth.frequency.value = 265;
    bodyWarmth.Q.value = 1.25;
    bodyWarmth.gain.value = 2.6;

    const topRollOff = ctx.createBiquadFilter();
    topRollOff.type = 'lowpass';
    topRollOff.frequency.value = 2550;
    topRollOff.Q.value = 0.7;

    // Quiet sympathetic taraf resonance bank tuned to active Sa/Pa harmonics.
    const tarafSend = ctx.createGain();
    tarafSend.gain.value = 0.14;

    const tarafTone = ctx.createBiquadFilter();
    tarafTone.type = 'lowpass';
    tarafTone.frequency.value = 3000;
    tarafTone.Q.value = 0.6;

    const tarafOut = ctx.createGain();
    tarafOut.gain.value = 0.22;

    const saFreq = this.getSurPreset().freq;
    this.tarafFilters = TARAF_RATIOS.map((spec) => {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(saFreq * spec.mult, ctx.currentTime);
      bp.Q.setValueAtTime(spec.q, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.gain, ctx.currentTime);

      tarafSend.connect(bp);
      bp.connect(g);
      g.connect(tarafTone);
      return { bp, mult: spec.mult };
    });

    tarafTone.connect(tarafOut);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.86;

    bodyInput.connect(dryGain);
    dryGain.connect(bodyWarmth);

    bodyInput.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(bodyWarmth);

    bodyInput.connect(tarafSend);
    tarafOut.connect(compressor);

    bodyWarmth.connect(topRollOff);
    topRollOff.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.bodyInput = bodyInput;
    this.cleanInput = compressor;
    this.masterGain = masterGain;
  }

  _retuneTaraf() {
    if (!this.ctx || this.tarafFilters.length === 0) return;
    const now = this.ctx.currentTime;
    const saFreq = this.getSurPreset().freq;
    for (const item of this.tarafFilters) {
      const target = Math.max(80, Math.min(4000, saFreq * item.mult));
      item.bp.frequency.cancelScheduledValues(now);
      item.bp.frequency.setValueAtTime(Math.max(80, item.bp.frequency.value), now);
      item.bp.frequency.exponentialRampToValueAtTime(target, now + 0.18);
    }
  }

  async unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try {
        await ctx.resume();
      } catch {
        // Ignore transient resume rejections until next gesture.
      }
    }
    return ctx.state === 'running';
  }

  async resumeIfNeeded() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      try {
        await this.ctx.resume();
      } catch {
        // Android may require the next touch gesture if blocked.
      }
    }
  }

  /** True when notes ring until released (harmonium) instead of decaying. */
  isSustained() {
    return this.instrument === 'harmonium' && !this.customBuffer;
  }

  /**
   * Fetches and decodes the harmonium loops once. Decoding uses an offline context,
   * so it works before the first tap and the buffers survive Reset Audio.
   */
  _loadHarmonium() {
    if (!this._harmoniumPromise) {
      this._harmoniumPromise = (async () => {
        const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const decoder = new OfflineCtx(1, 1, 48000);
        this.harmoniumNotes = await Promise.all(
          HARMONIUM_SAMPLES.map(async (spec) => {
            const response = await fetch(spec.file);
            if (!response.ok) throw new Error(`Missing ${spec.file}`);
            const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
            return { ...spec, buffer };
          })
        );
      })();
      this._harmoniumPromise.catch(() => {
        this._harmoniumPromise = null; // Allow a later retry.
      });
    }
    return this._harmoniumPromise;
  }

  /**
   * Switches the built-in sound. Resolves to 'ok', 'failed' (previous sound kept),
   * or 'superseded' when a newer choice was made while loading.
   */
  async setInstrument(id) {
    const request = ++this._instrumentRequest;
    if (id === 'harmonium') {
      try {
        await this._loadHarmonium();
      } catch {
        return request === this._instrumentRequest ? 'failed' : 'superseded';
      }
      if (request !== this._instrumentRequest) return 'superseded';
    }
    this.stopSustained();
    this.instrument = id === 'harmonium' ? 'harmonium' : 'rabab';
    return 'ok';
  }

  /** Releases every held harmonium note. */
  stopSustained(fadeSec = 0.08) {
    for (const voice of [...this.sustainedVoices]) voice.stop(fadeSec);
  }

  async loadCustomWav(file) {
    if (!file) return { ok: false, error: 'No file selected.' };
    await this.unlock();
    const ctx = this.ensureContext();
    if (!ctx) return { ok: false, error: 'Web Audio is unavailable on this browser.' };

    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      if (!decoded || decoded.duration <= 0) {
        return { ok: false, error: 'Could not read audio samples from that file.' };
      }
      this.customBuffer = decoded;
      this.customFileName = file.name || 'Custom sample';
      return { ok: true, name: this.customFileName, duration: decoded.duration };
    } catch {
      return { ok: false, error: 'Could not decode that audio file. Please try a standard .wav file.' };
    }
  }

  setCustomFineTune(semitones) {
    const val = Number(semitones);
    if (!Number.isFinite(val)) return this.customFineTuneSemitones;
    this.customFineTuneSemitones = Math.max(-12, Math.min(12, val));
    return this.customFineTuneSemitones;
  }

  clearCustomWav() {
    this.customBuffer = null;
    this.customFileName = '';
  }

  async resetAudio(swarsToPreload = []) {
    if (this._resetPromise) return this._resetPromise;

    this._resetPromise = (async () => {
      const wasTanpuraOn = this.tanpuraEnabled;
      const oldCtx = this.ctx;

      this.sustainedVoices.clear();
      this.tanpura = null;
      this.tarafFilters = [];
      this.bodyInput = null;
      this.cleanInput = null;
      this.masterGain = null;
      this.buffers.clear();
      this.ctx = null;

      if (oldCtx) {
        try {
          await oldCtx.close();
        } catch {
          // Ignore close errors on stalled contexts.
        }
      }

      const unlocked = await this.unlock();
      if (swarsToPreload.length > 0 && !this.customBuffer) {
        this.preload(swarsToPreload);
      }
      if (wasTanpuraOn && this.tanpuraEnabled) {
        await this.setTanpuraEnabled(true);
      }
      return unlocked;
    })();

    try {
      return await this._resetPromise;
    } finally {
      this._resetPromise = null;
    }
  }

  _getBuffer(swar, variant = 0) {
    const key = `${this.sur}:${swar.id}:${variant}`;
    let buffer = this.buffers.get(key);
    if (buffer) return buffer;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const freq = this.getFrequency(swar);
    const pcm = synthesizeRababNote(freq, ctx.sampleRate, 1337, variant);
    buffer = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
    buffer.copyToChannel(pcm, 0);
    this.buffers.set(key, buffer);
    return buffer;
  }

  preload(swars) {
    if (!this.ensureContext() || this.isSustained()) return;
    for (const swar of swars) {
      this._getBuffer(swar, 0);
    }
  }

  cycleSur() {
    const idx = SUR_ORDER.indexOf(this.sur);
    const next = SUR_ORDER[(idx + 1) % SUR_ORDER.length];
    return this.setSur(next);
  }

  setSur(surId) {
    if (!SUR_PRESETS[surId]) return this.getSurPreset();
    this.sur = surId;
    this._retuneTanpura();
    this._retuneTaraf();
    return this.getSurPreset();
  }

  _buildTanpura() {
    const ctx = this.ctx;
    if (!ctx || this.tanpura) return this.tanpura;

    const saFreq = this.getSurPreset().freq;
    const output = ctx.createGain();
    output.gain.setValueAtTime(0.0001, ctx.currentTime);

    const breatheGain = ctx.createGain();
    breatheGain.gain.setValueAtTime(0.16, ctx.currentTime);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(510, ctx.currentTime);
    droneFilter.Q.setValueAtTime(1.1, ctx.currentTime);

    // Gentle low-volume Sa (lower), Pa (mandra), Sa (madhya), and soft upper harmonics.
    const voiceSpecs = [
      { mult: 0.5,  type: 'sine',     gain: 0.42 },
      { mult: 0.5,  type: 'triangle', gain: 0.08 },
      { mult: 0.75, type: 'sine',     gain: 0.28 },
      { mult: 1.0,  type: 'sine',     gain: 0.24 },
      { mult: 1.0,  type: 'triangle', gain: 0.06 },
      { mult: 1.5,  type: 'sine',     gain: 0.06 },
      { mult: 2.0,  type: 'sine',     gain: 0.025 }
    ];

    const oscillators = [];
    for (const spec of voiceSpecs) {
      const osc = ctx.createOscillator();
      osc.type = spec.type;
      osc.frequency.setValueAtTime(saFreq * spec.mult, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(spec.gain, ctx.currentTime);
      osc.connect(g);
      g.connect(droneFilter);
      osc.start(ctx.currentTime);
      oscillators.push({ osc, mult: spec.mult });
    }

    // Slow filter movement and subtle breathing amplitude keep the drone organic.
    const filterLfo = ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.setValueAtTime(0.09, ctx.currentTime);
    const filterLfoDepth = ctx.createGain();
    filterLfoDepth.gain.setValueAtTime(130, ctx.currentTime);
    filterLfo.connect(filterLfoDepth);
    filterLfoDepth.connect(droneFilter.frequency);
    filterLfo.start(ctx.currentTime);

    const ampLfo = ctx.createOscillator();
    ampLfo.type = 'sine';
    ampLfo.frequency.setValueAtTime(0.06, ctx.currentTime);
    const ampLfoDepth = ctx.createGain();
    ampLfoDepth.gain.setValueAtTime(0.024, ctx.currentTime);
    ampLfo.connect(ampLfoDepth);
    ampLfoDepth.connect(breatheGain.gain);
    ampLfo.start(ctx.currentTime);

    droneFilter.connect(breatheGain);
    breatheGain.connect(output);
    output.connect(this.cleanInput);

    this.tanpura = { output, breatheGain, droneFilter, oscillators, filterLfo, ampLfo };
    return this.tanpura;
  }

  _retuneTanpura() {
    if (!this.tanpura || !this.ctx) return;
    const now = this.ctx.currentTime;
    const saFreq = this.getSurPreset().freq;
    for (const item of this.tanpura.oscillators) {
      const target = Math.max(20, saFreq * item.mult);
      item.osc.frequency.cancelScheduledValues(now);
      item.osc.frequency.setValueAtTime(Math.max(20, item.osc.frequency.value), now);
      item.osc.frequency.exponentialRampToValueAtTime(target, now + 0.2);
    }
  }

  async setTanpuraEnabled(enabled) {
    const targetEnabled = Boolean(enabled);
    this.tanpuraEnabled = targetEnabled;

    if (targetEnabled) {
      await this.unlock();
      // Abort if the user toggled tanpura off or reset audio while unlocking.
      if (!this.tanpuraEnabled || !this.ctx) return false;
      const drone = this._buildTanpura();
      const now = this.ctx.currentTime;
      drone.output.gain.cancelScheduledValues(now);
      drone.output.gain.setValueAtTime(Math.max(0.0001, drone.output.gain.value), now);
      drone.output.gain.linearRampToValueAtTime(1.0, now + 0.45);
      return true;
    }

    if (this.tanpura && this.ctx) {
      const now = this.ctx.currentTime;
      const g = this.tanpura.output.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0.0001, now + 0.35);
    }
    return false;
  }

  /**
   * Plays a looped harmonium reed that rings until stop(), or for holdSec if given.
   */
  _playHarmonium(ctx, swar, gain, holdSec) {
    const freq = this.getFrequency(swar);
    const distance = (note) => Math.abs(Math.log(note.freq / freq));
    const note = this.harmoniumNotes.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = note.buffer;
    source.playbackRate.setValueAtTime(freq / note.freq, now);
    source.loop = true;
    source.loopStart = note.loopStart;
    source.loopEnd = note.loopEnd;

    const noteGain = ctx.createGain();
    const level = Math.max(0.01, gain);
    noteGain.gain.setValueAtTime(level, now);
    source.connect(noteGain);
    noteGain.connect(this.cleanInput);

    const endAt = (time) => {
      noteGain.gain.setValueAtTime(level, time);
      noteGain.gain.linearRampToValueAtTime(0, time + 0.08);
      source.stop(time + 0.09);
    };

    const voice = {
      source,
      gainNode: noteGain,
      anchorSwar: swar,
      currentSwar: swar,
      baseRate: freq / note.freq,
      sustained: true,
      active: true,
      stop: (fadeSec = 0.08) => {
        if (!voice.active) return;
        voice.active = false;
        this.sustainedVoices.delete(voice);
        const t = ctx.currentTime;
        noteGain.gain.cancelScheduledValues(t);
        noteGain.gain.setValueAtTime(noteGain.gain.value, t);
        noteGain.gain.linearRampToValueAtTime(0, t + fadeSec);
        source.stop(t + fadeSec + 0.01);
      },
      // Finger lifted: end the note, but let a quick tap still sound as a full note.
      release: () => {
        if (voice.active) endAt(Math.max(ctx.currentTime, now + 0.3));
      }
    };
    source.onended = () => {
      voice.active = false;
      this.sustainedVoices.delete(voice);
      source.disconnect();
      noteGain.disconnect();
    };

    source.start(now);
    if (holdSec > 0) {
      endAt(now + holdSec);
    }
    this.sustainedVoices.add(voice);
    return voice;
  }

  playNote(swar, { gain = 1.0, holdSec = 0 } = {}) {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }

    if (this.isSustained()) return this._playHarmonium(ctx, swar, gain, holdSec);

    const useCustom = Boolean(this.customBuffer);
    let buffer;
    if (useCustom) {
      buffer = this.customBuffer;
    } else {
      // Alternate subtly between two organic pluck variants on repeated hits.
      const nextVar = (this.variantToggle.get(swar.id) || 0) % 2;
      this.variantToggle.set(swar.id, nextVar + 1);
      buffer = this._getBuffer(swar, nextVar);
    }
    if (!buffer) return null;

    const now = ctx.currentTime;
    const baseRate = useCustom
      ? Math.max(0.25, Math.min(4.0, swar.ratio * Math.pow(2, this.customFineTuneSemitones / 12)))
      : 1.0;
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    if (useCustom) {
      source.playbackRate.setValueAtTime(baseRate, now);
    } else {
      // Subtle gut-string tension settle: starts ~5 cents sharp on pluck, settles cleanly.
      const attackRate = baseRate * Math.pow(2, 5 / 1200);
      source.playbackRate.setValueAtTime(attackRate, now);
      source.playbackRate.exponentialRampToValueAtTime(baseRate, now + 0.048);
    }

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(Math.max(0.01, gain), now);

    source.connect(noteGain);
    noteGain.connect(useCustom ? this.cleanInput : this.bodyInput);

    const voice = {
      source,
      gainNode: noteGain,
      anchorSwar: swar,
      currentSwar: swar,
      baseRate,
      active: true,
      stop: (fadeSec = 0.04) => {
        if (!voice.active || !this.ctx) return;
        voice.active = false;
        const t = this.ctx.currentTime;
        noteGain.gain.cancelScheduledValues(t);
        noteGain.gain.setValueAtTime(Math.max(0.0001, noteGain.gain.value), t);
        noteGain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
        try {
          source.stop(t + fadeSec + 0.01);
        } catch {
          // Node may already have stopped.
        }
      }
    };

    source.onended = () => {
      voice.active = false;
      try {
        source.disconnect();
        noteGain.disconnect();
      } catch {
        // Safe to ignore if context was already torn down.
      }
    };

    source.start(now);
    return voice;
  }

  /**
   * Smoothly glides an active voice to a neighboring swar (up to 3 semitones
   * from its anchor pitch). Returns false when a fresh pluck is preferable.
   */
  glideVoice(voice, targetSwar, { glideSec = 0.055 } = {}) {
    // Harmonium reeds cannot bend, so sliding moves to a new note.
    if (!voice || !voice.active || voice.sustained || !this.ctx) return false;
    const semitoneDist = Math.abs(targetSwar.semitone - voice.anchorSwar.semitone);
    if (semitoneDist > 3) return false;

    const ratioScale = targetSwar.ratio / voice.anchorSwar.ratio;
    const targetRate = Math.max(0.25, Math.min(4.0, voice.baseRate * ratioScale));
    const param = voice.source.playbackRate;
    const now = this.ctx.currentTime;
    const currentRate = Math.max(0.25, param.value || voice.baseRate);

    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
    }
    param.setValueAtTime(currentRate, now);
    param.exponentialRampToValueAtTime(targetRate, now + glideSec);
    voice.currentSwar = targetSwar;
    return true;
  }
}
