export interface User {
  id: string;
  email: string;
  name: string;
  cityQuota: number;
  role: "user" | "admin";
  cityCount?: number;
  alertCount?: number;
  lastLogin?: string;
  createdAt?: string;
}

export interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  logout: () => void;
  continueAsGuest: () => void;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
  isGuest: boolean;
  isLoading: boolean;
}

export interface LoginResponse {
  token: string;
  user: User;
  message: string;
}
