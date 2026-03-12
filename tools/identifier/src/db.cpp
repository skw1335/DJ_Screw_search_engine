#include "db.h"
#include <libpq-fe.h>
#include <iostream>

static PGconn* conn = nullptr;

bool db_connect(const std::string& connstr) {
    conn = PQconnectdb(connstr.c_str());
    if (PQstatus(conn) != CONNECTION_OK) {
        std::cerr << "DB connection failed: " << PQerrorMessage(conn) << "\n";
        PQfinish(conn);
        conn = nullptr;
        return false;
    }
    std::cout << "Connected to database\n";
    return true;
}

void db_disconnect() {
    if (conn) {
        PQfinish(conn);
        conn = nullptr;
    }
}

std::vector<Song> db_get_songs(const std::string& connstr) {
    std::vector<Song> songs;
    if (!conn) return songs;

    PGresult* res = PQexec(conn,
        "SELECT uid, \"filePath\", title, artist, album FROM songs ORDER BY uid"
    );

    if (PQresultStatus(res) != PGRES_TUPLES_OK) {
        std::cerr << "Query failed: " << PQerrorMessage(conn) << "\n";
        PQclear(res);
        return songs;
    }

    int n = PQntuples(res);
    for (int i = 0; i < n; i++) {
        Song s;
        s.uid      = std::stoi(PQgetvalue(res, i, 0));
        s.filePath = PQgetvalue(res, i, 1);
        s.title    = PQgetvalue(res, i, 2);
        s.artist   = PQgetvalue(res, i, 3);
        s.album    = PQgetvalue(res, i, 4);
        songs.push_back(s);
    }

    PQclear(res);
    return songs;
}
