// ===================================
// 🧪 TEST FRONTEND CACHE
// ===================================
// Copy đoạn code này vào Browser Console (F12) để test cache
// Hoặc mở: http://localhost:5174 và paste vào console

console.log("🚀 Starting Frontend Cache Test...\n");

// Test 1: Set cache
console.log("📝 TEST 1: Set Cache");
const testData = {
  name: "Hanoi",
  temp: 25,
  weather: "Sunny",
  timestamp: new Date().toISOString(),
};

// Giả lập cache set (sẽ tự động log)
localStorage.setItem(
  "weather_cache_test:hanoi",
  JSON.stringify({
    data: testData,
    timestamp: Date.now(),
    ttl: 5 * 60 * 1000, // 5 minutes
  })
);

console.log('✅ Cache đã được set với key: "test:hanoi"');
console.log("📦 Data:", testData);
console.log("");

// Test 2: Get cache
console.log("📖 TEST 2: Get Cache");
const cached = localStorage.getItem("weather_cache_test:hanoi");
if (cached) {
  const entry = JSON.parse(cached);
  const age = Math.round((Date.now() - entry.timestamp) / 1000);
  console.log("✅ Tìm thấy cache!");
  console.log("⏱️ Tuổi cache:", age, "giây");
  console.log("📦 Data:", entry.data);
} else {
  console.log("❌ Không tìm thấy cache");
}
console.log("");

// Test 3: Check localStorage
console.log("📊 TEST 3: List All Cache Entries");
const allKeys = Object.keys(localStorage);
const cacheKeys = allKeys.filter((key) => key.startsWith("weather_cache_"));
console.log(`🔍 Tìm thấy ${cacheKeys.length} cache entries:`);
cacheKeys.forEach((key, index) => {
  const shortKey = key.replace("weather_cache_", "");
  const item = localStorage.getItem(key);
  if (item) {
    try {
      const entry = JSON.parse(item);
      const age = Math.round((Date.now() - entry.timestamp) / 1000);
      const ttl = Math.round(entry.ttl / 1000);
      const remaining = ttl - age;
      console.log(
        `  ${index + 1}. ${shortKey} - Age: ${age}s, Remaining: ${remaining}s`
      );
    } catch (e) {
      console.log(`  ${index + 1}. ${shortKey} - (corrupted)`);
    }
  }
});
console.log("");

// Test 4: Hướng dẫn test với app
console.log("🎯 TEST 4: Test với Weather App");
console.log("Làm theo các bước sau:");
console.log("1. Mở http://localhost:5174 trong browser");
console.log("2. Mở Console (F12)");
console.log("3. Tìm kiếm 1 thành phố (ví dụ: Hanoi)");
console.log('4. Xem log: "❌ CACHE MISS" (lần đầu)');
console.log("5. Tìm lại thành phố đó");
console.log('6. Xem log: "✅ CACHE HIT" (lần 2)');
console.log("");

console.log("✨ Test hoàn tất! Hãy thử các bước trên để xem cache hoạt động.");
console.log("");
console.log("📌 Các log bạn sẽ thấy:");
console.log("   ✅ CACHE HIT - Tìm thấy trong cache");
console.log("   ❌ CACHE MISS - Không tìm thấy");
console.log("   💾 CACHE SET - Lưu vào cache");
console.log("   ⏰ CACHE EXPIRED - Hết hạn");
console.log("   🗑️ CACHE DELETE - Xóa cache");
