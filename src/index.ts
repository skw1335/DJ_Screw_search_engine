import 'dotenv/config';
import express from 'express';
import * as fs from 'fs';
import * as path from 'path';
import prisma from './lib/prisma';
import { searchSongs } from './services/SearchService';

const app = express();
const PORT = 3001;

app.use(express.json());

app.get('/audio', (req, res) => {
  const filePath = req.query.path as string;
  if (!filePath || !filePath.startsWith('/home/sam/DJ_Screw_Search_Engine/DJScrewD/')) {
    res.status(400).send('Invalid path');
    return;
  }
  if (!fs.existsSync(filePath)) {
    res.status(404).send('File not found');
    return;
  }
  const stat = fs.statSync(filePath);
  const range = req.headers.range;
  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
    const start = parseInt(startStr, 10);
    const end = endStr ? parseInt(endStr, 10) : stat.size - 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': 'audio/mpeg',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': 'audio/mpeg',
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

app.get('/search', async (req, res) => {
  const query = req.query.q as string;
  if (!query || !query.trim()) {
    res.status(400).json({ error: 'Missing query parameter: q' });
    return;
  }
  try {
    const results = await searchSongs(query);
    res.json({ query, count: results.length, results });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed' });
  }
});

async function main() {
  await prisma.$connect();
  console.log('Postgres connected');

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
