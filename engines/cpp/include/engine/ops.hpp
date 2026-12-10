#pragma once
// Operaciones numéricas puras. Sin E/S, sin estado global, sin excepciones esperadas
// (solo std::bad_alloc, capturada en la capa de protocolo).
#include <cstddef>
#include <span>
#include <vector>

namespace engine {

struct Summary {
  std::size_t count;
  double min;
  double max;
  double mean;
  double stddev;  // muestral (n-1); 0 si n == 1
  double median;
};

struct Anomaly {
  std::size_t index;
  double value;
  double score;
};

enum class AnomalyMethod { Mad, MeanAd };

struct AnomalyReport {
  AnomalyMethod method;
  double median;
  double spread;  // MAD o MeanAD según `method`
  std::vector<Anomaly> items;
};

// Precondición (la valida el protocolo): v no vacío y todos los valores finitos.
double median_of(std::vector<double> copy);
Summary summarize(std::span<const double> v);
AnomalyReport detect_anomalies(std::span<const double> v, double threshold);
std::vector<double> ewma(std::span<const double> v, double alpha);

}  // namespace engine
