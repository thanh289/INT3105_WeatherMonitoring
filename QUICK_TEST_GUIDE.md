# 🚀 Quick Start - Performance Testing

## Kiểm Thử Nhanh (5 phút)

### Bước 1: Test Version Cũ (Baseline - Không có Redis)

```powershell
# Checkout branch cũ
git checkout main

# Start server
npm start
# Server chạy trên port 5000

# Mở terminal mới, chạy test
node performance-test.js
```

**Lưu file kết quả:** `performance-test-1234567890.json`

---

### Bước 2: Test Version Mới (With Redis Cache)

```powershell
# Stop server cũ (Ctrl+C)

# Checkout branch mới
git checkout nghia

# Start Redis
docker run -d --name redis-cache -p 6379:6379 redis:alpine

# Start server
npm start
# Verify: ✅ Redis: Connected successfully

# Test Cold Cache (cache rỗng)
redis-cli FLUSHALL
node performance-test.js
# Lưu: performance-test-cold-1234567891.json

# Test Warm Cache (cache đầy)
curl.exe http://localhost:5000/api/weather/Hanoi
Start-Sleep -Seconds 2
node performance-test.js
# Lưu: performance-test-warm-1234567892.json
```

---

### Bước 3: So Sánh Kết Quả

```powershell
node compare-results.js performance-test-1234567890.json performance-test-warm-1234567892.json
```

**Expected Output:**

```
📊 Performance Comparison Report
================================================================================

🚀 Key Improvements:

⚡ Average Response Time:  98.3% faster
   From 485.23ms to 8.15ms

🚀 Throughput:            2454.3% increase
   From 20.61 to 526.89 req/s

📊 p95 Response Time:     98.1% faster
   From 620ms to 12ms

💰 API Call Reduction:    ~94.2% (cached responses)

✨ Overall Performance Improvement: 1549.2%

🎉 EXCELLENT! Cache-aside pattern is working exceptionally well!
```

---

## Test với JMeter (Chi Tiết Hơn)

### 1. Download JMeter

```
https://jmeter.apache.org/download_jmeter.cgi
```

### 2. Tạo Test Plan

**GUI Mode:**

```powershell
C:\JMeter\bin\jmeter.bat
```

**Test Configuration:**

- Thread Group: 100 users
- Ramp-up: 10 seconds
- Loop: 10 times
- HTTP Request: `http://localhost:5000/api/weather/Hanoi`

### 3. Run Test (CLI)

```powershell
# Baseline
C:\JMeter\bin\jmeter.bat -n -t weather-test.jmx -l baseline.csv -e -o baseline-report

# With Cache
C:\JMeter\bin\jmeter.bat -n -t weather-test.jmx -l cache.csv -e -o cache-report

# View reports
start baseline-report\index.html
start cache-report\index.html
```

---

## Test Multiple Cities

```powershell
# Test nhiều cities cùng lúc
node performance-test-multi.js
```

**Output:**

```
📊 Results by City:

Hanoi                Requests:  50  |  Cache:  48/ 50 (96.0%)  |  Avg: 8.23ms
Ho Chi Minh City     Requests:  50  |  Cache:  47/ 50 (94.0%)  |  Avg: 9.15ms
Houston              Requests:  50  |  Cache:  49/ 50 (98.0%)  |  Avg: 7.89ms
...

📈 Overall Summary:

Cache Hit Rate:        94.8%
Average Response:      8.54ms
Throughput:           512.34 req/s
```

---

## Expected Performance Gains

| Metric           | Baseline  | With Cache | Improvement         |
| ---------------- | --------- | ---------- | ------------------- |
| **Avg Response** | ~500ms    | <10ms      | **98% faster** ⚡   |
| **p95 Response** | ~650ms    | <15ms      | **98% faster**      |
| **Throughput**   | ~20 req/s | 500+ req/s | **25x increase** 🚀 |
| **Cache Hit**    | 0%        | 90-95%     | **Excellent** ✅    |

---

## Troubleshooting

### Server không start

```powershell
# Check port
netstat -ano | findstr :5000

# Kill process nếu port bị chiếm
taskkill /PID <PID> /F

# Restart
npm start
```

### Redis không connect

```powershell
# Check Redis running
docker ps

# Start Redis
docker start redis-cache

# Hoặc tạo mới
docker run -d --name redis-cache -p 6379:6379 redis:alpine
```

### Test script lỗi

```powershell
# Check axios installed
npm list axios

# Install nếu chưa có
npm install axios

# Run test
node performance-test.js
```

---

## Báo Cáo Kết Quả

Sau khi test xong, bạn sẽ có:

1. **JSON Reports:**

   - `performance-test-1234567890.json` - Baseline
   - `performance-test-warm-1234567891.json` - With cache
   - `comparison-report-1234567892.json` - Comparison

2. **Metrics:**

   - Response time improvement: ~98%
   - Throughput increase: ~2400%
   - Cache hit rate: >90%
   - API call reduction: >90%

3. **Conclusion:**
   ✅ Cache-aside pattern với Redis mang lại cải thiện performance **đáng kể** và **có thể đo lường được**!

---

## One-Liner Test (Copy & Paste)

```powershell
# Test baseline
git checkout main; npm start &; Start-Sleep 5; node performance-test.js

# Test cache
git checkout nghia; docker run -d --name redis-cache -p 6379:6379 redis:alpine; npm start &; Start-Sleep 5; curl.exe http://localhost:5000/api/weather/Hanoi; node performance-test.js

# Compare (điền tên file)
node compare-results.js performance-test-<baseline>.json performance-test-<cache>.json
```

---

Happy Testing! 🧪🚀
