#include "engine/ops.hpp"

#include <algorithm>
#include <cmath>
#include <cstddef>

namespace engine {

double median_of(std::vector<double> copy) {
  std::sort(copy.begin(), copy.end());
  const std::size_t n = copy.size();
  const std::size_t mid = n / 2;
  if (n % 2 == 1) return copy[mid];
  return (copy[mid - 1] + copy[mid]) / 2.0;
}

Summary summarize(std::span<const double> v) {
  Summary s{};
  s.count = v.size();
  s.min = v.front();
  s.max = v.front();
  // Welford: estable numéricamente y con orden de operaciones fijo (igual al motor Python).
  double mean = 0.0;
  double m2 = 0.0;
  std::size_t k = 0;
  for (const double x : v) {
    ++k;
    s.min = std::min(s.min, x);
    s.max = std::max(s.max, x);
    const double delta = x - mean;
    mean += delta / static_cast<double>(k);
    m2 += delta * (x - mean);
  }
  s.mean = mean;
  s.stddev = v.size() > 1 ? std::sqrt(m2 / static_cast<double>(v.size() - 1)) : 0.0;
  s.median = median_of(std::vector<double>(v.begin(), v.end()));
  return s;
}

AnomalyReport detect_anomalies(std::span<const double> v, double threshold) {
  AnomalyReport r{};
  r.median = median_of(std::vector<double>(v.begin(), v.end()));
  std::vector<double> dev;
  dev.reserve(v.size());
  for (const double x : v) dev.push_back(std::fabs(x - r.median));
  const double mad = median_of(dev);

  double sum = 0.0;
  for (const double d : dev) sum += d;
  const double mean_ad = sum / static_cast<double>(v.size());

  r.method = mad > 0.0 ? AnomalyMethod::Mad : AnomalyMethod::MeanAd;
  r.spread = mad > 0.0 ? mad : mean_ad;

  for (std::size_t i = 0; i < v.size(); ++i) {
    double score = 0.0;
    if (mad > 0.0) {
      score = 0.6745 * (v[i] - r.median) / mad;
    } else if (mean_ad > 0.0) {
      score = (v[i] - r.median) / (1.253314 * mean_ad);
    }
    if (std::fabs(score) > threshold) r.items.push_back({i, v[i], score});
  }
  return r;
}

std::vector<double> ewma(std::span<const double> v, double alpha) {
  std::vector<double> out;
  out.reserve(v.size());
  double s = v.front();
  out.push_back(s);
  for (std::size_t i = 1; i < v.size(); ++i) {
    s = alpha * v[i] + (1.0 - alpha) * s;
    out.push_back(s);
  }
  return out;
}

}  // namespace engine
