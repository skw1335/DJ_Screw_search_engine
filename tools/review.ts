import * as fs from 'fs';

interface Result {
  uid: number;
  title: string;
  artist: string;
  album: string;
  identified_title: string;
  identified_artist: string;
}

const RESULTS_PATH = process.argv[2] ?? './identifier/results.json';

function normalize(s: string): string {
  return s
    .toLowerCase()
    // strip featured artist annotations
    .replace(/\(feat\.?[^)]*\)/gi, '')
    .replace(/\(ft\.?[^)]*\)/gi, '')
    .replace(/feat\.?.+$/i, '')
    // strip content in parens entirely (remixes, versions, etc.)
    .replace(/\([^)]*\)/g, '')
    // strip non-alphanumeric
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordOverlap(a: string, b: string): number {
  const wordsA = new Set(normalize(a).split(' ').filter(Boolean));
  const wordsB = new Set(normalize(b).split(' ').filter(Boolean));
  if (wordsA.size === 0 || wordsB.size === 0) return 0;
  let matches = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) matches++;
  }
  // Use the shorter title as denominator so "Good Stuff" matches
  // "Good Stuff (feat. Pimp C)" at 100% not 66%
  const shorter = Math.min(wordsA.size, wordsB.size);
  return matches / shorter;
}

const raw = fs.readFileSync(RESULTS_PATH, 'utf-8');
const results: Result[] = JSON.parse(raw);

interface Mismatch extends Result {
  titleOverlap: number;
  artistOverlap: number;
}

const mismatches: Mismatch[] = [];
const matches:    Result[]   = [];
const skipped:    Result[]   = [];

for (const r of results) {
  // Skip songs with no useful metadata
  if (r.artist === 'Unknown' || r.title === 'Unknown' || r.title === 'Freestyle') {
    skipped.push(r);
    continue;
  }

  const artistOverlap = wordOverlap(r.artist, r.identified_artist);
  const titleOverlap  = wordOverlap(r.title,  r.identified_title);

  // Genius returned a different artist entirely — wrong song, discard
  if (artistOverlap < 0.3) {
    skipped.push(r);
    continue;
  }

  if (titleOverlap < 0.6) {
    mismatches.push({ ...r, titleOverlap, artistOverlap });
  } else {
    matches.push(r);
  }
}

mismatches.sort((a, b) => a.titleOverlap - b.titleOverlap);

console.log(`Total results:  ${results.length}`);
console.log(`Likely renamed: ${mismatches.length}`);
console.log(`Likely same:    ${matches.length}`);
console.log(`Skipped:        ${skipped.length}`);
console.log('\n--- POSSIBLE RENAMES (lowest overlap first) ---\n');

for (const r of mismatches) {
  console.log(`[uid ${r.uid}] ${r.artist} — "${r.title}"`);
  console.log(`         Genius: "${r.identified_artist} - ${r.identified_title}"`);
  console.log(`         overlap: title=${(r.titleOverlap * 100).toFixed(0)}%  artist=${(r.artistOverlap * 100).toFixed(0)}%   album: ${r.album}`);
  console.log();
}

const outPath = RESULTS_PATH.replace('.json', '.mismatches.json');
fs.writeFileSync(outPath, JSON.stringify(mismatches, null, 2));
console.log(`Mismatches written to ${outPath}`);
