import { WeatherData } from '../types/weather';
import { formatTemp } from '../utils/weatherUtils';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from './ui/button';

interface OtherCitiesProps {
  otherCitiesData: WeatherData[];
  isCelsius: boolean;
  setCity: (city: string) => void;
  isLoading?: boolean;
}

const WeatherIcon = ({ icon, size }: { icon: string, size: number }) => {
  return <img src={`http://openweathermap.org/img/wn/${icon}@2x.png`} alt="Weather Icon" width={size} height={size} />
};

export const OtherCities: React.FC<OtherCitiesProps> = ({ otherCitiesData, isCelsius, setCity, isLoading = false }) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Forecast in Other Cities</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-8 text-gray-500">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mb-3"></div>
            <p className="text-sm">Loading cities...</p>
          </div>
        ) : otherCitiesData.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <p className="text-sm">No other cities to display</p>
            <p className="text-xs mt-2">Add more cities to see forecasts here</p>
          </div>
        ) : (
          otherCitiesData.map((cityData, index) => (
            <Button key={index} onClick={() => setCity(cityData.name)} variant='outline' size={'lg'} className=' flex justify-between min-w-full min-h-14 mb-5'>
              <div>
                <div className="font-semibold">{cityData.name}</div>
                <div className="text-sm text-gray-500">{cityData.sys.country}</div>
              </div>
              <div className="flex items-center">
                <div className="text-sm text-gray-500 mr-2">{cityData.weather[0].main}</div>
                <WeatherIcon icon={cityData.weather[0].icon} size={50} />
                <span className="ml-2 font-semibold">{formatTemp(cityData.main.temp, isCelsius)}</span>
              </div>
            </Button>
          ))
        )}
      </CardContent>
    </Card>
  );
};
