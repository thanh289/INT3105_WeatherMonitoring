import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { User, AuthContextType, LoginResponse } from "@/types/auth";
import { cache, CacheTTL } from "@/utils/cache";

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGuestMode, setIsGuestMode] = useState(false);

  // Load token from localStorage on mount
  useEffect(() => {
    const loadAuth = async () => {
      const storedToken = localStorage.getItem("token");
      const storedUser = localStorage.getItem("user");
      const guestMode = localStorage.getItem("guestMode");

      if (storedToken && storedUser) {
        const userData = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(userData);

        // Check cache first, then use localStorage
        const cachedProfile = cache.get<User>(`profile:${userData.id}`);
        if (cachedProfile) {
          setUser(cachedProfile);
        }

        // OPTIMIZATION: Skip profile fetch on mount to reduce API calls
        // User data is already in localStorage - only verify token on login
        // If token is invalid, it will fail on first API call and trigger re-login

        // Optional: Uncomment below to verify token in background (non-blocking)
        // fetchProfile(storedToken).catch(error => {
        //   if (error instanceof Error && error.message.includes('401')) {
        //     console.log('Token invalid, clearing auth');
        //     setToken(null);
        //     setUser(null);
        //     localStorage.removeItem("token");
        //     localStorage.removeItem("user");
        //     setIsGuestMode(true);
        //     localStorage.setItem("guestMode", "true");
        //   }
        // });
      } else if (guestMode === "true") {
        setIsGuestMode(true);
      } else {
        setIsGuestMode(true);
        localStorage.setItem("guestMode", "true");
      }
      setIsLoading(false);
    };

    loadAuth();
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const fetchProfile = async (authToken: string, retryCount = 0) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/auth/me`,
        {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
        }
      );

      // Handle rate limiting with retry
      if (response.status === 429 && retryCount < 2) {
        const retryAfter = response.headers.get('Retry-After');
        const waitTime = retryAfter ? parseInt(retryAfter) * 1000 : 2000 * Math.pow(2, retryCount);
        console.log(`Rate limited on profile fetch. Retrying in ${waitTime}ms...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return fetchProfile(authToken, retryCount + 1);
      }

      if (!response.ok) {
        throw new Error("Failed to fetch profile");
      }

      const data = await response.json();
      setUser(data.user);
      localStorage.setItem("user", JSON.stringify(data.user));

      // Cache user profile data
      cache.set(`profile:${data.user.id}`, data.user, CacheTTL.PROFILE);
    } catch (error) {
      // Only clear token on auth errors, not on temporary network issues
      if (error instanceof Error && error.message.includes('401')) {
        throw error;
      }
      // For other errors (network, timeout), just log and rethrow
      console.warn('Profile fetch failed:', error);
      throw error;
    }
  };

  const login = async (email: string, password: string) => {
    const response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL}/api/auth/login`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Login failed");
    }

    const data: LoginResponse = await response.json();
    setToken(data.token);
    setUser(data.user);
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    // Cache user profile data
    cache.set(`profile:${data.user.id}`, data.user, CacheTTL.PROFILE);
  };

  const register = async (email: string, password: string, name?: string) => {
    const response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL}/api/auth/register`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, name }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Registration failed");
    }

    const data: LoginResponse = await response.json();
    setToken(data.token);
    setUser(data.user);

    // Cache user profile data
    cache.set(`profile:${data.user.id}`, data.user, CacheTTL.PROFILE);
    setIsGuestMode(false);
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.removeItem("guestMode");
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setIsGuestMode(true);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.setItem("guestMode", "true");

    // Clear user-specific cache on logout
    const keys = Object.keys(localStorage);
    keys.forEach(key => {
      if (key.startsWith("weather_cache_cities:active:") ||
        key.startsWith("weather_cache_weather:") ||
        key.startsWith("weather_cache_summary:")) {
        localStorage.removeItem(key);
      }
    });
  };

  const continueAsGuest = () => {
    setIsLoading(false);
    setToken(null);
    setUser(null);
    setIsGuestMode(true);
    localStorage.setItem("guestMode", "true");
  };

  const value: AuthContextType = {
    user,
    token,
    login,
    register,
    logout,
    continueAsGuest,
    isAuthenticated: !!token && !!user,
    isGuest: isGuestMode,
    isLoading,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
