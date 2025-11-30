import { useState, useEffect, useRef } from "react";
import { Search, X, Settings, LogOut, User, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { CurrentWeather } from "./CurrentWeather";
import { WeatherDetails } from "./WeatherDetails";
import { DailySummary as DailySummaryComponent } from "./DailySummary";
import { OtherCities } from "./OtherCities";
import { WeatherVisualization } from "./Visualization";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import AlertForm from "./AlertForm";
import HealthCheck from "./HealthCheck";
import CityManagement from "./CityManagement";
import AuthPage from "./AuthPage";

import moment from "moment";
import { City } from "@/types/city";
import { WeatherData, DailySummary as DailySummaryType } from "@/types/weather";
import { cache, CacheTTL } from "@/utils/cache";

export default function WeatherDashboard() {
  const { user, token, logout, isAuthenticated, isGuest } = useAuth();
  const [city, setCity] = useState("Hanoi");
  const [tmp, setTmp] = useState("");
  const [isCelsius, setIsCelsius] = useState(true);
  const [weatherData, setWeatherData] = useState<WeatherData>();
  const [dailySummary, setDailySummary] = useState<DailySummaryType | null>(null);
  const [otherCitiesData, setOtherCitiesData] = useState<WeatherData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingSidebar, setIsLoadingSidebar] = useState(false);
  const [error, setError] = useState("");
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [isCityManagementOpen, setIsCityManagementOpen] = useState(false);
  const [cities, setCities] = useState<City[]>([]);
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const previousCitiesRef = useRef<City[]>([]);
  const inFlightRequestsRef = useRef<Map<string, Promise<WeatherData>>>(new Map());

  useEffect(() => {
    // Reset state when auth changes
    setWeatherData(undefined);
    setDailySummary(null);
    setOtherCitiesData([]);
    setCities([]);
    setError("");
    setIsLoading(true);

    if (isAuthenticated && token) {
      fetchActiveCities();
    } else if (isGuest) {
      fetchGuestCities();
      // Hide health check when logged out
      setShowHealth(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, isAuthenticated, isGuest]);

  useEffect(() => {
    if (cities.length > 0) {
      // Clear previous debounce timer
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      // Check if we already have this city's data in sidebar
      const cachedCityData = otherCitiesData.find(c => c.name === city);
      if (cachedCityData) {
        // Reuse existing data from sidebar - no API call needed!
        setWeatherData(cachedCityData);
        fetchDailySummary(city);
        return;
      }

      // debound
      debounceTimerRef.current = setTimeout(() => {
        const isFirstLoad = weatherData === undefined;
        fetchWeatherData(city, isFirstLoad);
      }, 300);

      return () => {
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, cities, otherCitiesData]);

  // Fetch other cities data only when cities list changes, not on every city switch
  useEffect(() => {
    if (cities.length > 0) {
      const initialFetchTimeout = setTimeout(() => {
        fetchOtherCitiesData();
      }, 300);

      const intervalId = setInterval(() => {
        fetchOtherCitiesData();
      }, 5 * 60 * 1000);

      return () => {
        clearTimeout(initialFetchTimeout);
        clearInterval(intervalId);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cities]);

  const fetchGuestCities = async () => {
    try {
      // Check cache first
      const cacheKey = 'cities:guest';
      const cachedCities = cache.get<City[]>(cacheKey);
      if (cachedCities) {
        console.log('Using cached guest cities');
        setCities(cachedCities);
        setIsLoading(false);
        return;
      }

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
      setCities([
        { name: "Hanoi", isActive: true },
        { name: "Ho Chi Minh City", isActive: true },
        { name: "Chicago", isActive: true },
        { name: "New York", isActive: true },
        { name: "London", isActive: true },
        { name: "Tokyo", isActive: true },
      ]);
      setIsLoading(false);
    }
  };

  const fetchWeatherData = async (city: string, isInitialLoad = false) => {
    // Request deduplication - check if request is already in-flight
    const requestKey = `weather:${city}`;
    if (inFlightRequestsRef.current.has(requestKey)) {
      console.log(`Reusing in-flight request for ${city}`);
      try {
        const data = await inFlightRequestsRef.current.get(requestKey);
        setWeatherData(data);
        return;
      } catch {
        // If in-flight request fails, continue to make new request
        inFlightRequestsRef.current.delete(requestKey);
      }
    }

    // Cancel previous request if exists
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    // Create new AbortController for this request
    abortControllerRef.current = new AbortController();

    // Check cache first
    const cacheKey = `weather:${city}`;
    const cachedWeather = cache.get<WeatherData>(cacheKey);
    if (cachedWeather) {
      console.log(`Using cached weather data for ${city}`);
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

    // Create and track the request promise
    const requestPromise = (async () => {
      try {
        const headers: HeadersInit = {};
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/weather/${city}`,
          { headers, signal: abortControllerRef.current!.signal }
        );

        if (!response.ok) {
          if (response.status === 404) {
            throw new Error(
              "City not found. Please check the city name and try again."
            );
          }
          if (response.status === 429) {
            const retryAfter = response.headers.get('Retry-After');
            const waitTime = retryAfter ? `${retryAfter} seconds` : 'a few minutes';
            throw new Error(`Too many requests. Please wait ${waitTime} before trying again.`);
          }
          if (response.status === 503) {
            throw new Error('Service temporarily unavailable. The system may be experiencing high load.');
          }
          throw new Error("Failed to fetch weather data");
        }
        const data = await response.json();
        setWeatherData(data);

        // Cache the weather data
        cache.set(cacheKey, data, CacheTTL.WEATHER);

        fetchDailySummary(city);
        return data;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          throw error;
        }
        if (error instanceof Error) {
          setError(error.message);
        } else {
          setError("Failed to fetch weather data. Please try again.");
        }
        console.error("Error fetching weather data:", error);
        throw error;
      } finally {
        if (isInitialLoad) {
          setIsLoading(false);
        } else {
          setIsRefreshing(false);
        }
        // Clean up in-flight request
        inFlightRequestsRef.current.delete(requestKey);
      }
    })();

    // Store the in-flight request
    inFlightRequestsRef.current.set(requestKey, requestPromise);

    try {
      await requestPromise;
    } catch {
      // Error already handled in inner try-catch
    }
  };

  const fetchDailySummary = async (city: string) => {
    try {
      // Check cache first
      const cacheKey = `summary:${city}`;
      const cachedSummary = cache.get<DailySummaryType>(cacheKey);
      if (cachedSummary) {
        console.log(`Using cached summary for ${city}`);
        setDailySummary(cachedSummary);
        return;
      }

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
    try {
      // Check cache first
      const cacheKey = `cities:active:${user?.id || 'guest'}`;
      const cachedCities = cache.get<City[]>(cacheKey);
      if (cachedCities) {
        console.log('Using cached cities list');
        setCities(cachedCities);
        setIsLoading(false);
        return;
      }

      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/active`,
        { headers }
      );
      if (!response.ok) throw new Error("Failed to fetch cities");
      const data = await response.json();
      setCities(data);

      // Cache cities list
      cache.set(cacheKey, data, CacheTTL.CITIES);

      setIsLoading(false);
    } catch (error) {
      console.error("Error fetching cities:", error);
      setError("Failed to fetch cities from server");
      setIsLoading(false);
    }
  };

  const fetchOtherCitiesData = async () => {
    try {
      const activeCityNames = cities.map((c) => c.name);
      if (activeCityNames.length === 0) {
        setOtherCitiesData([]);
        previousCitiesRef.current = [];
        return;
      }

      // Incremental update - only fetch new/changed cities
      const previousCityNames = previousCitiesRef.current.map(c => c.name);
      const newCities = activeCityNames.filter(name => !previousCityNames.includes(name));
      const removedCities = previousCityNames.filter(name => !activeCityNames.includes(name));

      // If cities were only removed, just filter existing data
      if (newCities.length === 0 && removedCities.length > 0) {
        setOtherCitiesData(prev => prev.filter(data => activeCityNames.includes(data.name)));
        previousCitiesRef.current = cities;
        return;
      }

      // If no changes, skip fetch
      if (newCities.length === 0 && removedCities.length === 0) {
        return;
      }

      setIsLoadingSidebar(true);
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      // Only fetch NEW cities
      const citiesToFetch = newCities.length > 0 ? newCities : activeCityNames;
      const results: WeatherData[] = [];
      const batchSize = 10; // Increase batch size since we have 100/10min limit

      for (let i = 0; i < citiesToFetch.length; i += batchSize) {
        const batch = citiesToFetch.slice(i, i + batchSize);
        const batchPromises = batch.map((cityName) =>
          fetch(`${import.meta.env.VITE_API_BASE_URL}/api/weather/${cityName}`, {
            headers,
          })
            .then(async (res) => {
              if (res.status === 429) {
                console.warn(`Rate limited when fetching ${cityName}`);
                return null;
              }
              if (!res.ok) return null;
              return res.json();
            })
            .catch(err => {
              console.error(`Failed to fetch ${cityName}:`, err);
              return null;
            })
        );
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults.filter(r => r !== null));
      }

      // Merge new results with existing data
      if (newCities.length > 0) {
        setOtherCitiesData(prev => {
          // Remove cities that are no longer active
          const filteredPrev = prev.filter(data => activeCityNames.includes(data.name));
          // Add new city data
          return [...filteredPrev, ...results];
        });
      } else {
        setOtherCitiesData(results);
      }

      previousCitiesRef.current = cities;
    } catch (error) {
      console.error("Error fetching other cities data:", error);
    } finally {
      setIsLoadingSidebar(false);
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

    // Just switch to the searched city (view only, no auto-add)
    setCity(searchCity);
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
      <div className="flex flex-col justify-center items-center h-screen gap-4 bg-gray-50">
        <div className="text-center max-w-md p-8 bg-white rounded-lg shadow-lg">
          <div className="text-6xl mb-4">🌤️</div>
          <h2 className="text-2xl font-bold mb-2">Welcome to Weather Dashboard!</h2>
          <p className="text-gray-600 mb-6">
            Get started by adding cities you want to track. You can add up to {user?.cityQuota || 20} cities.
          </p>
          <Popover
            open={isCityManagementOpen}
            onOpenChange={setIsCityManagementOpen}
          >
            <PopoverTrigger asChild>
              <Button variant="default" size="lg">
                <Settings className="h-4 w-4 mr-2" />
                Add Your First City
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-96 p-0"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <CityManagement onCitiesChange={fetchActiveCities} />
            </PopoverContent>
          </Popover>
          <p className="text-sm text-gray-500 mt-4">
            Click "Initialize Default Cities" for quick setup with popular cities
          </p>
        </div>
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

          {isAuthenticated && user?.role === 'admin' && (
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

      {showHealth && user?.role === 'admin' && (
        <HealthCheck isAdmin={user?.role === 'admin'} token={token || undefined} />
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
              <DailySummaryComponent dailySummary={dailySummary} isCelsius={isCelsius} />
            ) : (
              "No summary for this city"
            )}
          </CardContent>
        </Card>
        <OtherCities
          otherCitiesData={otherCitiesData}
          isCelsius={isCelsius}
          setCity={setCity}
          isLoading={isLoadingSidebar}
        />
      </main>
      {isAuthenticated && <WeatherVisualization city={city} isCelsius={isCelsius} />}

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
