let hits = 0;
let misses = 0;

function incrementHit(n = 1) {
  hits += n;
}

function incrementMiss(n = 1) {
  misses += n;
}

function getMetrics() {
  const totalRequests = hits + misses;
  const hitRate =
    totalRequests > 0 ? ((hits / totalRequests) * 100).toFixed(2) + "%" : "N/A";
  return { hits, misses, totalRequests, hitRate };
}

function resetMetrics() {
  hits = 0;
  misses = 0;
}

module.exports = { incrementHit, incrementMiss, getMetrics, resetMetrics };
