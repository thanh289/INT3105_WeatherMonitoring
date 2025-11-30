import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { City } from "@/types/city";

export default function AlertForm() {
  const { token, user } = useAuth();
  const [city, setCity] = useState("");
  const [threshold, setThreshold] = useState("");
  const [email, setEmail] = useState("");
  const [cities, setCities] = useState<City[]>([]);
  const [isLoadingCities, setIsLoadingCities] = useState(true);

  const { toast } = useToast();

  // Set default email from user
  useEffect(() => {
    if (user?.email) {
      setEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    fetchActiveCities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchActiveCities = async () => {
    setIsLoadingCities(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/cities/active`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        const waitTime = retryAfter ? `${retryAfter} seconds` : 'a moment';
        throw new Error(`Too many requests. Please wait ${waitTime}.`);
      }
      if (!response.ok) throw new Error("Failed to fetch cities");
      const data = await response.json();
      setCities(data);
    } catch (error) {
      console.error("Error fetching cities:", error);
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to load cities",
        variant: "destructive",
      });
    } finally {
      setIsLoadingCities(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/setAlert`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            city,
            threshold: parseFloat(threshold),
            email,
          }),
        }
      );

      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        const waitTime = retryAfter ? `${retryAfter} seconds` : '1 hour';
        throw new Error(`Alert limit reached. Please wait ${waitTime} before setting more alerts.`);
      }

      if (response.ok) {
        toast({
          title: "Alert set successfully",
          description: `You will be notified when the temperature in ${city} exceeds ${threshold}°C.`,
        });
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || data.message || "Failed to set alert");
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to set alert. Please try again.",
        variant: "destructive",
      });
      console.log(error);
    }
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader>
        <CardTitle>Set Weather Alert</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="city" className="text-sm font-medium">
              City
            </label>
            <Select
              onValueChange={setCity}
              required
              disabled={isLoadingCities || cities.length === 0}
            >
              <SelectTrigger id="city">
                <SelectValue
                  placeholder={
                    isLoadingCities
                      ? "Loading cities..."
                      : cities.length === 0
                        ? "No cities available"
                        : "Select a city"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {cities.map((city) => (
                  <SelectItem key={city._id} value={city.name}>
                    {city.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label htmlFor="threshold" className="text-sm font-medium">
              Temperature Threshold (°C)
            </label>
            <Input
              id="threshold"
              type="number"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              required
              min="0"
              max="50"
              step="0.1"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full">
            Set Alert
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
