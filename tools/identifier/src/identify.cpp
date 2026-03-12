#include "identify.h"
#include <curl/curl.h>
#include <iostream>

static size_t write_callback(char* ptr, size_t size, size_t nmemb, void* userdata) {
    auto* buf = static_cast<std::string*>(userdata);
    buf->append(ptr, size * nmemb);
    return size * nmemb;
}

static std::string url_encode(const std::string& s) {
    CURL* curl = curl_easy_init();
    if (!curl) return s;
    char* enc = curl_easy_escape(curl, s.c_str(), (int)s.size());
    std::string result(enc);
    curl_free(enc);
    curl_easy_cleanup(curl);
    return result;
}

// Pull the first JSON string value for a given key, starting at `from`.
static std::string json_str_from(const std::string& json, const std::string& key, size_t from = 0) {
    std::string needle = "\"" + key + "\":\"";
    auto pos = json.find(needle, from);
    if (pos == std::string::npos) return "";
    pos += needle.size();
    std::string out;
    for (; pos < json.size(); pos++) {
        if (json[pos] == '\\' && pos + 1 < json.size()) {
            pos++;
            if      (json[pos] == '"')  out += '"';
            else if (json[pos] == '\\') out += '\\';
            else if (json[pos] == 'n')  out += '\n';
            else                        out += json[pos];
        } else if (json[pos] == '"') {
            break;
        } else {
            out += json[pos];
        }
    }
    return out;
}

GeniusResult genius_search(const std::string& artist, const std::string& title,
                           const std::string& token) {
    GeniusResult empty;
    if (token.empty()) {
        std::cerr << "No GENIUS_TOKEN set\n";
        return empty;
    }

    std::string query = artist + " " + title;
    std::string url   = "https://api.genius.com/search?q=" + url_encode(query);

    CURL* curl = curl_easy_init();
    if (!curl) return empty;

    std::string response;
    struct curl_slist* headers = nullptr;
    headers = curl_slist_append(headers, ("Authorization: Bearer " + token).c_str());
    headers = curl_slist_append(headers, "User-Agent: curl/7.0");

    curl_easy_setopt(curl, CURLOPT_URL,           url.c_str());
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER,    headers);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, write_callback);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA,     &response);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT,       15L);

    CURLcode res = curl_easy_perform(curl);
    curl_slist_free_all(headers);
    curl_easy_cleanup(curl);

    if (res != CURLE_OK) {
        std::cerr << "curl error: " << curl_easy_strerror(res) << "\n";
        return empty;
    }

    // Navigate to the first actual search result to avoid picking up
    // stray "title"/"name" fields from metadata elsewhere in the response.
    auto hits_pos   = response.find("\"hits\":[");
    auto result_pos = response.find("\"result\":", hits_pos);
    if (hits_pos == std::string::npos || result_pos == std::string::npos) return empty;

    GeniusResult result;
    result.title  = json_str_from(response, "title",        result_pos);
    // "artist_names" is a flat string on the result object — simpler than
    // navigating into the nested "primary_artist":{"name":...} structure.
    result.artist = json_str_from(response, "artist_names", result_pos);
    return result;
}
