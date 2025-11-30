import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { User, AuthContextType, LoginResponse } from "@/types/auth";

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
        setToken(storedToken);
        setUser(JSON.parse(storedUser));

        // Verify token and refresh user data with retry logic
        try {
          await fetchProfile(storedToken);
        } catch (error) {
          // Only clear auth on actual auth errors (401), not on temporary issues
          if (error instanceof Error && error.message.includes('401')) {
            console.log('Token invalid, clearing auth');
            setToken(null);
            setUser(null);
            localStorage.removeItem("token");
            localStorage.removeItem("user");
            setIsGuestMode(true);
            localStorage.setItem("guestMode", "true");
          } else {
            // For network/rate limit errors, keep the token and let user continue
            console.warn('Could not verify token, but keeping session:', error);
          }
        }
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
  };

  const continueAsGuest = () => {
    setIsLoading(false);
    setToken(null);
    setUser(null);
    setIsGuestMode(true);
    localStorage.setItem("guestMode", "true");
  };

  const refreshUser = async () => {
    if (token) {
      try {
        await fetchProfile(token);
      } catch (error) {
        console.error("Failed to refresh user:", error);
      }
    }
  };

  const value: AuthContextType = {
    user,
    token,
    login,
    register,
    logout,
    continueAsGuest,
    refreshUser,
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
