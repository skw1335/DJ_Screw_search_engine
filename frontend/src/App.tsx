import { useState, useCallback, useRef } from 'react';
import './App.css';

interface Song {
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

function App() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Song[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setResults(data.results ?? []);
      setSearched(true);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setQuery(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(val), 400);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    search(query);
  };

  return (
    <div className="app">
      <header className="header">
        <h1 className="title">DJ Screw<span className="title-sub"> Grey Tape Archive</span></h1>
        <p className="subtitle">Search across 343 tapes · 5,579 songs</p>
        <form className="search-form" onSubmit={handleSubmit}>
          <input
            className="search-input"
            type="text"
            value={query}
            onChange={handleInput}
            placeholder="Search by song title or artist..."
            autoFocus
          />
        </form>
      </header>

      <main className="results">
        {loading && <p className="status">Searching...</p>}
        {!loading && searched && results.length === 0 && (
          <p className="status">No results found for "{query}"</p>
        )}
        {!loading && results.length > 0 && (
          <p className="result-count">{results.length} result{results.length !== 1 ? 's' : ''} for "{query}"</p>
        )}
        <div className="song-list">
          {results.map((song) => (
            <div key={song.uid} className="song-card">
              <div className="song-info">
                <span className="song-title">{song.title}</span>
                <span className="song-artist">{song.artist}</span>
                <span className="song-meta">{song.album} · {song.year}</span>
              </div>
              <audio className="audio-player" controls preload="none" src={`/audio?path=${encodeURIComponent(song.filePath)}`} />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default App;
