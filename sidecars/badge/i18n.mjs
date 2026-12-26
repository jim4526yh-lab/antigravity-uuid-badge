/**
 * @fileoverview Zero-dependency i18n catalog and BCP-47 locale resolver
 * for Session UUID Badge. Covers all 30 official Antigravity UI locales
 * plus common regional/RTL languages, with clean fallback to English.
 */

/**
 * Official UI locales shipped by Antigravity (excluding pseudo-locale en-XA,
 * which resolves to 'en').
 */
export const ANTIGRAVITY_SUPPORTED_LOCALES = Object.freeze([
  'en',
  'fr',
  'de',
  'it',
  'zh-CN',
  'zh-TW',
  'vi',
  'ko',
  'ja',
  'pt-BR',
  'es',
  'ru',
  'id',
  'th',
  'tr',
  'hi',
  'es-419',
  'bn',
  'pl',
  'nl',
  'fil',
  'uk',
  'ms',
  'ro',
  'sv',
  'si',
  'cs',
  'fi',
  'uz',
  'kk',
]);

/**
 * Compact [clickToCopy, copied] translation tuples keyed by canonical BCP-47 tag.
 * @type {Readonly<Record<string, readonly [string, string]>>}
 */
export const RAW_MESSAGES = Object.freeze({
  // Antigravity official 30 locales
  en: ['Click to copy', 'Copied'],
  'zh-CN': ['点击复制', '已复制'],
  'zh-TW': ['點擊複製', '已複製'],
  ja: ['クリックしてコピー', 'コピーしました'],
  ko: ['클릭하여 복사', '복사됨'],
  fr: ['Cliquer pour copier', 'Copié'],
  de: ['Zum Kopieren klicken', 'Kopiert'],
  it: ['Fai clic per copiare', 'Copiato'],
  es: ['Haz clic para copiar', 'Copiado'],
  'es-419': ['Haz clic para copiar', 'Copiado'],
  'pt-BR': ['Clique para copiar', 'Copiado'],
  ru: ['Нажмите, чтобы скопировать', 'Скопировано'],
  vi: ['Nhấp để sao chép', 'Đã sao chép'],
  id: ['Klik untuk menyalin', 'Disalin'],
  th: ['คลิกเพื่อคัดลอก', 'คัดลอกแล้ว'],
  tr: ['Kopyalamak için tıklayın', 'Kopyalandı'],
  hi: ['कॉपी करने के लिए क्लिक करें', 'कॉपी किया गया'],
  bn: ['কপি করতে ক্লিক করুন', 'কপি করা হয়েছে'],
  pl: ['Kliknij, aby skopiować', 'Skopiowano'],
  nl: ['Klik om te kopiëren', 'Gekopieerd'],
  fil: ['I-click upang kopyahin', 'Nakopya na'],
  uk: ['Натисніть, щоб скопіювати', 'Скопійовано'],
  ms: ['Klik untuk salin', 'Disalin'],
  ro: ['Faceți clic pentru a copia', 'Copiat'],
  sv: ['Klicka för att kopiera', 'Kopierat'],
  si: ['පිටපත් කිරීමට ක්ලික් කරන්න', 'පිටපත් කරන ලදී'],
  cs: ['Kliknutím zkopírujete', 'Zkopírováno'],
  fi: ['Kopioi napsauttamalla', 'Kopioitu'],
  uz: ['Nusxa olish uchun bosing', 'Nusxa olindi'],
  kk: ['Көшіру үшін басыңыз', 'Көшірілді'],

  // Additional common regional & RTL locales for future-proofing
  'zh-HK': ['點擊複製', '已複製'],
  'pt-PT': ['Clique para copiar', 'Copiado'],
  ar: ['انقر للنسخ', 'تم النسخ'],
  he: ['לחץ להעתקה', 'הועתק'],
  fa: ['برای کپی کلیک کنید', 'کپی شد'],
  ur: ['کاپی کرنے کے لیے کلک کریں', 'کاپی ہو گیا'],
  da: ['Klik for at kopiere', 'Kopieret'],
  nb: ['Klikk for å kopiere', 'Kopiert'],
  el: ['Κάντε κλικ για αντιγραφή', 'Αντιγράφηκε'],
  hu: ['Kattintson a másoláshoz', 'Másolva'],
  sk: ['Kliknutím skopírujete', 'Skopírované'],
  bg: ['Кликнете за копиране', 'Копирано'],
  hr: ['Kliknite za kopiranje', 'Kopirano'],
  ca: ['Fes clic per copiar', 'Copiat'],
  sr: ['Кликните да копирате', 'Копирано'],
  sl: ['Kliknite za kopiranje', 'Kopirano'],
  lt: ['Spustelėkite, kad nukopijuotumėte', 'Nukopijuota'],
  lv: ['Noklikšķiniet, lai kopētu', 'Nokopēts'],
  et: ['Klõpsake kopeerimiseks', 'Kopeeritud'],
  ta: ['நகலெடுக்க கிளிக் செய்க', 'நகலெடுக்கப்பட்டது'],
});

/** Latin American region codes mapped to es-419 (matches Antigravity i18n rules). */
export const LATAM_ES_REGIONS = Object.freeze([
  'ar', 'bo', 'br', 'bz', 'cl', 'co', 'cr', 'cu', 'do', 'ec',
  'gt', 'hn', 'jp', 'mx', 'ni', 'pa', 'pe', 'pr', 'py', 'sv',
  'us', 'uy', 've',
]);

/** Legacy / script / macro-language aliases mapped to canonical keys in RAW_MESSAGES. */
export const LOCALE_ALIASES = Object.freeze({
  zh: 'zh-CN',
  'zh-hans': 'zh-CN',
  'zh-sg': 'zh-CN',
  'zh-hant': 'zh-TW',
  'zh-mo': 'zh-HK',
  pt: 'pt-BR',
  tl: 'fil',
  iw: 'he',
  in: 'id',
  no: 'nb',
  nn: 'nb',
  'en-xa': 'en',
});

export const RTL_LOCALE_RE =
  /^(?:ar|ckb|dv|he|iw|fa|nqo|ps|sd|ug|ur|yi|.*[-_](?:Adlm|Arab|Hebr|Nkoo|Rohg|Thaa))(?!.*[-_](?:Latn|Cyrl)(?:$|-|_))(?:$|-|_)/i;

const EXACT_LOOKUP = new Map(
  Object.keys(RAW_MESSAGES).map((k) => [k.toLowerCase(), k]),
);
const LATAM_SET = new Set(LATAM_ES_REGIONS);

/**
 * Resolves a single BCP-47 locale tag to a canonical key in RAW_MESSAGES, or null.
 * Handles underscores, casing, Chinese scripts (Hans/Hant), Latin American Spanish,
 * Portuguese variants, and legacy ISO-639 codes (tl/iw/in/no).
 * @param {unknown} rawTag
 * @returns {string | null}
 */
export function resolveLocaleTag(rawTag) {
  if (typeof rawTag !== 'string') return null;
  const norm = rawTag.trim().replace(/_/g, '-').toLowerCase();
  if (!norm || norm.length > 64) return null;

  const exact = EXACT_LOOKUP.get(norm);
  if (exact) return exact;
  if (Object.prototype.hasOwnProperty.call(LOCALE_ALIASES, norm)) {
    return LOCALE_ALIASES[norm];
  }

  const parts = norm.split('-').filter(Boolean);
  if (parts.length === 0 || parts.length > 8) return null;
  const lang = parts[0];
  const subtags = parts.slice(1);

  // Chinese script / region disambiguation (e.g. zh-Hans-JP, zh-Hant-TW, zh-Hant-HK).
  if (lang === 'zh') {
    if (subtags.includes('hk') || subtags.includes('mo')) return 'zh-HK';
    if (subtags.includes('hant') || subtags.includes('tw')) return 'zh-TW';
    return 'zh-CN';
  }

  // Spanish regional disambiguation (Latin America -> es-419, Spain/other -> es).
  if (lang === 'es') {
    if (subtags.includes('419') || subtags.some((p) => LATAM_SET.has(p))) {
      return 'es-419';
    }
    return 'es';
  }

  // Portuguese regional disambiguation.
  if (lang === 'pt') {
    if (subtags.includes('pt')) return 'pt-PT';
    return 'pt-BR';
  }

  // Try progressively shorter prefixes (e.g. sr-latn-rs -> sr-latn -> sr).
  for (let len = parts.length - 1; len >= 1; len--) {
    const prefix = parts.slice(0, len).join('-');
    const hit = EXACT_LOOKUP.get(prefix);
    if (hit) return hit;
    if (Object.prototype.hasOwnProperty.call(LOCALE_ALIASES, prefix)) {
      return LOCALE_ALIASES[prefix];
    }
  }

  return null;
}

/**
 * Resolves the active host locale with strict Antigravity-first priority:
 * 1. Explicit Antigravity UI locale (htmlLang or chromeUiLang): if present, resolves
 *    directly (falling back to 'en' if unmapped, never leaking into OS navigator locales).
 * 2. Otherwise falls back to navigatorLanguages / navigatorLanguage, then 'en'.
 * @param {{
 *   htmlLang?: string | null,
 *   chromeUiLang?: string | null,
 *   navigatorLanguages?: readonly string[] | null,
 *   navigatorLanguage?: string | null,
 * }} [sources]
 * @returns {string}
 */
export function resolveHostLocale(sources = {}) {
  const htmlLang = typeof sources.htmlLang === 'string' ? sources.htmlLang.trim() : '';
  const chromeUiLang = typeof sources.chromeUiLang === 'string' ? sources.chromeUiLang.trim() : '';
  const explicit = htmlLang || chromeUiLang;
  if (explicit) {
    return resolveLocaleTag(explicit) || 'en';
  }
  const navList = [];
  if (Array.isArray(sources.navigatorLanguages)) {
    for (const item of sources.navigatorLanguages) {
      if (typeof item === 'string' && item.trim()) navList.push(item);
    }
  }
  if (typeof sources.navigatorLanguage === 'string' && sources.navigatorLanguage.trim()) {
    navList.push(sources.navigatorLanguage);
  }
  for (const tag of navList) {
    const resolved = resolveLocaleTag(tag);
    if (resolved) return resolved;
  }
  return 'en';
}

/**
 * Returns the localized strings for a locale key or raw BCP-47 tag.
 * @param {string} [locale]
 * @returns {{ locale: string, clickToCopy: string, copied: string }}
 */
export function getMessages(locale) {
  const key = resolveLocaleTag(locale) || 'en';
  const pair = RAW_MESSAGES[key] || RAW_MESSAGES.en;
  return { locale: key, clickToCopy: pair[0], copied: pair[1] };
}

/**
 * Returns true if the given locale or dir should render right-to-left.
 * @param {string} [locale]
 * @param {string} [htmlDir]
 * @returns {boolean}
 */
export function isRtlDirection(locale, htmlDir) {
  if (htmlDir === 'rtl') return true;
  if (htmlDir === 'ltr') return false;
  return typeof locale === 'string' && RTL_LOCALE_RE.test(locale);
}

/**
 * Emits self-contained browser JS defining I18N helpers from this single source of truth.
 * @returns {string}
 */
export function buildBrowserI18nSource() {
  return [
    `const I18N_MESSAGES = ${JSON.stringify(RAW_MESSAGES)};`,
    `const I18N_ALIASES = ${JSON.stringify(LOCALE_ALIASES)};`,
    `const I18N_LATAM = new Set(${JSON.stringify(LATAM_ES_REGIONS)});`,
    `const I18N_RTL_RE = ${RTL_LOCALE_RE.toString()};`,
    `const I18N_EXACT = new Map(Object.keys(I18N_MESSAGES).map((k) => [k.toLowerCase(), k]));`,
    `function resolveLocaleTag(rawTag) {`,
    `  if (typeof rawTag !== 'string') return null;`,
    `  const norm = rawTag.trim().replace(/_/g, '-').toLowerCase();`,
    `  if (!norm || norm.length > 64) return null;`,
    `  const exact = I18N_EXACT.get(norm);`,
    `  if (exact) return exact;`,
    `  if (Object.prototype.hasOwnProperty.call(I18N_ALIASES, norm)) return I18N_ALIASES[norm];`,
    `  const parts = norm.split('-').filter(Boolean);`,
    `  if (parts.length === 0 || parts.length > 8) return null;`,
    `  const lang = parts[0];`,
    `  const subtags = parts.slice(1);`,
    `  if (lang === 'zh') {`,
    `    if (subtags.includes('hk') || subtags.includes('mo')) return 'zh-HK';`,
    `    if (subtags.includes('hant') || subtags.includes('tw')) return 'zh-TW';`,
    `    return 'zh-CN';`,
    `  }`,
    `  if (lang === 'es') {`,
    `    if (subtags.includes('419') || subtags.some((p) => I18N_LATAM.has(p))) return 'es-419';`,
    `    return 'es';`,
    `  }`,
    `  if (lang === 'pt') {`,
    `    if (subtags.includes('pt')) return 'pt-PT';`,
    `    return 'pt-BR';`,
    `  }`,
    `  for (let len = parts.length - 1; len >= 1; len--) {`,
    `    const prefix = parts.slice(0, len).join('-');`,
    `    const hit = I18N_EXACT.get(prefix);`,
    `    if (hit) return hit;`,
    `    if (Object.prototype.hasOwnProperty.call(I18N_ALIASES, prefix)) return I18N_ALIASES[prefix];`,
    `  }`,
    `  return null;`,
    `}`,
    `function detectHostLocale() {`,
    `  let htmlLang = '';`,
    `  try { htmlLang = (document.documentElement?.lang || '').trim(); } catch {}`,
    `  let chromeUiLang = '';`,
    `  try {`,
    `    if (typeof chrome !== 'undefined' && chrome && chrome.i18n && typeof chrome.i18n.getUILanguage === 'function') {`,
    `      chromeUiLang = String(chrome.i18n.getUILanguage() || '').trim();`,
    `    }`,
    `  } catch {}`,
    `  const explicit = htmlLang || chromeUiLang;`,
    `  if (explicit) return resolveLocaleTag(explicit) || 'en';`,
    `  try {`,
    `    const langs = Array.isArray(navigator.languages) && navigator.languages.length > 0`,
    `      ? navigator.languages`,
    `      : (navigator.language ? [navigator.language] : []);`,
    `    for (const tag of langs) {`,
    `      const resolved = resolveLocaleTag(tag);`,
    `      if (resolved) return resolved;`,
    `    }`,
    `  } catch {}`,
    `  return 'en';`,
    `}`,
    `function getLocaleMessages(locale) {`,
    `  const pair = I18N_MESSAGES[locale] || I18N_MESSAGES.en;`,
    `  return { clickToCopy: pair[0], copied: pair[1] };`,
    `}`,
    `function isHostRtl(locale) {`,
    `  try {`,
    `    const dir = (document.documentElement?.dir || '').trim().toLowerCase();`,
    `    if (dir === 'rtl') return true;`,
    `    if (dir === 'ltr') return false;`,
    `  } catch {}`,
    `  return I18N_RTL_RE.test(locale || '');`,
    `}`,
  ].join('\n');
}
