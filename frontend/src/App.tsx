import WeatherDashboard from "./components/WeatherDashboard";
import AuthPage from "./components/AuthPage";
import { Toaster } from "./components/ui/toaster";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { Button } from "./components/ui/button";

function AppContent() {
  const { isAuthenticated, isLoading, isGuest, continueAsGuest } = useAuth();

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-xl">Loading...</div>
      </div>
    );
  }

  // Show auth page with guest option for new users
  if (!isAuthenticated && !isGuest) {
    return (
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <AuthPage />
        </div>
        <div className="p-4 bg-gray-50 border-t">
          <div className="max-w-md mx-auto text-center">
            <p className="text-sm text-gray-600 mb-3">
              Or continue without an account to explore basic features
            </p>
            <Button
              variant="outline"
              onClick={continueAsGuest}
              className="w-full"
            >
              Continue as Guest
            </Button>
            <p className="text-xs text-gray-500 mt-2">
              Guest mode allows viewing weather data but limits management
              features
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      <Toaster />
      <WeatherDashboard />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
