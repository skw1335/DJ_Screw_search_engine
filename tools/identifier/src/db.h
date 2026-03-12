#pragma once
#include <string>
#include <vector>

struct Song {
    int uid;
    std::string filePath;
    std::string title;
    std::string artist;
    std::string album;
};

bool db_connect(const std::string& connstr);
void db_disconnect();

// Returns all songs from the database.
std::vector<Song> db_get_songs(const std::string& connstr);
