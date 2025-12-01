import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { cache } from "@/utils/cache";

export default function CacheStats() {
  const [metrics, setMetrics] = useState(cache.getMetrics());
  const [hitRate, setHitRate] = useState(cache.getHitRate());

  useEffect(() => {
    // Update metrics every 2 seconds
    const interval = setInterval(() => {
      setMetrics(cache.getMetrics());
      setHitRate(cache.getHitRate());
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <Card className="bg-gradient-to-br from-purple-500/10 to-blue-500/10 border-purple-500/20">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <span>📊</span>
          Frontend Cache Statistics
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid grid-cols-3 gap-4 text-xs">
          <div className="text-center">
            <div className="text-2xl font-bold text-green-500">
              {metrics.hits}
            </div>
            <div className="text-muted-foreground">Cache Hits</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-orange-500">
              {metrics.misses}
            </div>
            <div className="text-muted-foreground">Cache Misses</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-500">
              {metrics.sets}
            </div>
            <div className="text-muted-foreground">Cache Sets</div>
          </div>
        </div>
        <div className="pt-2 border-t">
          <div className="text-center">
            <div className="text-xl font-bold text-purple-500">
              {hitRate.toFixed(1)}%
            </div>
            <div className="text-xs text-muted-foreground">
              Cache Hit Rate
              {hitRate >= 70 && " 🎉"}
              {hitRate >= 50 && hitRate < 70 && " 👍"}
              {hitRate < 50 && hitRate > 0 && " 📈"}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
