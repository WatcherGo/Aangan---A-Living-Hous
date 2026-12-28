import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LANGUAGES_PATH = path.join(ROOT_DIR, 'src/i18n/languages.json');
const EN_PATH = path.join(ROOT_DIR, 'src/i18n/en.json');
const GENERATED_DIR = path.join(ROOT_DIR, 'src/i18n/generated');

const SARVAM_TRANSLATE_URL = 'https://api.sarvam.ai/translate';
const REQUEST_TIMEOUT_MS = 20000;
const REQUEST_DELAY_MS = 120;
const MAX_RETRIES = 3;

const forceAll = process.argv.includes('--force');
const apiKey = (process.env.SARVAM_API_KEY ?? '').trim();

if (!apiKey) {
  console.error('Error: SARVAM_API_KEY environment variable is required.');
  process.exit(1);
}

const languages = JSON.parse(fs.readFileSync(LANGUAGES_PATH, 'utf8'));
const enStrings = JSON.parse(fs.readFileSync(EN_PATH, 'utf8'));
const targetLanguages = languages
  .map((item) => item.code)
  .filter((code) => typeof code === 'string' && code !== 'en-IN');

fs.mkdirSync(GENERATED_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function protectText(input) {
  const replacements = [];
  let protectedText = input;

  protectedText = protectedText.replace(/\{([a-zA-Z0-9_]+)\}/g, (match) => {
    const idx = replacements.length;
    const token = `[[PH_${idx}]]`;
    replacements.push({ token, original: match, isPlaceholder: true });
    return token;
  });

  protectedText = protectedText.replace(/\bAangan\b/gi, (match) => {
    const idx = replacements.length;
    const token = `[[BR_${idx}]]`;
    replacements.push({ token, original: match, isPlaceholder: false });
    return token;
  });

  return { protectedText, replacements };
}

function restoreAndValidate(translated, replacements) {
  let result = translated;
  for (const item of replacements) {
    const inner = escapeRegExp(item.token.slice(2, -2)).replace(/_/g, '\\s*_\\s*');
    const pattern = new RegExp(`\\[\\s*\\[\\s*${inner}\\s*\\]\\s*\\]`, 'i');
    if (!pattern.test(result)) {
      return null;
    }
    result = result.replace(pattern, item.original);
  }
  return result.trim();
}

function hasAllPlaceholders(source, candidate) {
  const sourceMatches = source.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  for (const placeholder of sourceMatches) {
    if (!candidate.includes(placeholder)) {
      return false;
    }
  }
  return true;
}

async function callSarvamTranslate(text, targetLanguageCode) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(SARVAM_TRANSLATE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          input: text,
          source_language_code: 'en-IN',
          target_language_code: targetLanguageCode,
          model: 'mayura:v1',
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (response.ok) {
        const json = await response.json();
        const translated = typeof json.translated_text === 'string'
          ? json.translated_text.trim()
          : '';
        if (translated) return translated;
        return null;
      }

      if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES) {
        await sleep(attempt * 800);
        continue;
      }

      const body = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${body.slice(0, 180)}`);
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await sleep(attempt * 800);
        continue;
      }
      throw err;
    }
  }
  return null;
}

async function translateLanguage(targetCode) {
  const outPath = path.join(GENERATED_DIR, `${targetCode}.json`);
  let existing = {};
  if (fs.existsSync(outPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        existing = parsed;
      }
    } catch {
      existing = {};
    }
  }

  const nextDict = {};
  const entries = Object.entries(enStrings);
  let translatedCount = 0;
  let keptCount = 0;
  let fallbackCount = 0;

  for (const [key, sourceText] of entries) {
    if (key === 'brand') {
      nextDict[key] = sourceText;
      keptCount += 1;
      continue;
    }

    const prevValue = existing[key];
    if (
      !forceAll &&
      typeof prevValue === 'string' &&
      prevValue.trim().length > 0 &&
      hasAllPlaceholders(sourceText, prevValue)
    ) {
      nextDict[key] = prevValue;
      keptCount += 1;
      continue;
    }

    const { protectedText, replacements } = protectText(sourceText);
    try {
      const rawTranslated = await callSarvamTranslate(protectedText, targetCode);
      if (!rawTranslated) {
        fallbackCount += 1;
        continue;
      }
      const restored = restoreAndValidate(rawTranslated, replacements);
      if (!restored || !hasAllPlaceholders(sourceText, restored)) {
        console.warn(`[${targetCode}] skipped "${key}" (placeholder or brand token did not round-trip)`);
        fallbackCount += 1;
        continue;
      }
      nextDict[key] = restored;
      translatedCount += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[${targetCode}] failed "${key}": ${message}`);
      fallbackCount += 1;
    }

    await sleep(REQUEST_DELAY_MS);
  }

  fs.writeFileSync(outPath, `${JSON.stringify(nextDict, null, 2)}\n`, 'utf8');
  console.log(
    `[${targetCode}] done — translated: ${translatedCount}, kept: ${keptCount}, english-fallback: ${fallbackCount}`,
  );
}

async function main() {
  if (targetLanguages.length === 0) {
    console.log('No non-English target languages configured in src/i18n/languages.json.');
    return;
  }

  console.log(
    `Translating ${Object.keys(enStrings).length} keys into: ${targetLanguages.join(', ')}${forceAll ? ' (--force)' : ''}`,
  );

  for (const code of targetLanguages) {
    await translateLanguage(code);
  }
}

main().catch((err) => {
  console.error('Translation failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
