/**
 * Frontend Cache Utility with TTL (Time-To-Live)
 * Implements cache-aside pattern using localStorage/sessionStorage
 * Prevents rate limiting by caching API responses on client-side
 */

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
                return null;
            }

            const entry: CacheEntry<T> = JSON.parse(item);
            const now = Date.now();

            // Check if expired
            if (now - entry.timestamp > entry.ttl) {
                this.storage.removeItem(fullKey);
                this.metrics.misses++;
                return null;
            }

            this.metrics.hits++;
            return entry.data;
        } catch (error) {
            console.error("Cache get error:", error);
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
        } catch (error) {
            console.error("Cache set error:", error);
            // Handle quota exceeded error
            if (error instanceof DOMException && error.name === "QuotaExceededError") {
                console.warn("Storage quota exceeded, clearing old cache entries");
                this.clearOldEntries();
                // Retry once after clearing
                try {
                    this.storage.setItem(fullKey, JSON.stringify(entry));
                    this.metrics.sets++;
                } catch {
                    console.error("Failed to cache after clearing");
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
            this.storage.removeItem(fullKey);
        } catch (error) {
            console.error("Cache delete error:", error);
        }
    }

    /**
     * Clear all cache entries with this prefix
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
                        // Invalid entry, remove it
                        this.storage.removeItem(key);
                    }
                }
            });
        } catch (error) {
            console.error("Error clearing old entries:", error);
        }
    }

    /**
     * Get cache metrics
     */
    getMetrics(): CacheMetrics & { hitRate: string } {
        const total = this.metrics.hits + this.metrics.misses;
        const hitRate =
            total > 0
                ? ((this.metrics.hits / total) * 100).toFixed(2) + "%"
                : "N/A";
        return { ...this.metrics, hitRate };
    }

    /**
     * Get or fetch data with cache-aside pattern
     * @param key - Cache key
     * @param fetchFn - Function to fetch data if cache miss
     * @param ttl - Time-to-live in milliseconds
     */
    async getOrFetch<T>(
        key: string,
        fetchFn: () => Promise<T>,
        ttl?: number
    ): Promise<T> {
        // Try cache first
        const cached = this.get<T>(key);
        if (cached !== null) {
            return cached;
        }

        // Cache miss - fetch from source
        const data = await fetchFn();

        // Store in cache
        this.set(key, data, ttl);

        return data;
    }

    /**
     * Check if cache has valid entry for key
     */
    has(key: string): boolean {
        return this.get(key) !== null;
    }
}

// Cache TTL configurations (in milliseconds)
export const CacheTTL = {
    WEATHER: 5 * 60 * 1000, // 5 minutes - weather changes frequently
    SUMMARY: 10 * 60 * 1000, // 10 minutes - daily summary
    SUMMARIES: 30 * 60 * 1000, // 30 minutes - historical data
    CITIES: 60 * 60 * 1000, // 60 minutes - city list rarely changes
    PROFILE: 24 * 60 * 60 * 1000, // 24 hours - user profile
} as const;

// Export singleton instance
export const cache = new FrontendCache(false, "weather_cache_");

// Export class for custom instances
export default FrontendCache;
