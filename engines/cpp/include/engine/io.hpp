#pragma once
#include <cstddef>
#include <istream>
#include <string>

namespace engine {

enum class ReadStatus { Ok, TooLong, Eof };

// Lee una línea sin superar `max_bytes` en memoria. Si la línea es más larga, la descarta hasta
// el siguiente '\n' (resincroniza el flujo) y devuelve TooLong. Quita un '\r' final.
ReadStatus read_bounded_line(std::istream& in, std::size_t max_bytes, std::string& out);

}  // namespace engine
