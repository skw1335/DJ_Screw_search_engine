import prisma from '../lib/prisma';

export interface SearchResult {
  uid: number;
  title: string;
  artist: string;
  album: string;
  year: number;
  filePath: string;
  originalSongName: string | null;
  notes: string | null;
  score: number;
}

export async function searchSongs(query: string, limit = 50): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];

  const results = await prisma.$queryRaw<SearchResult[]>`
    SELECT
      uid,
      title,
      artist,
      album,
      year,
      "filePath",
      "originalSongName",
      notes,
      GREATEST(
        similarity(LOWER(title),  LOWER(${q})),
        similarity(LOWER(artist), LOWER(${q})),
        COALESCE(similarity(LOWER(notes), LOWER(${q})), 0)
      ) AS score
    FROM songs
    WHERE
      LOWER(title)  % LOWER(${q}) OR
      LOWER(artist) % LOWER(${q}) OR
      LOWER(notes)  % LOWER(${q}) OR
      LOWER(title)  ILIKE ${'%' + q + '%'} OR
      LOWER(artist) ILIKE ${'%' + q + '%'} OR
      LOWER(notes)  ILIKE ${'%' + q + '%'}
    ORDER BY score DESC, title ASC
    LIMIT ${limit}
  `;

  return results;
}
