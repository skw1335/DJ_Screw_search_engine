#include "transcribe.h"
#include "whisper.h"
#include <iostream>
#include <vector>
#include <cstdio>
#include <cstring>

// Wrap a path in single quotes, escaping any single quotes within.
static std::string shell_quote(const std::string& s) {
    std::string out = "'";
    for (char c : s) {
        if (c == '\'') out += "'\\''";
        else           out += c;
    }
    out += "'";
    return out;
}

// Decode MP3 to 16kHz mono PCM using ffmpeg subprocess
static std::vector<float> decode_audio(const std::string& path) {
    // Reverse DJ Screw's slowdown: asetrate speeds up both pitch AND tempo
    // together (simulates playing the slowed tape at 1.3x speed), then
    // resample back to 16kHz for whisper.
    std::string cmd = "ffmpeg -hide_banner -loglevel error -i " + shell_quote(path) +
                      " -filter:a asetrate=44100*1.3,aresample=16000 -ac 1 -f f32le pipe:1 2>/dev/null";

    FILE* pipe = popen(cmd.c_str(), "r");
    if (!pipe) {
        std::cerr << "Failed to run ffmpeg for: " << path << "\n";
        return {};
    }

    std::vector<float> pcm;
    float sample;
    while (fread(&sample, sizeof(float), 1, pipe) == 1) {
        pcm.push_back(sample);
    }
    pclose(pipe);
    return pcm;
}

whisper_context* load_whisper_model(const std::string& model_path) {
    whisper_context_params cparams = whisper_context_default_params();
    whisper_context* ctx = whisper_init_from_file_with_params(model_path.c_str(), cparams);
    if (!ctx) {
        std::cerr << "Failed to load whisper model: " << model_path << "\n";
    }
    return ctx;
}

std::string transcribe(const std::string& audio_path, whisper_context* ctx) {
    if (!ctx) return "";

    auto pcm = decode_audio(audio_path);
    if (pcm.empty()) return "";

    whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    params.print_progress   = false;
    params.print_special    = false;
    params.print_realtime   = false;
    params.print_timestamps = false;
    params.language         = "en";
    // Only transcribe first 60s — enough to identify a song
    params.duration_ms      = 60000;

    if (whisper_full(ctx, params, pcm.data(), (int)pcm.size()) != 0) {
        std::cerr << "Transcription failed for: " << audio_path << "\n";
        return "";
    }

    std::string result;
    int n_segments = whisper_full_n_segments(ctx);
    for (int i = 0; i < n_segments; i++) {
        result += whisper_full_get_segment_text(ctx, i);
        result += " ";
    }

    return result;
}
