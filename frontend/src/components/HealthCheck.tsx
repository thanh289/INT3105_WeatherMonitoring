import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";

interface CircuitBreakerStats {
  state: string;
  stats?: {
    fires?: number;
    successes?: number;
    failures?: number;
    percentiles?: { [key: string]: number };
    latencyMean?: number;
    latencyTimes?: number[];
  };
}

interface HealthCheckData {
  status?: string;
  message?: string;
  timestamp?: string;
  uptime?: number;
  checks?: {
    server?: string;
    database?: string;
    cache?: {
      hitRate?: string;
      cacheSize?: number;
    };
    circuitBreakers?: {
      [key: string]: CircuitBreakerStats;
    };
  };
}

function StatusPill({ status }: { status: string }) {
  const s = status?.toUpperCase?.();
  const base = "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium";

  // Green for healthy states
  if (s === "UP" || s === "OK" || s === "CLOSED" || s === "OPERATIONAL") {
    return <span className={`${base} bg-green-100 text-green-800`}>{status}</span>;
  }

  // Yellow for degraded/warning states
  if (s === "DEGRADED" || s === "WARN" || s === "HALF_OPEN" || s === "HALF-OPEN") {
    return <span className={`${base} bg-yellow-100 text-yellow-800`}>{status}</span>;
  }

  // Red for error/down states
  if (s === "DOWN" || s === "OPEN" || s === "ERROR" || s === "MAINTENANCE") {
    return <span className={`${base} bg-red-100 text-red-800`}>{status}</span>;
  }

  // Gray for unknown/N/A
  return <span className={`${base} bg-gray-100 text-gray-800`}>{status}</span>;
}

interface HealthCheckProps {
  isAdmin?: boolean;
  token?: string;
}

export default function HealthCheck({ isAdmin = false, token }: HealthCheckProps) {
  const [data, setData] = useState<HealthCheckData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'basic' | 'full'>('basic');
  const timerRef = useRef<number | null>(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = viewMode === 'full' && isAdmin
        ? `${import.meta.env.VITE_API_BASE_URL}/api/health/full`
        : `${import.meta.env.VITE_API_BASE_URL}/api/health`;

      const headers: HeadersInit = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(endpoint, { headers });

      // Handle rate limiting gracefully
      if (res.status === 429) {
        const retryAfter = res.headers.get('Retry-After');
        const waitTime = retryAfter ? `${retryAfter} seconds` : 'a moment';
        throw new Error(`Rate limited. Please wait ${waitTime}.`);
      }

      // Stop auto-refresh if service is unavailable
      if (res.status === 503) {
        setAutoRefresh(false);
        throw new Error('Service unavailable. Auto-refresh disabled.');
      }

      if (!res.ok) {
        if (res.status === 401) throw new Error('Authentication required');
        if (res.status === 403) throw new Error('Admin access required for full details');
        throw new Error(`Status ${res.status}`);
      }
      const json = await res.json();
      setData(json);
      setLastUpdated(new Date().toISOString());
      setError(null); // Clear any previous errors
    } catch (err) {
      setError((err as Error).message || "Failed to fetch health");
      // Don't clear data on error - show last known state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // initial fetch
    fetchHealth();

    // auto-refresh with protection against rate limiting
    if (autoRefresh) {
      timerRef.current = window.setInterval(() => {
        // Only fetch if there's no current error or if error is not rate-limit related
        if (!error || !error.includes('Rate limited')) {
          fetchHealth();
        }
      }, 15000); // 15s
    }

    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh, viewMode]);

  return (
    <Card className="mt-4">
      <CardHeader>
        <div className="flex items-center justify-between w-full">
          <div>
            <CardTitle>System Health</CardTitle>
            <div className="text-sm text-muted-foreground">Status of core subsystems</div>
          </div>
          <div className="flex items-center gap-3">
            {isAdmin && (
              <>
                <div className="text-xs text-muted-foreground">View</div>
                <Button
                  variant={viewMode === 'basic' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('basic')}
                >
                  Basic
                </Button>
                <Button
                  variant={viewMode === 'full' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setViewMode('full')}
                >
                  Full
                </Button>
              </>
            )}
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
                <div className="text-sm font-medium">Status</div>
                <StatusPill status={data.status || data.message || (data.checks?.database === 'UP' ? 'OK' : 'DOWN')} />
              </div>
              <div className="text-xs text-muted-foreground">Last updated: {lastUpdated ? new Date(lastUpdated).toLocaleTimeString() : '-'}</div>
            </div>

            {/* Basic view - simple message */}
            {viewMode === 'basic' && data.message && (
              <div className="p-3 border rounded bg-gray-50">
                <div className="text-sm">{data.message}</div>
              </div>
            )}

            {/* Full view - detailed metrics (admin only) */}
            {viewMode === 'full' && data.checks && (

              <>
                <div className="grid grid-cols-3 gap-4">
                  <div className="p-3 border rounded">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-sm font-medium">Server</div>
                      <StatusPill status={data.checks?.server || 'UNKNOWN'} />
                    </div>
                    <div className="text-xs text-muted-foreground">Uptime: {data.uptime}s</div>
                    <div className="text-xs text-muted-foreground">Timestamp: {data.timestamp ? new Date(data.timestamp).toLocaleString() : '-'}</div>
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
                    {data.checks?.circuitBreakers && Object.entries(data.checks.circuitBreakers).map(([name, cb]) => (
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
                          <div>Max: {Math.max(...(cb.stats?.latencyTimes ?? [0])) ?? '-'} ms</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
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
