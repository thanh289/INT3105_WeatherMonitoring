import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Power, PowerOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { City } from "@/types/city";
import { cache, CacheTTL } from "@/utils/cache";

interface CityManagementProps {
  onCitiesChange?: () => void;
}

export default function CityManagement({
  onCitiesChange,
}: CityManagementProps) {
  const { token, user } = useAuth();
  const [cities, setCities] = useState<City[]>([]);
  const [newCityName, setNewCityName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchCities = useCallback(async () => {
    if (!token || !user) return;
    setIsLoading(true);

    // Check cache first
    const cacheKey = `cities:all:${user.id}`;
    const cachedCities = cache.get<City[]>(cacheKey);
    if (cachedCities) {
      setCities(cachedCities);
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!response.ok) throw new Error("Failed to fetch cities");
      const data = await response.json();
      setCities(data);

      // Cache the result
      cache.set(cacheKey, data, CacheTTL.CITIES);
    } catch (error) {
      console.error("Error fetching cities:", error);
      toast({
        title: "Error",
        description: "Failed to fetch cities",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  }, [token, user, toast]);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCityName.trim()) return;

    // Check quota
    if (user && cities.length >= user.cityQuota) {
      toast({
        title: "Quota exceeded",
        description: `You can only add ${user.cityQuota} cities. Delete some cities first.`,
        variant: "destructive",
      });
      return;
    }

    try {
      // First, validate the city with OpenWeatherMap API
      const validateResponse = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/validate`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name: newCityName }),
        }
      );

      if (!validateResponse.ok) {
        if (validateResponse.status === 429) {
          const retryAfter = validateResponse.headers.get('Retry-After');
          const waitTime = retryAfter ? `${retryAfter} seconds` : 'a few minutes';
          throw new Error(`Too many requests. Please wait ${waitTime} before adding more cities.`);
        }
        const error = await validateResponse.json();
        throw new Error(error.error || "City not found in OpenWeatherMap API");
      }

      const validationResult = await validateResponse.json();

      // If valid, proceed to add the city
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ name: validationResult.name }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        console.error("Add city error response:", error);
        throw new Error(error.error || "Failed to add city");
      }

      const newCity = await response.json();
      const updatedCities = [...cities, newCity];
      setCities(updatedCities);
      setNewCityName("");

      // Invalidate and update cache
      if (user) {
        const cacheKey = `cities:all:${user.id}`;
        cache.set(cacheKey, updatedCities, CacheTTL.CITIES);
        cache.delete(`cities:active:${user.id}`);
      }

      toast({
        title: "Success",
        description: `City "${newCity.name}" added successfully`,
      });
      onCitiesChange?.();
    } catch (error) {
      console.error("Error adding city:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to add city",
        variant: "destructive",
      });
    }
  };

  const handleToggleActive = async (city: City) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/${city._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isActive: !city.isActive }),
        }
      );

      if (!response.ok) throw new Error("Failed to update city");

      const updatedCity = await response.json();
      const updatedCities = cities.map((c) => (c._id === city._id ? updatedCity : c));
      setCities(updatedCities);

      // Invalidate and update cache
      if (user) {
        const cacheKey = `cities:all:${user.id}`;
        cache.set(cacheKey, updatedCities, CacheTTL.CITIES);
        cache.delete(`cities:active:${user.id}`);
      }

      toast({
        title: "Success",
        description: `City "${city.name}" ${updatedCity.isActive ? "activated" : "deactivated"
          }`,
      });
      onCitiesChange?.();
    } catch (error) {
      console.error("Error updating city:", error);
      toast({
        title: "Error",
        description: "Failed to update city",
        variant: "destructive",
      });
    }
  };

  const handleDeleteCity = async (city: City) => {
    if (!confirm(`Are you sure you want to delete "${city.name}"?`)) return;

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/${city._id}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to delete city");

      const updatedCities = cities.filter((c) => c._id !== city._id);
      setCities(updatedCities);

      // Invalidate and update cache
      if (user) {
        const cacheKey = `cities:all:${user.id}`;
        cache.set(cacheKey, updatedCities, CacheTTL.CITIES);
        cache.delete(`cities:active:${user.id}`);
      }

      toast({
        title: "Success",
        description: `City "${city.name}" deleted successfully`,
      });
      onCitiesChange?.();
    } catch (error) {
      console.error("Error deleting city:", error);
      toast({
        title: "Error",
        description: "Failed to delete city",
        variant: "destructive",
      });
    }
  };

  const handleInitializeDefault = async () => {
    if (
      !confirm("Initialize default cities? This only works if no cities exist.")
    )
      return;

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/initialize`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to initialize cities");
      }

      const result = await response.json();
      await fetchCities();

      // Invalidate cache after initialization
      if (user) {
        cache.delete(`cities:all:${user.id}`);
        cache.delete(`cities:active:${user.id}`);
      }

      toast({
        title: "Success",
        description: result.message,
      });
      onCitiesChange?.();
    } catch (error) {
      console.error("Error initializing cities:", error);
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : "Failed to initialize cities",
        variant: "destructive",
      });
    }
  };

  if (isLoading) {
    return <div className="flex justify-center p-4">Loading cities...</div>;
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle>City Management</CardTitle>
          <div className="text-sm text-gray-500">
            {cities.length} / {user?.cityQuota || 20} cities
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {cities.length === 0 && (
          <div className="mb-4 p-4 bg-blue-50 rounded-lg border border-blue-200">
            <p className="text-sm text-blue-800 mb-3">
              👋 Get started quickly with popular cities or add your own!
            </p>
            <Button
              onClick={handleInitializeDefault}
              variant="default"
              size="sm"
              className="w-full"
            >
              Initialize Default Cities (9 cities)
            </Button>
          </div>
        )}

        <form onSubmit={handleAddCity} className="flex gap-2 mb-4">
          <Input
            type="text"
            placeholder="Enter city name (e.g., Paris, Tokyo)"
            value={newCityName}
            onChange={(e) => setNewCityName(e.target.value)}
            className="flex-1"
          />
          <Button
            type="submit"
            size="icon"
            disabled={cities.length >= (user?.cityQuota || 20)}
            title={cities.length >= (user?.cityQuota || 20) ? "City quota reached" : "Add city"}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </form>

        <div className="space-y-2">
          {cities.length === 0 ? (
            <p className="text-center text-gray-400 py-6 text-sm">
              No cities yet. Start by adding a city above ☝️
            </p>
          ) : (
            cities.map((city) => (
              <div
                key={city._id}
                className={`flex items-center justify-between p-3 rounded-lg border ${city.isActive ? "bg-white" : "bg-gray-100"
                  }`}
              >
                <span className={city.isActive ? "" : "text-gray-500"}>
                  {city.name}
                </span>
                <div className="flex gap-2">
                  <Button
                    onClick={() => handleToggleActive(city)}
                    variant="outline"
                    size="icon"
                    title={city.isActive ? "Deactivate" : "Activate"}
                  >
                    {city.isActive ? (
                      <Power className="h-4 w-4 text-green-600" />
                    ) : (
                      <PowerOff className="h-4 w-4 text-gray-400" />
                    )}
                  </Button>
                  <Button
                    onClick={() => handleDeleteCity(city)}
                    variant="outline"
                    size="icon"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4 text-red-600" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
          <p className="font-medium mb-1">
            <strong>Active cities:</strong>{" "}
            {cities.filter((c) => c.isActive).length} / {cities.length}
          </p>
          <p className="text-xs text-gray-500">
            💡 Only active cities are monitored and appear in the sidebar. Toggle the power button to activate/deactivate cities.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
