import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { City } from "@/types/city";

interface CityManagementProps {
    onCitiesChange?: () => void;
}

export default function CityManagement({ onCitiesChange }: CityManagementProps) {
    const [cities, setCities] = useState<City[]>([]);
    const [newCityName, setNewCityName] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    const fetchCities = useCallback(async () => {
        setIsLoading(true);
        try {
            const response = await fetch(
                `${import.meta.env.VITE_API_BASE_URL}/api/cities`
            );
            if (!response.ok) throw new Error("Failed to fetch cities");
            const data = await response.json();
            setCities(data);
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
    }, [toast]);

    useEffect(() => {
        fetchCities();
    }, [fetchCities]);

    const handleAddCity = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newCityName.trim()) return;

        try {
            // First, validate the city with OpenWeatherMap API
            const validateResponse = await fetch(
                `${import.meta.env.VITE_API_BASE_URL}/api/cities/validate`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name: newCityName }),
                }
            );

            if (!validateResponse.ok) {
                const error = await validateResponse.json();
                throw new Error(error.error || "City not found in OpenWeatherMap API");
            }

            const validationResult = await validateResponse.json();

            // If valid, proceed to add the city
            const response = await fetch(
                `${import.meta.env.VITE_API_BASE_URL}/api/cities`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ name: validationResult.name }),
                }
            );

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to add city");
            }

            const newCity = await response.json();
            setCities([...cities, newCity]);
            setNewCityName("");
            toast({
                title: "Success",
                description: `City "${newCity.name}" added successfully`,
            });
            onCitiesChange?.();
        } catch (error) {
            console.error("Error adding city:", error);
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to add city",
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
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ isActive: !city.isActive }),
                }
            );

            if (!response.ok) throw new Error("Failed to update city");

            const updatedCity = await response.json();
            setCities(cities.map((c) => (c._id === city._id ? updatedCity : c)));
            toast({
                title: "Success",
                description: `City "${city.name}" ${updatedCity.isActive ? "activated" : "deactivated"}`,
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
                }
            );

            if (!response.ok) throw new Error("Failed to delete city");

            setCities(cities.filter((c) => c._id !== city._id));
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
        if (!confirm("Initialize default cities? This only works if no cities exist.")) return;

        try {
            const response = await fetch(
                `${import.meta.env.VITE_API_BASE_URL}/api/cities/initialize`,
                {
                    method: "POST",
                }
            );

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to initialize cities");
            }

            const result = await response.json();
            await fetchCities();
            toast({
                title: "Success",
                description: result.message,
            });
            onCitiesChange?.();
        } catch (error) {
            console.error("Error initializing cities:", error);
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to initialize cities",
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
                    {cities.length === 0 && (
                        <Button onClick={handleInitializeDefault} variant="outline" size="sm">
                            Initialize Default Cities
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent>
                <form onSubmit={handleAddCity} className="flex gap-2 mb-4">
                    <Input
                        type="text"
                        placeholder="Enter city name"
                        value={newCityName}
                        onChange={(e) => setNewCityName(e.target.value)}
                        className="flex-1"
                    />
                    <Button type="submit" size="icon">
                        <Plus className="h-4 w-4" />
                    </Button>
                </form>

                <div className="space-y-2">
                    {cities.length === 0 ? (
                        <p className="text-center text-gray-500 py-4">
                            No cities added yet. Add your first city or initialize default cities.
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

                <div className="mt-4 text-sm text-gray-600">
                    <p>
                        <strong>Active cities:</strong> {cities.filter((c) => c.isActive).length} /{" "}
                        {cities.length}
                    </p>
                    <p className="mt-1 text-xs">
                        Only active cities will be monitored for weather updates every 5 minutes.
                    </p>
                </div>
            </CardContent>
        </Card>
    );
}
