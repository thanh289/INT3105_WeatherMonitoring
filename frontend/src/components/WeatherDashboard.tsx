import { useState, useEffect } from "react";
import { Search, X, Settings, LogOut, User } from "lucide-react";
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

import moment from "moment";
import { City } from "@/types/city";
import { WeatherData } from "@/types/weather";

export default function WeatherDashboard() {
  const { user, token, logout } = useAuth();
  const [city, setCity] = useState("Hanoi");
  const [tmp, setTmp] = useState("");
  const [isCelsius, setIsCelsius] = useState(true);
  const [weatherData, setWeatherData] = useState<WeatherData>();
  const [dailySummary, setDailySummary] = useState(null);
  const [otherCitiesData, setOtherCitiesData] = useState<WeatherData[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const [isCityManagementOpen, setIsCityManagementOpen] = useState(false);
  const [cities, setCities] = useState<City[]>([]);

  useEffect(() => {
    if (token) {
      fetchActiveCities();
    }
  }, [token]);

  useEffect(() => {
    // Wait until cities are loaded and user is authenticated
    if (cities.length > 0 && token) {
      fetchWeatherData(city);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, cities, token]);

  const fetchWeatherData = async (city: string) => {
    setIsLoading(true);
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
          throw new Error(
            "City not found. Please check the city name and try again."
          );
        }
        throw new Error("Failed to fetch weather data");
      }
      const data = await response.json();
      setWeatherData(data);

      fetchDailySummary(city);
      if (cities.length > 0) {
        fetchOtherCitiesData();
      }
    } catch (error) {
      if (error instanceof Error) {
        setError(error.message);
      } else {
        setError("Failed to fetch weather data. Please try again.");
      }
      console.error("Error fetching weather data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDailySummary = async (city: string) => {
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
    } catch (error) {
      console.error("Error fetching daily summary:", error);
    }
  };

  const fetchActiveCities = async () => {
    try {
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

      // If no cities found, stop loading
      if (data.length === 0) {
        setIsLoading(false);
      }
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
        return;
      }
      const headers: HeadersInit = {};
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
      const promises = activeCityNames.map((cityName) =>
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/weather/${cityName}`, {
          headers,
        }).then((res) => res.json())
      );
      const data: WeatherData[] = await Promise.all(promises);
      setOtherCitiesData(data);
    } catch (error) {
      console.error("Error fetching other cities data:", error);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tmp) return;

    const searchCity = tmp.trim();

    // Check if city already in user's list
    const cityExists = cities.find(
      (c) => c.name.toLowerCase() === searchCity.toLowerCase()
    );

    if (!cityExists) {
      // City not in list - try to add it first
      try {
        const headers: HeadersInit = {
          "Content-Type": "application/json",
        };
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }

        // Validate city with OpenWeatherMap
        const validateResponse = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/cities/validate`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ name: searchCity }),
          }
        );

        if (!validateResponse.ok) {
          const error = await validateResponse.json();
          setError(error.error || "City not found in OpenWeatherMap API");
          return;
        }

        const validationResult = await validateResponse.json();

        // Add city to user's list
        const addResponse = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/cities`,
          {
            method: "POST",
            headers,
            body: JSON.stringify({ name: validationResult.name }),
          }
        );

        if (!addResponse.ok) {
          const error = await addResponse.json();
          setError(error.error || "Failed to add city");
          return;
        }

        // Refresh cities list
        await fetchActiveCities();

        // Set the new city as current
        setCity(validationResult.name);
        setTmp("");
      } catch (error) {
        console.error("Error adding city:", error);
        setError("Failed to add city. Please try again.");
      }
    } else {
      // City already exists, just switch to it
      setCity(searchCity);
      setTmp("");
    }
  };

  const toggleTemperatureUnit = () => {
    setIsCelsius(!isCelsius);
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
          {user && (
            <p className="text-sm text-gray-600">
              <User className="inline h-3 w-3 mr-1" />
              {user.name} • {user.cityCount || 0}/{user.cityQuota} cities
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
              {isPopoverOpen ? (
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
              )}
            </PopoverTrigger>
            <PopoverContent
              className="w-auto p-0"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <AlertForm />
            </PopoverContent>
          </Popover>

          <Popover
            open={isCityManagementOpen}
            onOpenChange={setIsCityManagementOpen}
          >
            <PopoverTrigger asChild>
              {isCityManagementOpen ? (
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
              )}
            </PopoverTrigger>
            <PopoverContent
              className="w-96 p-0"
              onInteractOutside={(e) => e.preventDefault()}
            >
              <CityManagement onCitiesChange={fetchActiveCities} />
            </PopoverContent>
          </Popover>

          <Button
            variant="outline"
            className="ml-4"
            onClick={() => setShowHealth(!showHealth)}
          >
            Health
          </Button>

          <Switch checked={isCelsius} onCheckedChange={toggleTemperatureUnit} />
          <span className="ml-2">{isCelsius ? "°C" : "°F"}</span>

          <Button
            variant="outline"
            onClick={logout}
            className="ml-2"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </nav>

      {showHealth && <HealthCheck />}

      <main className="grid grid-cols-3 gap-4">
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
        />
      </main>
      <WeatherVisualization city={city} isCelsius={isCelsius} />
    </div>
  );
}
