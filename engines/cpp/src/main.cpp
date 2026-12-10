// bot-engine: motor de cómputo C++ (protocolo compute.v1 por stdio, una línea JSON por mensaje).
#include <csignal>
#include <iostream>
#include <string>

#include "engine/io.hpp"
#include "engine/protocol.hpp"

#if defined(__linux__)
#include <sys/prctl.h>
#include <sys/resource.h>
#endif

namespace {

void harden_process() {
  std::signal(SIGPIPE, SIG_IGN);  // si el padre muere, write() falla en vez de matarnos en silencio
#if defined(__linux__)
  const rlimit no_core{0, 0};
  setrlimit(RLIMIT_CORE, &no_core);        // sin volcados de memoria con datos del usuario
  prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0);  // nunca ganar privilegios (setuid/exec)
#if !defined(__SANITIZE_ADDRESS__)
  const rlim_t cap = static_cast<rlim_t>(1024) * 1024 * 1024;  // 1 GiB de memoria virtual
  const rlimit as{cap, cap};
  setrlimit(RLIMIT_AS, &as);
#endif
#endif
}

}  // namespace

int main() {
  std::ios::sync_with_stdio(false);
  harden_process();

  std::string line;
  for (;;) {
    const engine::ReadStatus st = engine::read_bounded_line(std::cin, engine::kMaxLineBytes, line);
    if (st == engine::ReadStatus::Eof) return 0;
    const std::string reply = st == engine::ReadStatus::TooLong ? engine::too_large_response() : engine::handle_line(line);
    std::cout << reply << '\n' << std::flush;
    if (!std::cout) return 1;  // el consumidor cerró la tubería
  }
}
