#include "engine/io.hpp"

#include <streambuf>

namespace engine {

ReadStatus read_bounded_line(std::istream& in, std::size_t max_bytes, std::string& out) {
  out.clear();
  std::streambuf* buf = in.rdbuf();
  if (buf == nullptr) return ReadStatus::Eof;
  bool too_long = false;
  bool any = false;
  for (;;) {
    const auto c = buf->sbumpc();
    if (c == std::streambuf::traits_type::eof()) {
      if (too_long) return ReadStatus::TooLong;
      if (!any) return ReadStatus::Eof;
      break;  // última línea sin '\n'
    }
    any = true;
    if (c == '\n') {
      if (too_long) return ReadStatus::TooLong;
      break;
    }
    if (too_long) continue;
    if (out.size() >= max_bytes) {
      too_long = true;
      out.clear();
      out.shrink_to_fit();
      continue;
    }
    out.push_back(static_cast<char>(c));
  }
  if (!out.empty() && out.back() == '\r') out.pop_back();
  return ReadStatus::Ok;
}

}  // namespace engine
