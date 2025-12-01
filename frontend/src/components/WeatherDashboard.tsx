import { useState, useEffect, useRef } from "react";
import { Search, X, Settings, LogOut, User, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { CurrentWeather } from "./CurrentWeather";
import { WeatherDetails } from "./WeatherDetails";
import { DailySummary } from "./DailySummary";
import { OtherCities } from "./OtherCities";
import { WeatherVisualization } from "./Visualization";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import AlertForm from "./AlertForm";
import HealthCheck from "./HealthCheck";
import CityManagement from "./CityManagement";
import AuthPage from "./AuthPage";
import { useToast } from "@/hooks/use-toast";
import { cache, CacheTTL } from "@/utils/cache";

import moment from "moment";
import { City } from "@/types/city";
import { WeatherData, DailySummary as DailySummaryType } from "@/types/weather";

export default function WeatherDashboard() {
  const { user, token, logout, isAuthenticated, isGuest, refreshUser } =
    useAuth();
  const { toast } = useToast();
  const [city, setCity] = useState(() => {
    return localStorage.getItem("selectedCity") || "Hanoi";
  });
  const [tmp, setTmp] = useState("");
  const [isCelsius, setIsCelsius] = useState(true);
  const [weatherData, setWeatherData] = useState<WeatherData>();
  const [dailySummary, setDailySummary] = useState<DailySummaryType | null>(null);
  const [otherCitiesData, setOtherCitiesData] = useState<WeatherData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false); // For city switching
  const [isSidebarLoading, setIsSidebarLoading] = useState(false); // For sidebar loading
  const [error, setError] = useState("");
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [isCityManagementOpen, setIsCityManagementOpen] = useState(false);
  const [cities, setCities] = useState<City[]>([]);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [isFetchingCities, setIsFetchingCities] = useState(false); // Prevent duplicate city fetch
  const hasFetchedCities = useRef(false); // Track if cities already fetched (StrictMode guard)

  // Note: selectedCity will be saved to localStorage only after successful weather fetch

  useEffect(() => {
    if (hasFetchedCities.current) return; // Skip if already fetched (StrictMode guard)

    if (isAuthenticated && token) {
      hasFetchedCities.current = true;
      fetchActiveCities();
    } else if (isGuest) {
      hasFetchedCities.current = true;
      // Clear authenticated cities immediately when switching to guest mode
      setCities([]);
      fetchGuestCities();
      // Hide health check when logged out
      setShowHealth(false);
    }

    // Reset flag when auth state changes (cleanup function)
    return () => {
      hasFetchedCities.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isAuthenticated, isGuest]);

  useEffect(() => {
    // Wait until cities are loaded
    if (cities.length > 0) {
      const isFirstLoad = weatherData === undefined;
      fetchWeatherData(city, isFirstLoad);
    } else if (cities.length === 0 && weatherData) {
      // Clear sidebar when all cities are deleted
      setOtherCitiesData([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, cities]);

  // Fetch other cities data only when cities list changes, not on every city switch
  useEffect(() => {
    if (cities.length > 0) {
      // Fetch immediately when cities change (no delay)
      fetchOtherCitiesData();

      // Auto-refresh sidebar every 10 minutes (reduced API calls)
      const intervalId = setInterval(() => {
        fetchOtherCitiesData();
      }, 10 * 60 * 1000); // 10 minutes

      return () => {
        clearInterval(intervalId);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities]);

  const fetchGuestCities = async () => {
    // Prevent duplicate requests
    if (isFetchingCities) {
      console.log("⏳ Guest cities fetch already in progress, skipping...");
      return;
    }

    // Check cache first
    const cacheKey = "cities:guest";
    const cachedCities = cache.get<City[]>(cacheKey);
    if (cachedCities) {
      setCities(cachedCities);
      setIsLoading(false);
      return;
    }

    setIsFetchingCities(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/guest/cities`
      );
      if (!response.ok) {
        throw new Error("Failed to fetch guest cities");
      }
      const data = await response.json();
      setCities(data);

      // Cache guest cities
      cache.set(cacheKey, data, CacheTTL.CITIES);
      setIsLoading(false);
    } catch (error) {
      console.error("Error fetching guest cities:", error);
      // Fallback to default cities if API fails
      const defaultCities = [
        { name: "Hanoi", isActive: true },
        { name: "Ho Chi Minh City", isActive: true },
        { name: "Chicago", isActive: true },
        { name: "New York", isActive: true },
        { name: "London", isActive: true },
        { name: "Tokyo", isActive: true },
      ];
      setCities(defaultCities);
      setIsLoading(false);
    } finally {
      setIsFetchingCities(false);
    }
  };

  const fetchWeatherData = async (city: string, isInitialLoad = false) => {
    // Check cache first
    const cacheKey = `weather:${city}`;
    const cachedWeather = cache.get<WeatherData>(cacheKey);
    if (cachedWeather) {
      setWeatherData(cachedWeather);
      fetchDailySummary(city);
      return cachedWeather;
    }

    // Only show full-screen loading on initial load
    if (isInitialLoad) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError("");
    try {
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/weather/${city}`,
        { headers }
      );

      if (!response.ok) {
        if (response.status === 404) {
          // Show toast notification instead of setting error state
          toast({
            title: "City not found",
            description: `"${city}" not found. Please check the city name and try again.`,
            variant: "destructive",
          });
          // Don't cache error responses - delete any existing cache for this city
          cache.delete(cacheKey);
          // Also remove from localStorage if it was saved
          const savedCity = localStorage.getItem("selectedCity");
          if (savedCity === city) {
            localStorage.removeItem("selectedCity");
          }
          // Don't update weatherData, keep showing previous city
          return;
        }
        if (response.status === 429) {
          const retryAfter = response.headers.get("Retry-After");
          const waitTime = retryAfter
            ? `${retryAfter} seconds`
            : "a few minutes";
          toast({
            title: "⚠️ Rate Limit Reached",
            description: `Too many requests. Please wait ${waitTime} before trying again. Logging you out...`,
            variant: "destructive",
          });
          setTimeout(() => {
            logout();
          }, 3000); // Wait 3 seconds before logging out
          return;
        }
        if (response.status === 503) {
          toast({
            title: "Service unavailable",
            description:
              "The system may be experiencing high load. Please try again later.",
            variant: "destructive",
          });
          return;
        }
        toast({
          title: "Error",
          description: "Failed to fetch weather data. Please try again.",
          variant: "destructive",
        });
        return;
      }
      const data = await response.json();
      setWeatherData(data);

      // Cache the weather data
      cache.set(cacheKey, data, CacheTTL.WEATHER);

      // Save valid city to localStorage only after successful fetch
      localStorage.setItem("selectedCity", city);

      // Always fetch daily summary to update it
      fetchDailySummary(city);
      // Don't fetch other cities here - it's already fetched once on cities change
    } catch (error) {
      // Show toast for network errors
      toast({
        title: "Connection error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to connect to server. Please try again.",
        variant: "destructive",
      });
      console.error("Error fetching weather data:", error);
    } finally {
      if (isInitialLoad) {
        setIsLoading(false);
      } else {
        setIsRefreshing(false);
      }
    }
  };

  const fetchDailySummary = async (city: string) => {
    // Check cache first
    const cacheKey = `summary:${city}`;
    const cachedSummary = cache.get<DailySummaryType>(cacheKey);
    if (cachedSummary) {
      setDailySummary(cachedSummary);
      return;
    }

    try {
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/summary/${city}`,
        { headers }
      );
      if (!response.ok) {
        throw new Error("Failed to fetch daily summary");
      }
      const data = await response.json();
      setDailySummary(data);

      // Cache the summary
      cache.set(cacheKey, data, CacheTTL.SUMMARY);
    } catch (error) {
      console.error("Error fetching daily summary:", error);
    }
  };

  const fetchActiveCities = async () => {
    // Prevent duplicate requests while one is in-flight
    if (isFetchingCities) {
      console.log("⏳ Cities fetch already in progress, skipping...");
      return;
    }

    // Clear guest cities immediately when fetching authenticated cities
    setCities([]);

    // Check cache first
    const cacheKey = `cities:active:${user?.id || "guest"}`;
    const cachedCities = cache.get<City[]>(cacheKey);
    if (cachedCities) {
      setCities(cachedCities);
      setIsLoading(false);
      return;
    }

    setIsFetchingCities(true);
    try {
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/active`,
        { headers }
      );

      if (response.status === 429) {
        const retryAfter = response.headers.get("Retry-After");
        const waitTime = retryAfter ? `${retryAfter} seconds` : "15 minutes";
        toast({
          title: "Rate Limit Reached",
          description: `Too many requests. Please wait ${waitTime} before trying again. Logging you out...`,
          variant: "destructive",
        });
        setTimeout(() => {
          logout();
        }, 3000); // Wait 3 seconds before logging out
        return;
      }

      if (!response.ok) throw new Error("Failed to fetch cities");
      const data = await response.json();
      setCities(data);

      // Cache cities list
      cache.set(cacheKey, data, CacheTTL.CITIES);

      // Refresh user info to update cityCount
      if (isAuthenticated) {
        await refreshUser();
      }

      // Stop initial loading - weather fetch will manage its own loading state
      // This ensures we don't get stuck on loading screen
      setIsLoading(false);
    } catch (error) {
      console.error("Error fetching cities:", error);
      setError("Failed to fetch cities from server");
      setIsLoading(false);
    } finally {
      setIsFetchingCities(false);
    }
  };

  const fetchOtherCitiesData = async () => {
    setIsSidebarLoading(true);
    let rateLimitDetected = false;
    let retryAfterTime = "";

    try {
      const activeCityNames = cities.map((c) => c.name);
      if (activeCityNames.length === 0) {
        setOtherCitiesData([]);
        setIsSidebarLoading(false);
        return;
      }
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      // Throttle requests to avoid overwhelming server - 3 at a time with 200ms delay
      // Faster than before for better UX
      const results: WeatherData[] = [];
      const batchSize = 3; // Increased back to 3 for faster loading

      for (let i = 0; i < activeCityNames.length; i += batchSize) {
        const batch = activeCityNames.slice(i, i + batchSize);
        const batchPromises = batch.map((cityName) =>
          fetch(
            `${import.meta.env.VITE_API_BASE_URL}/api/weather/${cityName}`,
            {
              headers,
            }
          )
            .then(async (res) => {
              if (res.status === 429) {
                rateLimitDetected = true;
                const retryAfter = res.headers.get("Retry-After");
                retryAfterTime = retryAfter
                  ? `${retryAfter} seconds`
                  : "15 minutes";
                console.warn(`Rate limited when fetching ${cityName}`);
                return null;
              }
              if (!res.ok) return null;
              return res.json();
            })
            .catch((err) => {
              console.error(`Failed to fetch ${cityName}:`, err);
              return null;
            })
        );
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults.filter((r) => r !== null));

        // Reduced delay between batches from 400ms to 200ms for faster loading
        if (i + batchSize < activeCityNames.length) {
          await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }

      setOtherCitiesData(results);

      // Set error state if rate limit was detected
      if (rateLimitDetected) {
        toast({
          title: "Rate Limit Reached",
          description: `Some cities could not be loaded. Please wait ${retryAfterTime} before trying again. Logging you out...`,
          variant: "destructive",
        });
        setTimeout(() => {
          logout();
        }, 2000); // Wait 3 seconds before logging out
      }
    } catch (error) {
      console.error("Error fetching other cities data:", error);
    } finally {
      setIsSidebarLoading(false);
    }
  };

  const handleLoginPrompt = () => {
    setShowLoginPrompt(true);
  };

  const toggleTemperatureUnit = () => {
    setIsCelsius(!isCelsius);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmp) return;

    const searchCity = tmp.trim();

    // Switch to the searched city (will show toast if not found)
    // Force fetch even when cities list is empty
    setCity(searchCity);
    fetchWeatherData(searchCity, false);
    setTmp("");
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        Loading...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex justify-center items-center h-screen text-red-500">
        {error}
      </div>
    );
  }

  if (!weatherData && cities.length === 0) {
    return (
      <div className="flex flex-col justify-center items-center h-screen gap-4">
        <h2 className="text-xl font-semibold">No Cities Found</h2>
        <p className="text-gray-600">
          Please add cities to start monitoring weather.
        </p>
        <Popover
          open={isCityManagementOpen}
          onOpenChange={setIsCityManagementOpen}
        >
          <PopoverTrigger asChild>
            <Button variant="default">
              <Settings className="h-4 w-4 mr-2" />
              Manage Cities
            </Button>
          </PopoverTrigger>
          <PopoverContent
            className="w-96 p-0"
            onInteractOutside={(e) => e.preventDefault()}
          >
            <CityManagement onCitiesChange={fetchActiveCities} />
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  if (!weatherData) {
    return (
      <div className="flex justify-center items-center h-screen">
        No weather data available
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 bg-gray-100">
      <nav className="flex justify-between items-center mb-4">
        <div>
          <h1 className="text-2xl font-bold">Weather Dashboard</h1>
          {isAuthenticated && user ? (
            <p className="text-sm text-gray-600">
              <User className="inline h-3 w-3 mr-1" />
              {user.name} • {user.cityCount || 0}/{user.cityQuota} cities
            </p>
          ) : (
            <p className="text-sm text-gray-600">
              <span className="inline-flex items-center">
                <span className="text-blue-600 font-medium">Guest Mode</span>
                <span className="mx-2">•</span>
                <span>Limited features available</span>
              </span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <form onSubmit={handleSearch} className="flex mr-4">
            <Input
              name="searchCity"
              type="text"
              placeholder="Search city"
              className="rounded-r-none"
              onChange={(e) => setTmp(e.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              size="icon"
              className="rounded-l-none"
            >
              <Search className="h-4 w-4" />
            </Button>
          </form>
          <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
            <PopoverTrigger asChild>
              {isAuthenticated ? (
                isPopoverOpen ? (
                  <Button
                    variant="outline"
                    onClick={() => setIsPopoverOpen(false)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => setIsPopoverOpen(true)}
                  >
                    Set Alert
                  </Button>
                )
              ) : (
                <Button
                  variant="outline"
                  onClick={handleLoginPrompt}
                  className="text-gray-500"
                >
                  <Lock className="h-4 w-4 mr-2" />
                  Set Alert
                </Button>
              )}
            </PopoverTrigger>
            {isAuthenticated && (
              <PopoverContent
                className="w-auto p-0"
                onInteractOutside={(e) => e.preventDefault()}
              >
                <AlertForm />
              </PopoverContent>
            )}
          </Popover>

          <Popover
            open={isCityManagementOpen}
            onOpenChange={setIsCityManagementOpen}
          >
            <PopoverTrigger asChild>
              {isAuthenticated ? (
                isCityManagementOpen ? (
                  <Button
                    variant="outline"
                    onClick={() => setIsCityManagementOpen(false)}
                    className="ml-2"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => setIsCityManagementOpen(true)}
                    className="ml-2"
                  >
                    <Settings className="h-4 w-4 mr-2" />
                    Manage Cities
                  </Button>
                )
              ) : (
                <Button
                  variant="outline"
                  onClick={handleLoginPrompt}
                  className="text-gray-500 ml-2"
                >
                  <Settings className="h-4 w-4 mr-2" />
                  Manage Cities
                </Button>
              )}
            </PopoverTrigger>
            {isAuthenticated && (
              <PopoverContent
                className="w-96 p-0"
                onInteractOutside={(e) => e.preventDefault()}
              >
                <CityManagement onCitiesChange={fetchActiveCities} />
              </PopoverContent>
            )}
          </Popover>

          {isAuthenticated && user?.role === "admin" && (
            <Button
              variant="outline"
              className="ml-4"
              onClick={() => setShowHealth(!showHealth)}
            >
              Health
            </Button>
          )}

          <Switch checked={isCelsius} onCheckedChange={toggleTemperatureUnit} />
          <span className="ml-2">{isCelsius ? "°C" : "°F"}</span>

          {isAuthenticated ? (
            <Button
              variant="outline"
              onClick={logout}
              className="ml-2"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          ) : (
            <>
              <Button
                variant="default"
                onClick={() => setShowLoginPrompt(true)}
                className="ml-2"
              >
                Login
              </Button>
            </>
          )}
        </div>
      </nav>

      {showHealth && user?.role === "admin" && (
        <HealthCheck
          isAdmin={user?.role === "admin"}
          token={token || undefined}
        />
      )}

      <main className="grid grid-cols-3 gap-4 relative">
        {isRefreshing && (
          <div className="absolute inset-0 bg-white bg-opacity-60 flex items-center justify-center z-10 rounded-lg">
            <div className="text-gray-600">Loading...</div>
          </div>
        )}
        <Card className="col-span-2">
          <CardHeader>
            <CardTitle>
              Forecast in {weatherData.name}, {weatherData.sys.country}
            </CardTitle>
            <p>
              {moment
                .unix(Math.floor(Date.now() / 1000))
                .utcOffset(weatherData.timezone / 60)
                .format("YYYY-MM-DD h:mm A")}
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-4 mb-4">
              <CurrentWeather weatherData={weatherData} isCelsius={isCelsius} />
              <WeatherDetails weatherData={weatherData} />
              <Card className="col-span-1 bg-purple-100">
                <CardContent className="p-4">
                  <div className="mb-4">
                    <div className="flex items-center mb-2">
                      <span>Sunrise</span>
                    </div>
                    <div className="text-xl font-semibold">
                      {moment
                        .unix(weatherData.sys.sunrise)
                        .utcOffset(weatherData.timezone / 60)
                        .format("h:mm A")}
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center mb-2">
                      <span>Sunset</span>
                    </div>
                    <div className="text-xl font-semibold">
                      {moment
                        .unix(weatherData.sys.sunset)
                        .utcOffset(weatherData.timezone / 60)
                        .format("h:mm A")}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
            {dailySummary ? (
              <DailySummary dailySummary={dailySummary} isCelsius={isCelsius} />
            ) : (
              "No summary for this city"
            )}
          </CardContent>
        </Card>
        <OtherCities
          otherCitiesData={otherCitiesData}
          isCelsius={isCelsius}
          setCity={setCity}
          isLoading={isSidebarLoading}
        />
      </main>
      {isAuthenticated && (
        <WeatherVisualization city={city} isCelsius={isCelsius} />
      )}

      {/* Login Prompt Dialog */}
      {showLoginPrompt && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <AuthPage onClose={() => setShowLoginPrompt(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
