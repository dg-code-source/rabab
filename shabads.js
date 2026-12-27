// Canonical swar definitions (Just Intonation ratios relative to Sa = 1/1).
export const SWAR_DEFS = [
  { key: 'S',  base: 'सा', semitone: 0,  ratio: 1,       accidental: 'shuddha' },
  { key: 'r',  base: 'रे', semitone: 1,  ratio: 16 / 15, accidental: 'komal'   },
  { key: 'R',  base: 'रे', semitone: 2,  ratio: 9 / 8,   accidental: 'shuddha' },
  { key: 'g',  base: 'ग',  semitone: 3,  ratio: 6 / 5,   accidental: 'komal'   },
  { key: 'G',  base: 'ग',  semitone: 4,  ratio: 5 / 4,   accidental: 'shuddha' },
  { key: 'M',  base: 'म',  semitone: 5,  ratio: 4 / 3,   accidental: 'shuddha' },
  { key: 'M#', base: 'म',  semitone: 6,  ratio: 45 / 32, accidental: 'tivra'   },
  { key: 'P',  base: 'प',  semitone: 7,  ratio: 3 / 2,   accidental: 'shuddha' },
  { key: 'd',  base: 'ध',  semitone: 8,  ratio: 8 / 5,   accidental: 'komal'   },
  { key: 'D',  base: 'ध',  semitone: 9,  ratio: 5 / 3,   accidental: 'shuddha' },
  { key: 'n',  base: 'नि', semitone: 10, ratio: 9 / 5,   accidental: 'komal'   },
  { key: 'N',  base: 'नि', semitone: 11, ratio: 15 / 8,  accidental: 'shuddha' }
];

const DEF_BY_KEY = new Map(SWAR_DEFS.map((d) => [d.key, d]));
const DEF_BY_BASE_AND_ACC = new Map(SWAR_DEFS.map((d) => [`${d.base}:${d.accidental}`, d]));
const SHUDDHA_DEFS = SWAR_DEFS.filter((d) => d.accidental === 'shuddha');

const DEVANAGARI_BASE_ALIASES = new Map([
  ['सा', 'सा'],
  ['स', 'सा'],
  ['रे', 'रे'],
  ['र', 'रे'],
  ['ग', 'ग'],
  ['म', 'म'],
  ['प', 'प'],
  ['ध', 'ध'],
  ['नि', 'नि'],
  ['नी', 'नि'],
  ['न', 'नि']
]);

// Case-sensitive English map: lowercase r/g/d/n denote komal swars.
// M (and Ma) = shuddha Ma; M# / Ma# / m# / M॑ = tivra Ma.
const ENGLISH_SWAR_KEYS = new Map([
  ['S', 'S'], ['s', 'S'], ['Sa', 'S'], ['SA', 'S'], ['sa', 'S'],
  ['R', 'R'], ['Re', 'R'], ['RE', 'R'],
  ['r', 'r'], ['re', 'r'],
  ['G', 'G'], ['Ga', 'G'], ['GA', 'G'],
  ['g', 'g'], ['ga', 'g'],
  ['M', 'M'], ['m', 'M'], ['Ma', 'M'], ['MA', 'M'], ['ma', 'M'],
  ['P', 'P'], ['p', 'P'], ['Pa', 'P'], ['PA', 'P'], ['pa', 'P'],
  ['D', 'D'], ['Dha', 'D'], ['DHA', 'D'],
  ['d', 'd'], ['dha', 'd'],
  ['N', 'N'], ['Ni', 'N'], ['NI', 'N'],
  ['n', 'n'], ['ni', 'n']
]);

const KOMAL_VARIANT = new Map([['R', 'r'], ['G', 'g'], ['D', 'd'], ['N', 'n']]);

export function formatSwarLabel(base, accidental, octave) {
  let out = base;
  if (accidental === 'komal') out += '\u0952'; // ॒
  if (accidental === 'tivra') out += '\u0951'; // ॑
  if (octave < 0) out += '\u093C';             // ़ (lower octave)
  if (octave > 0) out += '\u0902';             // ं (upper octave)
  return out;
}

export function createSwar(key, octave = 0) {
  const def = DEF_BY_KEY.get(key);
  if (!def) throw new Error(`Unknown swar key: ${key}`);
  const oct = Math.max(-1, Math.min(1, octave));
  const scale = oct < 0 ? 0.5 : oct > 0 ? 2 : 1;
  return {
    kind: 'swar',
    id: `${def.key}${oct}`,
    key: def.key,
    base: def.base,
    accidental: def.accidental,
    octave: oct,
    semitone: def.semitone + oct * 12,
    ratio: def.ratio * scale,
    label: formatSwarLabel(def.base, def.accidental, oct)
  };
}

export function createHold(raw = '-') {
  return { kind: 'hold', raw };
}

/**
 * Forgiving parser for a single Devanagari or English swar/hold token.
 * Returns { kind: 'swar', ... }, { kind: 'hold', raw: '-' }, or null.
 */
export function parseSwarToken(raw) {
  if (!raw) return null;
  // Use NFD so precomposed nukta letters like ऩि (U+0929) or ऱे (U+0931) split cleanly
  // into their base consonant + combining nukta (U+093C) before mark extraction.
  let token = raw.normalize('NFD').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!token || token === '|' || token === ',' || token === ';' || token === '।' || token === '॥') return null;
  if (token === '-' || token === '–' || token === '—') return createHold('-');

  // Normalize smart quotes / prime symbols to ASCII apostrophe for upper octave.
  token = token.replace(/[’′`]/g, "'");

  let hasLower = false;
  let hasUpper = false;
  let hasKomal = false;
  let hasTivra = false;

  if (/[\u093C.]/.test(token)) {
    hasLower = true;
    token = token.replace(/[\u093C.]/g, '');
  }
  if (/[\u0902\u0901']/.test(token)) {
    hasUpper = true;
    token = token.replace(/[\u0902\u0901']/g, '');
  }
  if (/[\u0952_]/.test(token)) {
    hasKomal = true;
    token = token.replace(/[\u0952_]/g, '');
  }
  if (/[\u0951#]/.test(token)) {
    hasTivra = true;
    token = token.replace(/[\u0951#]/g, '');
  }

  token = token.normalize('NFC');
  if (!token || (hasLower && hasUpper) || (hasKomal && hasTivra)) return null;
  const octave = hasLower ? -1 : hasUpper ? 1 : 0;

  // 1) Try Devanagari swar base.
  const devBase = DEVANAGARI_BASE_ALIASES.get(token);
  if (devBase) {
    const accidental = hasKomal ? 'komal' : hasTivra ? 'tivra' : 'shuddha';
    const def = DEF_BY_BASE_AND_ACC.get(`${devBase}:${accidental}`);
    return def ? createSwar(def.key, octave) : null;
  }

  // 2) Try English swar (full name or shorthand).
  let engKey = ENGLISH_SWAR_KEYS.get(token);
  if (!engKey) return null;

  if (hasTivra) {
    if (engKey !== 'M') return null;
    engKey = 'M#';
  } else if (hasKomal) {
    engKey = KOMAL_VARIANT.get(engKey) || (DEF_BY_KEY.get(engKey).accidental === 'komal' ? engKey : null);
    if (!engKey) return null;
  }

  return createSwar(engKey, octave);
}

/**
 * Splits a potential swar line into meaningful pieces (ignoring bar lines/commas)
 * and computes token recognition statistics.
 */
export function analyzeSwarLine(lineText) {
  const cleaned = lineText
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/([|,;।॥])/g, ' $1 ')
    .replace(/(-+)/g, ' $1 ');

  const rawParts = cleaned
    .split(/\s+/)
    .filter((part) => part && part !== '|' && part !== ',' && part !== ';' && part !== '।' && part !== '॥');
  if (rawParts.length === 0) {
    return { isSwarLine: false, tokens: [], swarCount: 0, ratio: 0 };
  }

  const tokens = [];
  let matched = 0;
  let swarCount = 0;

  for (const part of rawParts) {
    // Allow chained hyphens such as "--" as repeated calm holds.
    if (/^-+$/.test(part)) {
      for (let i = 0; i < Math.min(part.length, 4); i++) {
        tokens.push(createHold('-'));
      }
      matched += 1;
      continue;
    }

    const tok = parseSwarToken(part);
    if (tok) {
      tokens.push(tok);
      matched += 1;
      if (tok.kind === 'swar') swarCount += 1;
    }
  }

  const ratio = matched / rawParts.length;
  const isSwarLine = swarCount >= 1 && ratio >= 0.75;
  return { isSwarLine, tokens, swarCount, ratio };
}

function buildLine(lyric, section, swarText) {
  const analyzed = analyzeSwarLine(swarText);
  return { lyric, section, swarText, tokens: analyzed.tokens };
}

/**
 * Parses pasted plain-text shabad lines into a playable shabad object.
 * Accepts alternating lyric + swar lines as well as standalone swar lines.
 */
export function parseShabadText(rawText, titleInput = '') {
  const normalized = String(rawText || '').normalize('NFC').replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n').map((line) => line.trim()).filter(Boolean);

  const lines = [];
  let pendingLyric = '';

  for (const rawLine of rawLines) {
    const analyzed = analyzeSwarLine(rawLine);
    if (analyzed.isSwarLine) {
      lines.push({
        lyric: pendingLyric,
        section: '',
        swarText: rawLine,
        tokens: analyzed.tokens
      });
      pendingLyric = '';
    } else {
      pendingLyric = rawLine;
    }
  }

  if (lines.length === 0) {
    return {
      ok: false,
      error: 'कोई स्वर नहीं मिला — कृपया सा रे ग या S R G जैसी पंक्ति जोड़ें।'
    };
  }

  const title = titleInput.trim() || 'मेरा शब्द (Custom)';
  return {
    ok: true,
    shabad: {
      id: `custom-${Date.now()}`,
      title,
      subtitle: 'सत्र के लिए जोड़ा गया शब्द (Paste/Edit से कभी भी बदलें)',
      lines,
      isCustom: true
    }
  };
}

export function serializeShabadToText(shabad) {
  if (!shabad || !shabad.lines) return '';
  return shabad.lines
    .map((line) => (line.lyric ? `${line.lyric}\n${line.swarText}` : line.swarText))
    .join('\n');
}

export const PRELOADED_SHABADS = [
  {
    id: 'main-banjaaran',
    title: 'मैं बंजारन राम की',
    subtitle: 'शुरुआती अभ्यास धुन (भाई निर्मल सिंह जी ख़ालसा से प्रेरित) — Paste/Edit से कभी भी बदलें',
    lines: [
      buildLine('मैं बंजारन राम की', 'स्थायी', 'सा सा रे ग म - प - म ग रे सा'),
      buildLine('तेरा नाम बखर वा पार जी', 'स्थायी', 'सा नि़ ध़ नि़ सा - रे ग रे सा -'),
      buildLine('हरनी होवां बन बसां', 'अंतरा 1', 'प प ध नि सां - नि ध प -'),
      buildLine('कंद मूल चुण खाउं', 'अंतरा 1', 'प ध नि सां - रें सां नि ध प -'),
      buildLine('गुर परसादी मेरा सहु मिलै', 'अंतरा 1', 'म प ध प - म ग रे ग म -'),
      buildLine('वार वार हउ जाउं जीओ', 'अंतरा 1', 'ग म प म - ग रे सा -')
    ]
  },
  {
    id: 'alankar-1',
    title: 'अलंकार 1 — सरल सरगम',
    subtitle: 'उंगली अभ्यास 1 (Finger Warm-Up 1)',
    lines: [
      buildLine('आरोह — ऊपर जाएं', 'अभ्यास', 'सा रे ग म प ध नि सां'),
      buildLine('अवरोह — नीचे आएं', 'अभ्यास', 'सां नि ध प म ग रे सा')
    ]
  },
  {
    id: 'alankar-2',
    title: 'अलंकार 2 — तीन स्वर अभ्यास',
    subtitle: 'उंगली अभ्यास 2 (Finger Warm-Up 2)',
    lines: [
      buildLine('आरोह अभ्यास', 'अभ्यास', 'सा रे ग | रे ग म | ग म प | म प ध | प ध नि | ध नि सां'),
      buildLine('अवरोह अभ्यास', 'अभ्यास', 'सां नि ध | नि ध प | ध प म | प म ग | म ग रे | ग रे सा')
    ]
  }
];

export const DEFAULT_SHABAD_ID = 'main-banjaaran';

/**
 * Builds a beginner-safe, sorted pad deck tailored to the swars used in a shabad.
 * Includes shuddha swars across at least सा..सां, expands gracefully (e.g. प़..रें
 * for Main Banjaaran Raam Ki), and auto-inserts any komal/tivra swars present.
 */
export function buildDeckSwars(shabad) {
  const usedMap = new Map();
  let minSemi = 0;
  let maxSemi = 12;

  for (const line of shabad.lines) {
    for (const tok of line.tokens) {
      if (tok.kind !== 'swar') continue;
      usedMap.set(tok.id, tok);
      if (tok.semitone < minSemi) minSemi = tok.semitone;
      if (tok.semitone > maxSemi) maxSemi = tok.semitone;
    }
  }

  // Give a comfortable lower root anchor (प़) when the shabad dips into mandra saptak.
  if (minSemi < 0 && minSemi >= -3) {
    minSemi = -5;
  }

  const deckMap = new Map();
  for (let oct = -1; oct <= 1; oct++) {
    for (const def of SHUDDHA_DEFS) {
      const semi = def.semitone + oct * 12;
      if (semi >= minSemi && semi <= maxSemi) {
        const swar = createSwar(def.key, oct);
        deckMap.set(swar.id, swar);
      }
    }
  }

  // Ensure every swar actually used (including komal/tivra) is present in the deck.
  for (const [id, swar] of usedMap.entries()) {
    deckMap.set(id, swar);
  }

  return Array.from(deckMap.values()).sort((a, b) => a.semitone - b.semitone);
}
