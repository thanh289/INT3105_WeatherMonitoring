import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { cache } from "./utils/cache";

// Log cache system initialization
console.log(
  "%c🚀 Frontend Cache System Initialized",
  "color: #10b981; font-weight: bold; font-size: 14px;"
);
console.log(
  "%cCache sẽ tự động log các hoạt động:",
  "color: #64748b; font-size: 12px;"
);
console.log("%c  ✅ CACHE HIT - Tìm thấy trong cache", "color: #10b981;");
console.log("%c  ❌ CACHE MISS - Không tìm thấy", "color: #ef4444;");
console.log("%c  💾 CACHE SET - Lưu vào cache", "color: #3b82f6;");
console.log("%c  ⏰ CACHE EXPIRED - Hết hạn", "color: #f59e0b;");
console.log("%c  🗑️ CACHE DELETE - Xóa cache", "color: #8b5cf6;");
console.log("");

// Make cache available in console for debugging
(window as any).weatherCache = cache;
console.log(
  '💡 Tip: Gõ "weatherCache.getMetrics()" trong console để xem thống kê cache'
);
console.log("");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
