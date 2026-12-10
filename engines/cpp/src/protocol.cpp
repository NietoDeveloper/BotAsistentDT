#include "engine/protocol.hpp"

#include <algorithm>
#include <cmath>
#include <exception>
#include <optional>
#include <vector>

#include <nlohmann/json.hpp>

#include "engine/ops.hpp"

namespace engine {
namespace {

using json = nlohmann::json;

struct ProtocolError {
  const char* code;
  std::string message;
};

std::string error_json(const std::optional<std::string>& id, const char* code, const std::string& message) {
  json r = {{"v", 1}, {"id", id ? json(*id) : json(nullptr)}, {"ok", false}, {"error", {{"code", code}, {"message", message}}}};
  return r.dump(-1, ' ', false, json::error_handler_t::replace);
}

// Profundidad máxima de anidación, calculada SIN recursión (evita desbordar la pila al parsear).
bool depth_ok(std::string_view s) {
  std::size_t depth = 0;
  bool in_str = false;
  bool esc = false;
  for (const char c : s) {
    if (in_str) {
      if (esc) esc = false;
      else if (c == '\\') esc = true;
      else if (c == '"') in_str = false;
      continue;
    }
    if (c == '"') in_str = true;
    else if (c == '[' || c == '{') {
      if (++depth > kMaxDepth) return false;
    } else if ((c == ']' || c == '}') && depth > 0) --depth;
  }
  return true;
}

bool valid_id(const std::string& id) {
  if (id.empty() || id.size() > 64) return false;
  return std::all_of(id.begin(), id.end(), [](char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '.' || c == '-';
  });
}

double require_number(const json& j, const char* name) {
  if (!j.is_number()) throw ProtocolError{"bad_request", std::string("'") + name + "' debe ser un numero"};
  const double d = j.get<double>();
  if (!std::isfinite(d)) throw ProtocolError{"bad_request", std::string("'") + name + "' no es finito"};
  return d;
}

void reject_unknown_keys(const json& obj, std::initializer_list<const char*> allowed, const char* where) {
  for (auto it = obj.begin(); it != obj.end(); ++it) {
    const bool ok = std::any_of(allowed.begin(), allowed.end(), [&](const char* k) { return it.key() == k; });
    if (!ok) throw ProtocolError{"bad_request", std::string("campo desconocido en ") + where};
  }
}

json execute(const std::string& op, const std::vector<double>& values, const json& params) {
  if (op == "series.summary") {
    reject_unknown_keys(params, {}, "params");
    const Summary s = summarize(values);
    return {{"count", s.count}, {"min", s.min}, {"max", s.max}, {"mean", s.mean}, {"stddev", s.stddev}, {"median", s.median}};
  }
  if (op == "series.anomalies") {
    reject_unknown_keys(params, {"threshold"}, "params");
    double threshold = 3.5;
    if (params.contains("threshold")) threshold = require_number(params["threshold"], "threshold");
    if (!(threshold > 0.0 && threshold <= 100.0)) throw ProtocolError{"bad_request", "threshold fuera de rango (0,100]"};
    const AnomalyReport r = detect_anomalies(values, threshold);
    json items = json::array();
    for (const Anomaly& a : r.items) items.push_back({{"index", a.index}, {"value", a.value}, {"score", a.score}});
    return {{"method", r.method == AnomalyMethod::Mad ? "mad" : "meanad"}, {"median", r.median}, {"spread", r.spread}, {"anomalies", items}};
  }
  if (op == "series.ewma") {
    reject_unknown_keys(params, {"alpha"}, "params");
    double alpha = 0.3;
    if (params.contains("alpha")) alpha = require_number(params["alpha"], "alpha");
    if (!(alpha > 0.0 && alpha <= 1.0)) throw ProtocolError{"bad_request", "alpha fuera de rango (0,1]"};
    return {{"smoothed", ewma(values, alpha)}};
  }
  throw ProtocolError{"unsupported_op", "operacion no soportada"};
}

// Ningún resultado puede contener NaN/Inf: JSON no los representa y indicarían un bug numérico.
void assert_finite(const json& j) {
  if (j.is_number_float() && !std::isfinite(j.get<double>())) throw ProtocolError{"internal", "resultado no finito"};
  if (j.is_array() || j.is_object()) for (const auto& e : j) assert_finite(e);
}

std::string handle_impl(std::string_view line) {
  std::optional<std::string> id;
  try {
    if (line.size() > kMaxLineBytes) throw ProtocolError{"too_large", "solicitud demasiado grande"};
    if (!depth_ok(line)) throw ProtocolError{"bad_request", "anidacion JSON excesiva"};

    const json req = json::parse(line.begin(), line.end(), nullptr, /*allow_exceptions=*/false);
    if (req.is_discarded() || !req.is_object()) throw ProtocolError{"bad_request", "JSON invalido"};

    // El id se recupera primero para poder correlacionar incluso los errores posteriores.
    if (const auto it = req.find("id"); it != req.end() && it->is_string() && valid_id(it->get<std::string>())) id = it->get<std::string>();

    reject_unknown_keys(req, {"v", "id", "op", "values", "params"}, "solicitud");
    if (!req.contains("v") || !req["v"].is_number_integer() || req["v"].get<long long>() != 1) throw ProtocolError{"bad_request", "version no soportada"};
    if (!id) throw ProtocolError{"bad_request", "id invalido"};
    if (!req.contains("op") || !req["op"].is_string()) throw ProtocolError{"bad_request", "op requerido"};
    if (!req.contains("values") || !req["values"].is_array()) throw ProtocolError{"bad_request", "values requerido"};

    const json& jv = req["values"];
    if (jv.size() > kMaxValues) throw ProtocolError{"too_large", "demasiados valores"};
    if (jv.empty()) throw ProtocolError{"bad_request", "values vacio"};
    std::vector<double> values;
    values.reserve(jv.size());
    for (const auto& e : jv) {
      const double d = require_number(e, "values[]");
      if (std::fabs(d) > kMaxMagnitude) throw ProtocolError{"bad_request", "valor fuera de rango"};
      values.push_back(d);
    }

    json params = json::object();
    if (req.contains("params")) {
      if (!req["params"].is_object()) throw ProtocolError{"bad_request", "params debe ser objeto"};
      params = req["params"];
    }

    const json result = execute(req["op"].get<std::string>(), values, params);
    assert_finite(result);
    json r = {{"v", 1}, {"id", *id}, {"ok", true}, {"result", result}};
    return r.dump(-1, ' ', false, json::error_handler_t::replace);
  } catch (const ProtocolError& e) {
    return error_json(id, e.code, e.message);
  } catch (const std::exception&) {
    return error_json(id, "internal", "error interno");
  }
}

}  // namespace

std::string handle_line(std::string_view line) noexcept {
  try {
    return handle_impl(line);
  } catch (...) {
    // Último recurso (p. ej. std::bad_alloc al construir la respuesta): JSON fijo y válido.
    return R"({"v":1,"id":null,"ok":false,"error":{"code":"internal","message":"error interno"}})";
  }
}

std::string too_large_response() {
  return R"({"v":1,"id":null,"ok":false,"error":{"code":"too_large","message":"solicitud demasiado grande"}})";
}

}  // namespace engine
