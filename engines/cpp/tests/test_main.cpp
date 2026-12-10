// Pruebas sin dependencias externas (solo nlohmann/json ya incluida). Salida != 0 si algo falla.
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <random>
#include <sstream>
#include <string>

#include <nlohmann/json.hpp>

#include "engine/io.hpp"
#include "engine/ops.hpp"
#include "engine/protocol.hpp"

using json = nlohmann::json;

namespace {

int g_failed = 0;
int g_checks = 0;

#define CHECK(cond)                                                                  \
  do {                                                                               \
    ++g_checks;                                                                      \
    if (!(cond)) {                                                                   \
      ++g_failed;                                                                    \
      std::cerr << "FALLO " << __FILE__ << ":" << __LINE__ << "  " #cond << "\n";    \
    }                                                                                \
  } while (0)

bool close_enough(const json& a, const json& b, double tol) {
  if (a.is_number() && b.is_number()) {
    const double x = a.get<double>();
    const double y = b.get<double>();
    return std::fabs(x - y) <= tol * std::max(1.0, std::max(std::fabs(x), std::fabs(y)));
  }
  if (a.type() != b.type()) return false;
  if (a.is_object()) {
    if (a.size() != b.size()) return false;
    for (auto it = a.begin(); it != a.end(); ++it) {
      if (!b.contains(it.key()) || !close_enough(it.value(), b.at(it.key()), tol)) return false;
    }
    return true;
  }
  if (a.is_array()) {
    if (a.size() != b.size()) return false;
    for (std::size_t i = 0; i < a.size(); ++i) if (!close_enough(a[i], b[i], tol)) return false;
    return true;
  }
  return a == b;
}

void test_golden_vectors() {
  std::ifstream f(std::string(ENGINE_SPEC_DIR) + "/vectors.json");
  CHECK(f.good());
  const json doc = json::parse(f);
  const double tol = doc.at("tolerance").get<double>();
  for (const auto& c : doc.at("cases")) {
    const json resp = json::parse(engine::handle_line(c.at("request").dump()));
    const auto& exp = c.at("expect");
    const bool ok = exp.at("ok").get<bool>();
    CHECK(resp.at("ok").get<bool>() == ok);
    if (ok) {
      const bool same = close_enough(resp.at("result"), exp.at("result"), tol);
      if (!same) std::cerr << "  vector: " << c.at("name") << " -> " << resp.dump() << "\n";
      CHECK(same);
    } else {
      const bool same = resp.at("error").at("code") == exp.at("code");
      if (!same) std::cerr << "  vector: " << c.at("name") << " -> " << resp.dump() << "\n";
      CHECK(same);
    }
    CHECK(resp.at("v") == 1);
  }
}

void test_limits_and_hostile_input() {
  // demasiados valores
  json big = {{"v", 1}, {"id", "big"}, {"op", "series.summary"}, {"values", json::array()}};
  for (std::size_t i = 0; i <= engine::kMaxValues; ++i) big["values"].push_back(1);
  CHECK(json::parse(engine::handle_line(big.dump())).at("error").at("code") == "too_large");

  // exactamente el máximo es válido
  big["values"].erase(big["values"].end() - 1);
  CHECK(json::parse(engine::handle_line(big.dump())).at("ok").get<bool>());

  // anidación profunda: no debe desbordar la pila
  const std::string deep = std::string(200000, '[') + std::string(200000, ']');
  CHECK(json::parse(engine::handle_line(deep)).at("error").at("code") == "bad_request");
  const std::string deep_obj = R"({"v":1,"id":"x","op":"series.summary","values":[1],"params":)" + std::string(5000, '[') + "}";
  CHECK(json::parse(engine::handle_line(deep_obj)).at("ok").get<bool>() == false);

  // basura y casos límite
  for (const std::string s : {"", " ", "{", "}", "null", "[]", "\"x\"", "123", "{\"v\":1}", "\xff\xfe\x00\x01", "{\"v\":1,\"id\":\"a\",\"op\":\"series.summary\",\"values\":[NaN]}",
                              "{\"v\":1,\"id\":\"a\",\"op\":\"series.summary\",\"values\":[1e999]}", "{\"v\":1.0,\"id\":\"a\",\"op\":\"series.summary\",\"values\":[1]}"}) {
    const json r = json::parse(engine::handle_line(s));
    CHECK(r.at("ok").get<bool>() == false);
  }
  // el id se devuelve incluso si el resto es inválido
  CHECK(json::parse(engine::handle_line(R"({"v":1,"id":"keep-me","op":"nope","values":[1]})")).at("id") == "keep-me");
  // id inválido → null
  CHECK(json::parse(engine::handle_line(R"({"v":1,"id":"a b","op":"series.summary","values":[1]})")).at("id").is_null());
  // cadena con UTF-8 inválido en un campo ignorado no rompe la serialización
  CHECK(json::parse(engine::handle_line("{\"v\":1,\"id\":\"ok\",\"op\":\"\xc3\x28\",\"values\":[1]}")).at("ok").get<bool>() == false);
}

void test_fuzz_never_crashes() {
  std::mt19937_64 rng(0xB07A551ULL);
  const std::string seed_ok = R"({"v":1,"id":"f","op":"series.anomalies","values":[1,2,3,4,100,-7.5,1e10],"params":{"threshold":2.5}})";
  const std::string alphabet = "{}[]\",:0123456789.-+eE tfnulrsabcdefghijklmnopqrstuvwxyz_\\/\n";
  for (int i = 0; i < 40000; ++i) {
    std::string s = seed_ok;
    const int muts = 1 + static_cast<int>(rng() % 6);
    for (int m = 0; m < muts && !s.empty(); ++m) {
      const std::size_t pos = static_cast<std::size_t>(rng() % s.size());
      switch (rng() % 4) {
        case 0: s[pos] = alphabet[rng() % alphabet.size()]; break;
        case 1: s.erase(pos, 1 + static_cast<std::size_t>(rng() % 4)); break;
        case 2: s.insert(pos, 1, static_cast<char>(rng() % 256)); break;
        default: s.insert(pos, s.substr(pos, static_cast<std::size_t>(rng() % 12))); break;
      }
    }
    const std::string out = engine::handle_line(s);
    const json r = json::parse(out, nullptr, false);
    CHECK(!r.is_discarded() && r.is_object() && r.contains("ok"));
  }
  for (int i = 0; i < 5000; ++i) {  // bytes totalmente aleatorios
    std::string s(static_cast<std::size_t>(rng() % 200), '\0');
    for (auto& ch : s) ch = static_cast<char>(rng() % 256);
    const json r = json::parse(engine::handle_line(s), nullptr, false);
    CHECK(!r.is_discarded() && r.at("ok").get<bool>() == false);
  }
}

void test_bounded_reader() {
  std::string line;
  {
    std::istringstream in("uno\r\ndos\n\ntres");
    CHECK(engine::read_bounded_line(in, 100, line) == engine::ReadStatus::Ok && line == "uno");
    CHECK(engine::read_bounded_line(in, 100, line) == engine::ReadStatus::Ok && line == "dos");
    CHECK(engine::read_bounded_line(in, 100, line) == engine::ReadStatus::Ok && line.empty());
    CHECK(engine::read_bounded_line(in, 100, line) == engine::ReadStatus::Ok && line == "tres");
    CHECK(engine::read_bounded_line(in, 100, line) == engine::ReadStatus::Eof);
  }
  {  // línea demasiado larga: se descarta y el flujo se resincroniza
    std::istringstream in(std::string(50, 'x') + "\nok\n");
    CHECK(engine::read_bounded_line(in, 10, line) == engine::ReadStatus::TooLong);
    CHECK(line.empty());
    CHECK(engine::read_bounded_line(in, 10, line) == engine::ReadStatus::Ok && line == "ok");
  }
  {  // exactamente el máximo es válido
    std::istringstream in(std::string(10, 'y') + "\n");
    CHECK(engine::read_bounded_line(in, 10, line) == engine::ReadStatus::Ok && line.size() == 10);
  }
  {  // sin salto final y demasiado larga
    std::istringstream in(std::string(20, 'z'));
    CHECK(engine::read_bounded_line(in, 10, line) == engine::ReadStatus::TooLong);
    CHECK(engine::read_bounded_line(in, 10, line) == engine::ReadStatus::Eof);
  }
}

void test_numeric_properties() {
  std::mt19937_64 rng(42);
  std::uniform_real_distribution<double> dist(-1e6, 1e6);
  for (int t = 0; t < 300; ++t) {
    std::vector<double> v(1 + rng() % 200);
    for (auto& x : v) x = dist(rng);
    const auto s = engine::summarize(v);
    CHECK(s.min <= s.mean + 1e-6 && s.mean <= s.max + 1e-6);
    CHECK(s.min <= s.median && s.median <= s.max);
    CHECK(s.stddev >= 0.0 && std::isfinite(s.stddev));
    const auto sm = engine::ewma(v, 0.37);
    CHECK(sm.size() == v.size());
    for (const double y : sm) CHECK(y >= s.min - 1e-6 && y <= s.max + 1e-6);
    const auto a = engine::detect_anomalies(v, 3.5);
    for (const auto& it : a.items) CHECK(it.index < v.size() && std::fabs(it.score) > 3.5);
  }
}

}  // namespace

int main() {
  test_golden_vectors();
  test_limits_and_hostile_input();
  test_bounded_reader();
  test_numeric_properties();
  test_fuzz_never_crashes();
  std::cout << g_checks << " comprobaciones, " << g_failed << " fallos\n";
  return g_failed == 0 ? 0 : 1;
}
