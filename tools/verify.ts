import * as fs from 'fs';
import * as https from 'https';
import * as http from 'http';
import * as path from 'path';
import { execSync } from 'child_process';
import * as os from 'os';

const MISMATCHES_PATH = process.argv[2] ?? './identifier/results.mismatches.json';
const WHISPER_BIN     = process.env.WHISPER_BIN  ?? '../whisper/build/bin/whisper-cli';
const WHISPER_MODEL   = process.env.WHISPER_MODEL ?? '../whisper/models/ggml-base.en.bin';
const MIN_CONFIDENCE  = parseFloat(process.env.MIN_CONFIDENCE ?? '0.15');

interface Mismatch {
  uid: number;
  artist: string;
  title: string;
  album: string;
  filePath: string;
  identified_title: string;
  identified_artist: string;
  genius_url: string;
  titleOverlap: number;
  artistOverlap: number;
}

interface Verified extends Mismatch {
  lyricConfidence: number;
  transcript: string;
}

// ── HTTP fetch ────────────────────────────────────────────────────────────────

function fetchUrl(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        resolve(fetchUrl(res.headers.location));
        return;
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

// ── Genius lyrics scraper ─────────────────────────────────────────────────────

function scrapeLyrics(html: string): string {
  // Genius stores lyrics in divs with data-lyrics-container="true"
  const chunks: string[] = [];
  const re = /data-lyrics-container="true"[^>]*>([\s\S]*?)<\/div>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    // Strip HTML tags and decode basic entities
    const text = m[1]
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&apos;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
    chunks.push(text.trim());
  }
  return chunks.join('\n');
}

// ── Whisper transcription ─────────────────────────────────────────────────────

function transcribeAudio(filePath: string): string {
  const tmpWav = path.join(os.tmpdir(), `verify_${process.pid}.wav`);
  try {
    // Decode + speed up (undo DJ Screw slowdown) → WAV for whisper
    execSync(
      `ffmpeg -hide_banner -loglevel error -i ${shellQuote(filePath)} ` +
      `-filter:a "asetrate=44100*1.3,aresample=16000" -ac 1 -t 60 ${tmpWav}`,
      { stdio: 'pipe' }
    );

    const out = execSync(
      `${WHISPER_BIN} -m ${WHISPER_MODEL} -f ${tmpWav} --no-timestamps -d 60000 2>/dev/null`,
      { stdio: 'pipe' }
    ).toString();

    return out.replace(/\[.*?\]/g, '').trim();
  } catch (e) {
    return '';
  } finally {
    if (fs.existsSync(tmpWav)) fs.unlinkSync(tmpWav);
  }
}

function shellQuote(s: string): string {
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

// ── Similarity ────────────────────────────────────────────────────────────────

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

function wordOverlap(a: string, b: string): number {
  const wa = new Set(normalize(a).split(' ').filter(Boolean));
  const wb = new Set(normalize(b).split(' ').filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return 0;
  let hits = 0;
  for (const w of wa) if (wb.has(w)) hits++;
  return hits / Math.min(wa.size, wb.size);
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const mismatches: Mismatch[] = JSON.parse(fs.readFileSync(MISMATCHES_PATH, 'utf-8'));
  console.log(`Verifying ${mismatches.length} mismatch candidates...\n`);

  const verified: Verified[]   = [];
  const rejected: Mismatch[]   = [];

  for (let i = 0; i < mismatches.length; i++) {
    const m = mismatches[i];
    console.log(`[${i + 1}/${mismatches.length}] ${m.artist} — "${m.title}" → "${m.identified_title}"`);

    if (!m.genius_url || !m.filePath) {
      console.log('  missing url or filePath, skipping\n');
      rejected.push(m);
      continue;
    }

    // 1. Fetch Genius lyrics
    let lyrics = '';
    try {
      const html = await fetchUrl(m.genius_url);
      lyrics = scrapeLyrics(html);
    } catch {
      console.log('  could not fetch lyrics\n');
      rejected.push(m);
      continue;
    }

    if (!lyrics) {
      console.log('  could not parse lyrics from page\n');
      rejected.push(m);
      continue;
    }

    // 2. Transcribe audio
    console.log('  transcribing...');
    const transcript = transcribeAudio(m.filePath);
    if (!transcript) {
      console.log('  no transcript\n');
      rejected.push(m);
      continue;
    }

    // 3. Compare
    const confidence = wordOverlap(transcript, lyrics);
    console.log(`  transcript: ${transcript.slice(0, 80)}...`);
    console.log(`  confidence: ${(confidence * 100).toFixed(1)}%\n`);

    if (confidence >= MIN_CONFIDENCE) {
      verified.push({ ...m, lyricConfidence: confidence, transcript });
    } else {
      rejected.push(m);
    }
  }

  verified.sort((a, b) => b.lyricConfidence - a.lyricConfidence);

  console.log(`\n── Results ──────────────────────────────────`);
  console.log(`Verified renames: ${verified.length}`);
  console.log(`Rejected:         ${rejected.length}`);
  console.log('\n── Confirmed renames ────────────────────────\n');

  for (const v of verified) {
    console.log(`[uid ${v.uid}] ${v.artist} — "${v.title}"`);
    console.log(`         → "${v.identified_artist} - ${v.identified_title}"`);
    console.log(`         confidence: ${(v.lyricConfidence * 100).toFixed(1)}%`);
    console.log();
  }

  const outPath = MISMATCHES_PATH.replace('.json', '.verified.json');
  fs.writeFileSync(outPath, JSON.stringify(verified, null, 2));
  console.log(`Written to ${outPath}`);
}

main().catch(console.error);
