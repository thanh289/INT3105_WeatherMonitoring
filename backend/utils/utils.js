/**
 * Remove Vietnamese accents/diacritics
 */
const removeVietnameseAccents = (str) => {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove combining diacritical marks
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
};

/**
 * Normalize city name for OpenWeatherMap API
 * - Remove Vietnamese accents
 * - Capitalize first letter of each word
 */
const normalizeCityName = (city) => {
  return removeVietnameseAccents(city)
    .trim()
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
};

const getVietnamDate = () => {
  const todayUTC = new Date();
  todayUTC.setHours(0, 0, 0, 0);
  const ICT_OFFSET = 7 * 60 * 60 * 1000; // 7 hours ahead of UTC
  const todayICT = new Date(todayUTC.getTime() + ICT_OFFSET);
  return todayICT;
};

/**
 * Get Vietnam date as YYYY-MM-DD string for consistent cache keys
 */
const getVietnamDateString = () => {
  const date = getVietnamDate();
  return date.toISOString().split("T")[0]; // Returns "YYYY-MM-DD"
};

module.exports = { getVietnamDate, getVietnamDateString, normalizeCityName };
