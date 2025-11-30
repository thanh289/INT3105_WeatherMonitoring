# 🧪 Hướng Dẫn Kiểm Thử Performance - Cache-Aside Pattern

## 📋 Mục Lục

- [Tổng Quan](#tổng-quan)
- [Chuẩn Bị](#chuẩn-bị)
- [Option 1: JMeter (Khuyến Nghị)](#option-1-jmeter-khuyến-nghị)
- [Option 2: Apache Bench (ab)](#option-2-apache-bench-ab)
- [Option 3: K6 (Modern)](#option-3-k6-modern)
- [Option 4: Custom Node.js Script](#option-4-custom-nodejs-script)
- [So Sánh Kết Quả](#so-sánh-kết-quả)
- [Metrics Quan Trọng](#metrics-quan-trọng)

---

## Tổng Quan

### Mục Tiêu

Chứng minh cache-aside pattern với Redis giúp:

- ⚡ Giảm response time từ ~500ms xuống <10ms
- 📊 Tăng throughput (requests/second)
- 💰 Giảm API calls đến OpenWeather
- 🔄 Cache hit rate >80%

### Test Scenarios

| Scenario       | Mô Tả                          | Mục Đích                 |
| -------------- | ------------------------------ | ------------------------ |
| **Scenario 1** | Cold start - Cache rỗng        | Đo baseline performance  |
| **Scenario 2** | Warm cache - Gọi lại same data | Đo cache hit performance |
| **Scenario 3** | Mixed load                     | Đo real-world usage      |
| **Scenario 4** | Load test                      | Đo concurrent users      |

---

## Chuẩn Bị

### 1. Setup 2 Branches

```powershell
# Branch cũ (không có Redis)
git checkout main  # hoặc branch trước khi có Redis
npm install
npm start  # Port 5000

# Branch mới (có Redis)
git checkout nghia  # branch hiện tại có Redis
npm install
docker run -d --name redis-cache -p 6379:6379 redis:alpine
npm start  # Port 5000
```

### 2. Endpoints để Test

```
# Weather endpoint (chính - cache-able)
GET http://localhost:5000/api/weather/Hanoi

# Daily summary
GET http://localhost:5000/api/summary/Hanoi

# Historical summaries
GET http://localhost:5000/api/summaries/Hanoi

# Cities list
GET http://localhost:5000/api/cities/active
```

### 3. Test Data

Tạo file `test-cities.csv`:

```csv
city
Hanoi
Ho Chi Minh City
Houston
Los Angeles
Chicago
New York
London
Tokyo
Paris
```

---

## Option 2: Apache Bench (ab)

### Cài Đặt

#### Windows:

```powershell
# Download Apache HTTP Server
# https://www.apachelounge.com/download/

# Extract và thêm vào PATH
# C:\Apache24\bin\ab.exe
```

#### Mac/Linux:

```bash
# Mac
brew install httpd

# Linux
sudo apt-get install apache2-utils
```

---

### Test Commands

#### 1. Baseline Test (No Cache)

```powershell
# 1000 requests, 100 concurrent
ab -n 1000 -c 100 "http://localhost:5000/api/weather/Hanoi"
```

#### 2. Cache Test (Warm)

```powershell
# Warm up cache
curl.exe http://localhost:5000/api/weather/Hanoi

# Test with cache
ab -n 1000 -c 100 "http://localhost:5000/api/weather/Hanoi"
```

#### 3. Save Results to File

```powershell
# Baseline
ab -n 1000 -c 100 "http://localhost:5000/api/weather/Hanoi" > baseline-ab.txt

# With cache
ab -n 1000 -c 100 "http://localhost:5000/api/weather/Hanoi" > cache-ab.txt
```

---

### Đọc Kết Quả ab

```
Concurrency Level:      100
Time taken for tests:   10.234 seconds
Complete requests:      1000
Failed requests:        0
Total transferred:      450000 bytes
HTML transferred:       320000 bytes
Requests per second:    97.71 [#/sec] (mean)     ← Throughput
Time per request:       1023.400 [ms] (mean)     ← Response time
Time per request:       10.234 [ms] (mean, across all concurrent requests)
Transfer rate:          42.95 [Kbytes/sec] received

Connection Times (ms)
              min  mean[+/-sd] median   max
Connect:        0    2   1.2      2       8
Processing:   450  980 125.4    950    1450
Waiting:      448  978 124.8    948    1448
Total:        452  982 125.6    952    1452

Percentage of the requests served within a certain time (ms)
  50%    952      ← 50% requests < 952ms
  66%   1020
  75%   1080
  80%   1120
  90%   1180
  95%   1250
  98%   1350
  99%   1400
 100%   1452 (longest request)
```

---

## Option 3: K6 (Modern)

### Cài Đặt

#### Windows:

```powershell
choco install k6
```

#### Mac:

```bash
brew install k6
```

---

### Test Script

Tạo file `load-test.js`:

```javascript
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

// Custom metrics
const errorRate = new Rate("errors");

export const options = {
  stages: [
    { duration: "30s", target: 50 }, // Ramp up to 50 users
    { duration: "1m", target: 100 }, // Stay at 100 users
    { duration: "30s", target: 0 }, // Ramp down
  ],
  thresholds: {
    http_req_duration: ["p(95)<500"], // 95% requests < 500ms
    errors: ["rate<0.1"], // Error rate < 10%
  },
};

const BASE_URL = "http://localhost:5000";

export default function () {
  // Test weather endpoint
  const response = http.get(`${BASE_URL}/api/weather/Hanoi`);

  check(response, {
    "status is 200": (r) => r.status === 200,
    "response time < 500ms": (r) => r.timings.duration < 500,
    "has cache flag": (r) => {
      const body = JSON.parse(r.body);
      return body._from_redis_cache !== undefined;
    },
  });

  errorRate.add(response.status !== 200);

  sleep(1);
}
```

---

### Chạy Test

```powershell
# Baseline (no cache)
k6 run --out json=baseline-k6.json load-test.js

# With cache (warm)
# Gọi API trước để warm cache
curl.exe http://localhost:5000/api/weather/Hanoi

# Run test
k6 run --out json=cache-k6.json load-test.js

# View results
k6 run --out web load-test.js
```

---

### K6 Cloud (Optional)

```powershell
# Sign up tại https://app.k6.io/
k6 login cloud

# Run và upload results lên cloud
k6 cloud load-test.js
```

---

## Option 4: Custom Node.js Script

### Test Script Đơn Giản

Tạo file `performance-test.js`:

```javascript
const axios = require("axios");

const BASE_URL = "http://localhost:5000";
const CITY = "Hanoi";
const NUM_REQUESTS = 1000;
const CONCURRENT = 10;

async function testEndpoint(url) {
  const start = Date.now();
  try {
    const response = await axios.get(url);
    const duration = Date.now() - start;
    return {
      success: true,
      duration,
      cached: response.data._from_redis_cache || false,
    };
  } catch (error) {
    return {
      success: false,
      duration: Date.now() - start,
      error: error.message,
    };
  }
}

async function runBatch(batchSize) {
  const url = `${BASE_URL}/api/weather/${CITY}`;
  const promises = Array(batchSize)
    .fill()
    .map(() => testEndpoint(url));
  return Promise.all(promises);
}

async function runTest() {
  console.log("🧪 Performance Test Started\n");
  console.log(`Target: ${BASE_URL}`);
  console.log(`Total Requests: ${NUM_REQUESTS}`);
  console.log(`Concurrent: ${CONCURRENT}\n`);
  console.log("=".repeat(60));

  const results = [];
  const startTime = Date.now();

  // Run requests in batches
  for (let i = 0; i < NUM_REQUESTS / CONCURRENT; i++) {
    const batchResults = await runBatch(CONCURRENT);
    results.push(...batchResults);

    // Progress
    if ((i + 1) % 10 === 0) {
      const progress = ((((i + 1) * CONCURRENT) / NUM_REQUESTS) * 100).toFixed(
        1
      );
      process.stdout.write(`\rProgress: ${progress}%`);
    }
  }

  const totalTime = Date.now() - startTime;
  console.log("\n" + "=".repeat(60));

  // Calculate metrics
  const successful = results.filter((r) => r.success);
  const failed = results.filter((r) => !r.success);
  const cached = results.filter((r) => r.cached);

  const durations = successful.map((r) => r.duration).sort((a, b) => a - b);
  const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
  const minDuration = durations[0];
  const maxDuration = durations[durations.length - 1];
  const p50 = durations[Math.floor(durations.length * 0.5)];
  const p95 = durations[Math.floor(durations.length * 0.95)];
  const p99 = durations[Math.floor(durations.length * 0.99)];

  // Print results
  console.log("\n📊 Test Results:\n");
  console.log(`Total Time:           ${(totalTime / 1000).toFixed(2)}s`);
  console.log(
    `Throughput:           ${(NUM_REQUESTS / (totalTime / 1000)).toFixed(
      2
    )} req/s`
  );
  console.log(`\nRequests:`);
  console.log(`  Total:              ${NUM_REQUESTS}`);
  console.log(`  Successful:         ${successful.length}`);
  console.log(`  Failed:             ${failed.length}`);
  console.log(
    `  Cache Hits:         ${cached.length} (${(
      (cached.length / successful.length) *
      100
    ).toFixed(1)}%)`
  );
  console.log(`\nResponse Time (ms):`);
  console.log(`  Min:                ${minDuration}ms`);
  console.log(`  Average:            ${avgDuration.toFixed(2)}ms`);
  console.log(`  Max:                ${maxDuration}ms`);
  console.log(`  Median (p50):       ${p50}ms`);
  console.log(`  p95:                ${p95}ms`);
  console.log(`  p99:                ${p99}ms`);

  // Save to file
  const report = {
    timestamp: new Date().toISOString(),
    config: { url: BASE_URL, requests: NUM_REQUESTS, concurrent: CONCURRENT },
    summary: {
      totalTime: totalTime / 1000,
      throughput: NUM_REQUESTS / (totalTime / 1000),
      successful: successful.length,
      failed: failed.length,
      cacheHits: cached.length,
      cacheHitRate:
        ((cached.length / successful.length) * 100).toFixed(2) + "%",
    },
    responseTimes: {
      min: minDuration,
      avg: avgDuration,
      max: maxDuration,
      p50,
      p95,
      p99,
    },
  };

  const fs = require("fs");
  const filename = `performance-test-${Date.now()}.json`;
  fs.writeFileSync(filename, JSON.stringify(report, null, 2));
  console.log(`\n📄 Report saved to: ${filename}`);
}

// Run test
console.clear();
runTest().catch(console.error);
```

---

### Chạy Test

```powershell
# Baseline (no cache - branch cũ)
node performance-test.js
# Output: performance-test-1234567890.json

# With cache (branch mới)
# Clear cache trước
redis-cli FLUSHALL

# Cold start
node performance-test.js
# Output: performance-test-cold-1234567891.json

# Warm up cache
curl.exe http://localhost:5000/api/weather/Hanoi

# Warm cache test
node performance-test.js
# Output: performance-test-warm-1234567892.json
```

---

### Advanced Test Script với Multiple Cities

Tạo file `performance-test-multi.js`:

```javascript
const axios = require("axios");
const fs = require("fs");

const BASE_URL = "http://localhost:5000";
const CITIES = [
  "Hanoi",
  "Ho Chi Minh City",
  "Houston",
  "Los Angeles",
  "Chicago",
];
const NUM_REQUESTS = 500;
const CONCURRENT = 10;

async function testEndpoint(city) {
  const url = `${BASE_URL}/api/weather/${encodeURIComponent(city)}`;
  const start = Date.now();

  try {
    const response = await axios.get(url);
    return {
      city,
      success: true,
      duration: Date.now() - start,
      cached: response.data._from_redis_cache || false,
      statusCode: response.status,
    };
  } catch (error) {
    return {
      city,
      success: false,
      duration: Date.now() - start,
      error: error.message,
      statusCode: error.response?.status || 0,
    };
  }
}

async function runTest() {
  console.log("🧪 Multi-City Performance Test\n");
  console.log("=".repeat(70));

  const results = [];
  const startTime = Date.now();

  // Test each city
  for (let i = 0; i < NUM_REQUESTS; i++) {
    const city = CITIES[i % CITIES.length];
    const result = await testEndpoint(city);
    results.push(result);

    if ((i + 1) % 50 === 0) {
      const progress = (((i + 1) / NUM_REQUESTS) * 100).toFixed(1);
      process.stdout.write(`\rProgress: ${progress}%`);
    }
  }

  const totalTime = Date.now() - startTime;
  console.log("\n" + "=".repeat(70));

  // Analyze by city
  console.log("\n📊 Results by City:\n");

  CITIES.forEach((city) => {
    const cityResults = results.filter((r) => r.city === city);
    const successful = cityResults.filter((r) => r.success);
    const cached = cityResults.filter((r) => r.cached);
    const durations = successful.map((r) => r.duration);
    const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;

    console.log(`${city}:`);
    console.log(`  Requests:      ${cityResults.length}`);
    console.log(
      `  Cache Hits:    ${cached.length} (${(
        (cached.length / successful.length) *
        100
      ).toFixed(1)}%)`
    );
    console.log(`  Avg Time:      ${avgDuration.toFixed(2)}ms`);
    console.log();
  });

  // Overall summary
  const successful = results.filter((r) => r.success);
  const cached = results.filter((r) => r.cached);
  const durations = successful.map((r) => r.duration).sort((a, b) => a - b);

  console.log("Overall Summary:");
  console.log(`  Total Requests:    ${NUM_REQUESTS}`);
  console.log(`  Successful:        ${successful.length}`);
  console.log(
    `  Cache Hit Rate:    ${((cached.length / successful.length) * 100).toFixed(
      1
    )}%`
  );
  console.log(
    `  Avg Response:      ${(
      durations.reduce((a, b) => a + b, 0) / durations.length
    ).toFixed(2)}ms`
  );
  console.log(
    `  Throughput:        ${(NUM_REQUESTS / (totalTime / 1000)).toFixed(
      2
    )} req/s`
  );

  // Save report
  const report = {
    timestamp: new Date().toISOString(),
    summary: {
      totalRequests: NUM_REQUESTS,
      successful: successful.length,
      cacheHitRate:
        ((cached.length / successful.length) * 100).toFixed(2) + "%",
      throughput: (NUM_REQUESTS / (totalTime / 1000)).toFixed(2),
    },
    byCities: CITIES.map((city) => {
      const cityResults = results.filter((r) => r.city === city);
      const successful = cityResults.filter((r) => r.success);
      const cached = cityResults.filter((r) => r.cached);
      const durations = successful.map((r) => r.duration);
      return {
        city,
        requests: cityResults.length,
        cacheHits: cached.length,
        avgDuration: (
          durations.reduce((a, b) => a + b, 0) / durations.length
        ).toFixed(2),
      };
    }),
  };

  const filename = `multi-city-test-${Date.now()}.json`;
  fs.writeFileSync(filename, JSON.stringify(report, null, 2));
  console.log(`\n📄 Report: ${filename}`);
}

console.clear();
runTest().catch(console.error);
```

---

## So Sánh Kết Quả

### Script So Sánh Tự Động

Tạo file `compare-results.js`:

```javascript
const fs = require("fs");

function compareResults(baselineFile, cacheFile) {
  const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8"));
  const cache = JSON.parse(fs.readFileSync(cacheFile, "utf8"));

  console.log("\n📊 Performance Comparison\n");
  console.log("=".repeat(70));

  const metrics = [
    {
      name: "Average Response Time",
      baseline: baseline.responseTimes.avg,
      cache: cache.responseTimes.avg,
      unit: "ms",
      lowerIsBetter: true,
    },
    {
      name: "p95 Response Time",
      baseline: baseline.responseTimes.p95,
      cache: cache.responseTimes.p95,
      unit: "ms",
      lowerIsBetter: true,
    },
    {
      name: "Throughput",
      baseline: baseline.summary.throughput,
      cache: cache.summary.throughput,
      unit: "req/s",
      lowerIsBetter: false,
    },
    {
      name: "Cache Hit Rate",
      baseline: 0,
      cache: parseFloat(cache.summary.cacheHitRate),
      unit: "%",
      lowerIsBetter: false,
    },
  ];

  console.log(
    `\n${"Metric".padEnd(25)} ${"Baseline".padEnd(15)} ${"With Cache".padEnd(
      15
    )} ${"Improvement"}`
  );
  console.log("-".repeat(70));

  metrics.forEach((m) => {
    const improvement = m.lowerIsBetter
      ? ((m.baseline - m.cache) / m.baseline) * 100
      : ((m.cache - m.baseline) / m.baseline) * 100;

    const baselineStr = `${m.baseline.toFixed(2)} ${m.unit}`;
    const cacheStr = `${m.cache.toFixed(2)} ${m.unit}`;
    const improvementStr =
      improvement > 0
        ? `+${improvement.toFixed(1)}% ✅`
        : `${improvement.toFixed(1)}% ⚠️`;

    console.log(
      `${m.name.padEnd(25)} ${baselineStr.padEnd(15)} ${cacheStr.padEnd(
        15
      )} ${improvementStr}`
    );
  });

  console.log("\n" + "=".repeat(70));

  // Summary
  const avgImprovement =
    (((baseline.responseTimes.avg - cache.responseTimes.avg) /
      baseline.responseTimes.avg) *
      100 +
      ((cache.summary.throughput - baseline.summary.throughput) /
        baseline.summary.throughput) *
        100) /
    2;

  console.log(
    `\n🎯 Overall Performance Improvement: ${avgImprovement.toFixed(1)}%`
  );
  console.log(`📈 Cache Hit Rate: ${cache.summary.cacheHitRate}`);
  console.log(
    `⚡ Response Time Reduced: ${(
      (1 - cache.responseTimes.avg / baseline.responseTimes.avg) *
      100
    ).toFixed(1)}%`
  );
  console.log(
    `🚀 Throughput Increased: ${(
      (cache.summary.throughput / baseline.summary.throughput - 1) *
      100
    ).toFixed(1)}%`
  );
}

// Usage
const args = process.argv.slice(2);
if (args.length !== 2) {
  console.log("Usage: node compare-results.js <baseline-file> <cache-file>");
  console.log(
    "Example: node compare-results.js performance-test-1234.json performance-test-5678.json"
  );
  process.exit(1);
}

compareResults(args[0], args[1]);
```

---

## Metrics Quan Trọng

### 1. Response Time

| Metric           | Baseline (No Cache) | With Cache (Warm) | Improvement       |
| ---------------- | ------------------- | ----------------- | ----------------- |
| **Average**      | ~500ms              | <10ms             | **98% faster** ⚡ |
| **p50 (Median)** | ~480ms              | <5ms              | **99% faster**    |
| **p95**          | ~650ms              | <15ms             | **98% faster**    |
| **p99**          | ~800ms              | <20ms             | **97.5% faster**  |

### 2. Throughput

| Metric           | Baseline | With Cache | Improvement           |
| ---------------- | -------- | ---------- | --------------------- |
| **Requests/sec** | ~20      | ~500+      | **2400% increase** 🚀 |

### 3. Cache Metrics

| Metric        | Target | Actual     |
| ------------- | ------ | ---------- |
| **Hit Rate**  | >80%   | ~90-95% ✅ |
| **Miss Rate** | <20%   | ~5-10%     |

### 4. Resource Usage

| Metric               | Baseline | With Cache | Savings              |
| -------------------- | -------- | ---------- | -------------------- |
| **API Calls**        | 1000     | ~100       | **90% reduction** 💰 |
| **Database Queries** | 1000     | ~100       | **90% reduction** 📊 |

---

## Test Scenarios Chi Tiết

### Scenario 1: Cold Cache

```powershell
# Clear cache
redis-cli FLUSHALL

# Run test
node performance-test.js

# Expected:
# - Cache Hit Rate: 0%
# - Response Time: ~500ms (similar to baseline)
# - First requests populate cache
```

### Scenario 2: Warm Cache

```powershell
# Warm up
curl.exe http://localhost:5000/api/weather/Hanoi

# Run test
node performance-test.js

# Expected:
# - Cache Hit Rate: 95%+
# - Response Time: <10ms
# - Almost all requests from cache
```

### Scenario 3: Mixed Load

```powershell
# Test multiple cities
node performance-test-multi.js

# Expected:
# - Cache Hit Rate: 80-90%
# - Different cities have different hit rates
# - First request for each city is miss
```

### Scenario 4: Load Test

```powershell
# High concurrency
# Modify script: CONCURRENT = 100, NUM_REQUESTS = 10000

node performance-test.js

# Expected:
# - Redis handles concurrent requests well
# - No degradation with high load
# - Cache hit rate remains high
```

---

## Báo Cáo Kết Quả

### Template Báo Cáo

```markdown
# Performance Test Report

## Test Environment

- Date: 2025-11-30
- Server: localhost:5000
- Redis: localhost:6379 (Docker)
- Node.js: v18.x

## Test Configuration

- Total Requests: 1000
- Concurrent Users: 10
- Test Duration: ~30s

## Results

### Baseline (No Cache)

- Average Response: 485ms
- p95 Response: 620ms
- Throughput: 20.6 req/s
- Cache Hit Rate: 0%

### With Redis Cache (Warm)

- Average Response: 8ms
- p95 Response: 12ms
- Throughput: 526 req/s
- Cache Hit Rate: 94.2%

## Improvements

- ⚡ Response Time: **98.3% faster**
- 🚀 Throughput: **2454% increase**
- 💰 API Calls: **94% reduction**

## Conclusion

Cache-aside pattern với Redis mang lại cải thiện đáng kể về performance:

- Response time giảm từ ~500ms xuống <10ms
- Throughput tăng 25x
- Giảm tải cho OpenWeather API và MongoDB
```

---

## Quick Start Commands

```powershell
# 1. Setup
npm install axios

# 2. Test Baseline (branch cũ)
git checkout main
npm start
node performance-test.js
# Save output: baseline-results.json

# 3. Test Cache (branch mới)
git checkout nghia
docker run -d --name redis-cache -p 6379:6379 redis:alpine
npm start

# Cold cache test
redis-cli FLUSHALL
node performance-test.js
# Save: cache-cold-results.json

# Warm cache test
curl.exe http://localhost:5000/api/weather/Hanoi
node performance-test.js
# Save: cache-warm-results.json

# 4. Compare
node compare-results.js baseline-results.json cache-warm-results.json
```

---

## Expected Results Summary

| Scenario       | Avg Response | p95 Response | Throughput     | Cache Hit |
| -------------- | ------------ | ------------ | -------------- | --------- |
| **Baseline**   | ~500ms       | ~650ms       | ~20 req/s      | 0%        |
| **Cache Cold** | ~450ms       | ~600ms       | ~22 req/s      | 10%       |
| **Cache Warm** | **<10ms**    | **<15ms**    | **500+ req/s** | **95%**   |

**Improvement: 50x faster response, 25x throughput! 🚀**

---

Hướng dẫn này cung cấp đầy đủ tools và scripts để chứng minh hiệu quả của cache-aside pattern!
