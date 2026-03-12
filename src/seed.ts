import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';
import prisma from './lib/prisma';
import { TAPE_NAMES } from './tapeLookup';

const MUSIC_DIR = path.resolve(__dirname, '../DJScrewD');

function parseFolderName(folderName: string): { chapterNum: number; albumName: string; year: number } | null {
  const match = folderName.match(/^DJScrewChapter(\d{3})(.+?)(\d{4})$/);
  if (!match) return null;
  return {
    chapterNum: parseInt(match[1]),
    albumName: match[2],
    year: parseInt(match[3]),
  };
}

function parseFileName(fileName: string): { artist: string; title: string } | null {
  const base = fileName.replace(/\.mp3$/i, '');
  const match = base.match(/^\d+\.\s+(.+?)\s+-\s+(.+)$/);
  if (!match) return null;
  return { artist: match[1], title: match[2] };
}

function formatAlbumName(name: string): string {
  return name
    // split camelCase: lowercase -> uppercase
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    // split camelCase: run of caps -> cap+lowercase (e.g. "SUCFo" -> "SUC Fo")
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    // space between 2+ digit run and a letter (e.g. "100Business" -> "100 Business")
    .replace(/(\d{2,})([A-Za-z])/g, '$1 $2')
    // space between a letter and 2+ digit run (e.g. "Nouveau97Pt" -> "Nouveau 97 Pt")
    .replace(/([A-Za-z])(\d{2,})/g, '$1 $2')
    // space when a word ends in a digit and a new capitalized word starts (e.g. "Str8Puttin" -> "Str8 Puttin")
    .replace(/([A-Za-z]\d)([A-Z])/g, '$1 $2')
    // split single uppercase letter + digit at word boundary (e.g. "N2 Deep" -> "N 2 Deep", "Y2 Grey" -> "Y 2 Grey")
    .replace(/\b([A-Z])(\d)\b/g, '$1 $2')
    // space after single digit at start of string (e.g. "4YoungGees" -> "4 Young Gees")
    .replace(/^(\d)([A-Z])/g, '$1 $2')
    // strip trailing 2-digit year suffix (91-99 or 00) at end of string
    .replace(/\s*(9[1-9]|00)$/, '')
    .trim();
}

async function seed() {
  await prisma.song.deleteMany();
  console.log('Cleared existing songs\n');

  const folders = fs
    .readdirSync(MUSIC_DIR)
    .filter(f => f.startsWith('DJScrewChapter'))
    .sort();

  let total = 0;

  for (const folder of folders) {
    const parsed = parseFolderName(folder);
    if (!parsed) {
      console.warn(`Could not parse folder name: ${folder}`);
      continue;
    }

    const { chapterNum, albumName, year } = parsed;
    const album = TAPE_NAMES[chapterNum] ?? formatAlbumName(albumName);
    const folderPath = path.join(MUSIC_DIR, folder);

    const files = fs
      .readdirSync(folderPath)
      .filter(f => f.toLowerCase().endsWith('.mp3'))
      .sort();

    const songs = files.reduce<{ tapeNumber: number; title: string; year: number; artist: string; album: string; filePath: string; originalSongName: null; notes: null }[]>((acc, file) => {
      const parsedFile = parseFileName(file);
      if (!parsedFile) {
        console.warn(`  Could not parse filename: ${file}`);
        return acc;
      }
      acc.push({
        tapeNumber: chapterNum,
        title: parsedFile.title,
        year,
        artist: parsedFile.artist,
        album,
        filePath: path.join(folderPath, file),
        originalSongName: null,
        notes: null,
      });
      return acc;
    }, []);

    await prisma.song.createMany({ data: songs });
    total += songs.length;
    console.log(`[#${String(chapterNum).padStart(3, '0')} - ${album}] — ${songs.length} songs`);
  }

  console.log(`\nDone! Inserted ${total} total songs across ${folders.length} tapes.`);
  await prisma.$disconnect();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
