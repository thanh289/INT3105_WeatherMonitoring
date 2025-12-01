interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number; // in milliseconds
}

interface CacheMetrics {
  hits: number;
  misses: number;
  sets: number;
}

class FrontendCache {
  private storage: Storage;
  private prefix: string;
  private metrics: CacheMetrics;

  constructor(useSessionStorage = false, prefix = "weather_cache_") {
    this.storage = useSessionStorage ? sessionStorage : localStorage;
    this.prefix = prefix;
    this.metrics = { hits: 0, misses: 0, sets: 0 };
  }

  /**
   * Get data from cache
   * @param key - Cache key
   * @returns Cached data or null if expired/not found
   */
  get<T>(key: string): T | null {
    try {
      const fullKey = this.prefix + key;
      const item = this.storage.getItem(fullKey);

      if (!item) {
        this.metrics.misses++;
        console.log(`❌ CACHE MISS: "${key}" - Không tìm thấy trong cache`);
        return null;
      }

      const entry: CacheEntry<T> = JSON.parse(item);
      const now = Date.now();

      // Check if expired
      if (now - entry.timestamp > entry.ttl) {
        const ageInMinutes = Math.round((now - entry.timestamp) / 1000 / 60);
        const ttlInMinutes = Math.round(entry.ttl / 1000 / 60);
        this.storage.removeItem(fullKey);
        this.metrics.misses++;
        console.log(
          `⏰ CACHE EXPIRED: "${key}" - Đã hết hạn (${ageInMinutes}/${ttlInMinutes} phút)`
        );
        return null;
      }

      const remainingTime = Math.round(
        (entry.ttl - (now - entry.timestamp)) / 1000
      );
      this.metrics.hits++;
      console.log(
        `✅ CACHE HIT: "${key}" - Còn ${remainingTime}s, Hit rate: ${this.getHitRate().toFixed(
          1
        )}%`
      );
      return entry.data;
    } catch (error) {
      console.error("❌ Cache get error:", error);
      return null;
    }
  }

  /**
   * Set data in cache with TTL
   * @param key - Cache key
   * @param data - Data to cache
   * @param ttl - Time-to-live in milliseconds (default: 5 minutes)
   */
  set<T>(key: string, data: T, ttl: number = 5 * 60 * 1000): void {
    const fullKey = this.prefix + key;
    const entry: CacheEntry<T> = {
      data,
      timestamp: Date.now(),
      ttl,
    };

    try {
      this.storage.setItem(fullKey, JSON.stringify(entry));
      this.metrics.sets++;
      const ttlInMinutes = Math.round(ttl / 1000 / 60);
      const dataSize = new Blob([JSON.stringify(entry)]).size;
      console.log(
        `💾 CACHE SET: "${key}" - TTL: ${ttlInMinutes} phút, Kích thước: ${(
          dataSize / 1024
        ).toFixed(2)}KB`
      );
    } catch (error) {
      console.error("❌ Cache set error:", error);
      // Handle quota exceeded error
      if (
        error instanceof DOMException &&
        error.name === "QuotaExceededError"
      ) {
        console.warn("⚠️ Storage quota exceeded, clearing old cache entries");
        this.clearOldEntries();
        // Retry once after clearing
        try {
          this.storage.setItem(fullKey, JSON.stringify(entry));
          this.metrics.sets++;
          console.log(`💾 CACHE SET (sau khi clear): "${key}"`);
        } catch {
          console.error("❌ Failed to cache after clearing");
        }
      }
    }
  }

  /**
   * Delete specific cache entry
   * @param key - Cache key
   */
  delete(key: string): void {
    try {
      const fullKey = this.prefix + key;
      const existed = this.storage.getItem(fullKey) !== null;
      this.storage.removeItem(fullKey);
      if (existed) {
        console.log(`🗑️ CACHE DELETE: "${key}" - Đã xóa cache`);
      }
    } catch (error) {
      console.error("❌ Cache delete error:", error);
    }
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    try {
      const keys = Object.keys(this.storage);
      keys.forEach((key) => {
        if (key.startsWith(this.prefix)) {
          this.storage.removeItem(key);
        }
      });
      this.metrics = { hits: 0, misses: 0, sets: 0 };
    } catch (error) {
      console.error("Cache clear error:", error);
    }
  }

  /**
   * Clear old/expired entries to free up space
   */
  private clearOldEntries(): void {
    try {
      const keys = Object.keys(this.storage);
      const now = Date.now();

      keys.forEach((key) => {
        if (key.startsWith(this.prefix)) {
          try {
            const item = this.storage.getItem(key);
            if (item) {
              const entry: CacheEntry<unknown> = JSON.parse(item);
              if (now - entry.timestamp > entry.ttl) {
                this.storage.removeItem(key);
              }
            }
          } catch {
            // Remove corrupted entries
            this.storage.removeItem(key);
          }
        }
      });
    } catch (error) {
      console.error("Clear old entries error:", error);
    }
  }

  /**
   * Get cache metrics
   */
  getMetrics(): CacheMetrics {
    return { ...this.metrics };
  }

  /**
   * Get cache hit rate
   */
  getHitRate(): number {
    const total = this.metrics.hits + this.metrics.misses;
    return total === 0 ? 0 : (this.metrics.hits / total) * 100;
  }
}

// Cache TTL constants (in milliseconds)
export const CacheTTL = {
  WEATHER: 5 * 60 * 1000, // 5 minutes - Match backend TTL
  SUMMARY: 10 * 60 * 1000, // 10 minutes - Match backend TTL
  SUMMARIES: 30 * 60 * 1000, // 30 minutes - Match backend TTL
  CITIES: 60 * 60 * 1000, // 60 minutes - Match backend TTL
  PROFILE: 30 * 60 * 1000, // 30 minutes - User profile
};

// Create and export singleton instance
export const cache = new FrontendCache();

// Export class for testing
export { FrontendCache };
