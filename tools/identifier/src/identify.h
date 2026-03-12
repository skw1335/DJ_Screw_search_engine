#pragma once
#include <string>

struct GeniusResult {
    std::string title;
    std::string artist;
    std::string url;
};

// Search Genius for a song by artist + title.
// Returns the canonical result, or empty strings if nothing found.
GeniusResult genius_search(const std::string& artist, const std::string& title,
                           const std::string& token);
