import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";

function StatusPill({ status }: { status: string }) {
  const s = status?.toUpperCase?.();
  const base = "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium";
  if (s === "UP" || s === "OK") return <span className={`${base} bg-green-100 text-green-800`}>{status}</span>;
  if (s === "DEGRADED" || s === "WARN") return <span className={`${base} bg-yellow-100 text-yellow-800`}>{status}</span>;
  return <span className={`${base} bg-red-100 text-red-800`}>{status}</span>;
}

export default function HealthCheck() {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/health`);
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const json = await res.json();
      setData(json);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      setError((err as Error).message || "Failed to fetch health");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // initial fetch
    fetchHealth();

    // auto-refresh
    if (autoRefresh) {
      timerRef.current = window.setInterval(fetchHealth, 15000); // 15s
    }

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh]);

  return (
    <Card className="mt-4">
      <CardHeader>
        <div className="flex items-center justify-between w-full">
          <div>
            <CardTitle>System Health</CardTitle>
            <div className="text-sm text-muted-foreground">Status of core subsystems</div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-xs text-muted-foreground">Auto-refresh</div>
            <Button variant={autoRefresh ? 'default' : 'outline'} size="sm" onClick={() => setAutoRefresh(!autoRefresh)}>
              {autoRefresh ? 'On' : 'Off'}
            </Button>
            <Button onClick={fetchHealth} variant="outline">Refresh</Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading && <div className="text-sm">Loading...</div>}
        {error && <div className="text-red-500">{error}</div>}

        {data ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="text-sm font-medium">Overall</div>
                <StatusPill status={data.message || (data.checks?.database === 'UP' ? 'OK' : 'DOWN')} />
              </div>
              <div className="text-xs text-muted-foreground">Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : '-'}</div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="p-3 border rounded">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-medium">Server</div>
                  <StatusPill status={data.checks?.server || 'UNKNOWN'} />
                </div>
                <div className="text-xs text-muted-foreground">Uptime: {data.uptime}s</div>
                <div className="text-xs text-muted-foreground">Timestamp: {new Date(data.timestamp).toLocaleString()}</div>
              </div>

              <div className="p-3 border rounded">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-medium">Database</div>
                  <StatusPill status={data.checks?.database || 'UNKNOWN'} />
                </div>
                <div className="text-xs">Connection state: {data.checks?.database}</div>
              </div>

              <div className="p-3 border rounded">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm font-medium">Cache</div>
                  <StatusPill status={data.checks?.cache?.hitRate ? 'OK' : 'N/A'} />
                </div>
                <div className="text-xs">Hit rate: {data.checks?.cache?.hitRate}</div>
                <div className="text-xs">Cache size: {data.checks?.cache?.cacheSize}</div>
              </div>
            </div>

            <div>
              <div className="text-sm font-medium mb-2">Circuit Breakers</div>
              <div className="space-y-2">
                {data.checks?.circuitBreakers && Object.entries(data.checks.circuitBreakers).map(([name, cb]: any) => (
                  <div key={name} className="p-3 border rounded">
                    <div className="flex items-center justify-between mb-2">
                      <div className="font-medium">{name}</div>
                      <StatusPill status={cb.state || 'UNKNOWN'} />
                    </div>
                    <div className="text-xs grid grid-cols-3 gap-2">
                      <div>Fires: {cb.stats?.fires ?? 0}</div>
                      <div>Successes: {cb.stats?.successes ?? 0}</div>
                      <div>Failures: {cb.stats?.failures ?? 0}</div>
                      <div>p95: {cb.stats?.percentiles?.['0.95'] ?? cb.stats?.percentiles?.['0.9'] ?? '-'} ms</div>
                      <div>Mean: {cb.stats?.latencyMean ?? '-'} ms</div>
                      <div>Max: {Math.max(...(cb.stats?.latencyTimes ?? [0])) ?? '-' } ms</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          !loading && <div className="text-sm text-gray-600">Click Refresh to load health data</div>
        )}
      </CardContent>
      <CardFooter>
        <div className="text-xs text-muted-foreground">Auto-refresh interval: 15s</div>
      </CardFooter>
    </Card>
  );
}
