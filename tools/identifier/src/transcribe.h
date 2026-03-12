#pragma once
#include <string>
#include "whisper.h"

// Load a whisper model once — call once per thread, reuse the context.
whisper_context* load_whisper_model(const std::string& model_path);

// Transcribe audio using a pre-loaded context.
std::string transcribe(const std::string& audio_path, whisper_context* ctx);
