#pragma once
#include <cstddef>
#include <string>
#include <string_view>

namespace engine {

inline constexpr std::size_t kMaxLineBytes = 4U * 1024U * 1024U;
inline constexpr std::size_t kMaxValues = 100000;
inline constexpr std::size_t kMaxDepth = 8;
inline constexpr double kMaxMagnitude = 1e15;

// Procesa UNA solicitud (sin '\n') y devuelve UNA respuesta JSON (sin '\n').
// Garantía: nunca lanza, nunca devuelve JSON inválido, termina en tiempo O(n log n).
std::string handle_line(std::string_view line) noexcept;

// Respuesta fija para líneas que superaron kMaxLineBytes.
std::string too_large_response();

}  // namespace engine
