import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'src/utils/demoSampleVoices.json');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public/assets/demo/voices');

const SARVAM_TTS_URL = 'https://api.sarvam.ai/text-to-speech';
const REQUEST_TIMEOUT_MS = 25000;
const REQUEST_DELAY_MS = 150;
const MAX_RETRIES = 3;

const forceAll = process.argv.includes('--force');
const apiKey = (process.env.SARVAM_API_KEY ?? '').trim();

if (!apiKey) {
  console.error('Error: SARVAM_API_KEY environment variable is required.');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isValidMp3Buffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 256) return false;
  // Reject WAV payloads if API ever ignores output_audio_codec
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF') return false;
  const hasId3 = buf.subarray(0, 3).toString('ascii') === 'ID3';
  const hasMpegSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  return hasId3 || hasMpegSync;
}

async function synthesizeMp3({ text, languageCode, speaker }) {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(SARVAM_TTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          text,
          target_language_code: languageCode,
          model: 'bulbul:v3',
          speaker,
          output_audio_codec: 'mp3',
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (response.ok) {
        const json = await response.json();
        const base64Audio =
          Array.isArray(json.audios) && typeof json.audios[0] === 'string'
            ? json.audios[0].trim()
            : '';
        if (!base64Audio) {
          throw new Error('Sarvam TTS returned empty audio array.');
        }
        const buffer = Buffer.from(base64Audio, 'base64');
        if (!isValidMp3Buffer(buffer)) {
          throw new Error('Decoded response is not a valid MP3 file.');
        }
        return buffer;
      }

      if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES) {
        await sleep(attempt * 900);
        continue;
      }

      const body = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status}: ${body.slice(0, 200)}`);
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await sleep(attempt * 900);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Exhausted retries calling Sarvam TTS.');
}

async function main() {
  const jobs = [];
  for (const [memberId, config] of Object.entries(manifest)) {
    const speaker = config.speaker;
    const languageCode = config.languageCode;
    for (const line of config.lines) {
      jobs.push({
        memberId,
        speaker,
        languageCode,
        file: line.file,
        text: line.text,
      });
    }
  }

  let generatedCount = 0;
  let skippedCount = 0;

  for (const job of jobs) {
    const outPath = path.join(OUTPUT_DIR, job.file);
    if (!forceAll && fs.existsSync(outPath)) {
      const existingBuf = fs.readFileSync(outPath);
      if (isValidMp3Buffer(existingBuf)) {
        skippedCount += 1;
        continue;
      }
    }

    const buffer = await synthesizeMp3(job);
    fs.writeFileSync(outPath, buffer);
    generatedCount += 1;
    console.log(`[voices] generated ${job.file} (${job.speaker}, ${job.languageCode}, ${buffer.length} bytes)`);
    await sleep(REQUEST_DELAY_MS);
  }

  console.log(
    `[voices] complete — generated: ${generatedCount}, kept existing: ${skippedCount}, total: ${jobs.length}`,
  );
}

main().catch((err) => {
  console.error('Demo voice generation failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
