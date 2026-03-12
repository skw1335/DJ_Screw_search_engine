#include "db.h"
#include "identify.h"

#include <iostream>
#include <fstream>
#include <string>
#include <vector>
#include <thread>
#include <mutex>
#include <queue>
#include <condition_variable>
#include <cstdlib>
#include <atomic>
#include <chrono>

struct Result {
    int         uid;
    std::string title;
    std::string artist;
    std::string album;
    std::string filePath;
    std::string identified_title;
    std::string identified_artist;
    std::string genius_url;
};

static std::mutex              queue_mutex;
static std::condition_variable queue_cv;
static std::queue<Song>        work_queue;
static bool                    done_loading = false;

static std::mutex              results_mutex;
static std::vector<Result>     results;

static std::mutex              print_mutex;

static std::atomic<int>        processed{0};
static int                     total_songs = 0;

struct Config {
    std::string db_connstr;
    std::string genius_token;
    std::string output_path;
    int         num_threads = 8;
};

static Config load_config() {
    Config cfg;
    auto env = [](const char* key, const char* fallback = "") -> std::string {
        const char* v = std::getenv(key);
        return v ? v : fallback;
    };
    cfg.db_connstr    = env("DATABASE_URL",  "postgresql://postgres:postgres@localhost:5432/dj_screw");
    cfg.genius_token  = env("GENIUS_TOKEN");
    cfg.output_path   = env("OUTPUT_FILE",   "results.json");
    const char* t     = std::getenv("NUM_THREADS");
    if (t) cfg.num_threads = std::atoi(t);
    return cfg;
}

static std::string json_escape(const std::string& s) {
    std::string out;
    for (char c : s) {
        if      (c == '"')  out += "\\\"";
        else if (c == '\\') out += "\\\\";
        else if (c == '\n') out += "\\n";
        else if (c == '\r') out += "\\r";
        else if (c == '\t') out += "\\t";
        else                out += c;
    }
    return out;
}

static void write_json(const std::string& path, const std::vector<Result>& res) {
    std::ofstream f(path);
    f << "[\n";
    for (size_t i = 0; i < res.size(); i++) {
        const auto& r = res[i];
        f << "  {\n"
          << "    \"uid\": "                 << r.uid                              << ",\n"
          << "    \"artist\": \""            << json_escape(r.artist)              << "\",\n"
          << "    \"title\": \""             << json_escape(r.title)               << "\",\n"
          << "    \"album\": \""             << json_escape(r.album)               << "\",\n"
          << "    \"filePath\": \""          << json_escape(r.filePath)            << "\",\n"
          << "    \"identified_artist\": \"" << json_escape(r.identified_artist)   << "\",\n"
          << "    \"identified_title\": \""  << json_escape(r.identified_title)    << "\",\n"
          << "    \"genius_url\": \""        << json_escape(r.genius_url)          << "\"\n"
          << "  }" << (i + 1 < res.size() ? "," : "") << "\n";
    }
    f << "]\n";
}

static void worker(const Config& cfg) {
    while (true) {
        Song song;
        {
            std::unique_lock<std::mutex> lock(queue_mutex);
            queue_cv.wait(lock, [] { return !work_queue.empty() || done_loading; });
            if (work_queue.empty()) break;
            song = work_queue.front();
            work_queue.pop();
        }

        int n = ++processed;

        GeniusResult genius = genius_search(song.artist, song.title, cfg.genius_token);

        {
            std::lock_guard<std::mutex> lock(print_mutex);
            std::cout << "[" << n << "/" << total_songs << "] "
                      << song.artist << " - " << song.title << "\n";
            if (genius.title.empty()) {
                std::cout << "  -> no result\n";
            } else {
                std::cout << "  -> " << genius.artist << " - " << genius.title << "\n";
            }
        }

        if (genius.title.empty()) continue;

        {
            std::lock_guard<std::mutex> lock(results_mutex);
            results.push_back({ song.uid, song.title, song.artist, song.album,
                                song.filePath, genius.title, genius.artist, genius.url });
        }
    }
}

static void load_dotenv(const std::string& path) {
    std::ifstream f(path);
    if (!f.is_open()) return;
    std::string line;
    while (std::getline(f, line)) {
        if (line.empty() || line[0] == '#') continue;
        auto eq = line.find('=');
        if (eq == std::string::npos) continue;
        std::string key = line.substr(0, eq);
        std::string val = line.substr(eq + 1);
        // Don't overwrite vars already set in the environment
        if (!std::getenv(key.c_str())) setenv(key.c_str(), val.c_str(), 0);
    }
}

int main() {
    load_dotenv("../../.env");
    Config cfg = load_config();

    if (cfg.genius_token.empty()) {
        std::cerr << "Error: GENIUS_TOKEN env var not set\n";
        return 1;
    }

    if (!db_connect(cfg.db_connstr)) return 1;
    std::vector<Song> songs = db_get_songs(cfg.db_connstr);
    db_disconnect();

    total_songs = (int)songs.size();
    std::cout << "Processing " << total_songs << " songs -> " << cfg.output_path << "\n\n";

    for (auto& s : songs) work_queue.push(s);
    done_loading = true;
    queue_cv.notify_all();

    std::vector<std::thread> threads;
    for (int i = 0; i < cfg.num_threads; i++)
        threads.emplace_back(worker, std::cref(cfg));
    for (auto& t : threads) t.join();

    write_json(cfg.output_path, results);
    std::cout << "\nWrote " << results.size() << " results to " << cfg.output_path << "\n";
    return 0;
}
