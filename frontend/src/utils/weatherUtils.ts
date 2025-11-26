// CITIES array removed - now fetched dynamically from API
// Old hardcoded list kept for reference only:
// ["Hanoi", "Ho Chi Minh City", "Haiphong", "Can Tho", "Bien Hoa", 
//  "Hue", "Nha Trang", "Buon Ma Thuot", "Vung Tau"]

export const convertTemp = (temp: number, isCelsius: boolean): number => {
  return isCelsius ? temp : (temp * 9 / 5) + 32;
};

export const formatTemp = (temp: number, isCelsius: boolean): string => {
  return `${Math.round(convertTemp(temp, isCelsius))}°${isCelsius ? 'C' : 'F'}`;
};
