const normalizeCityName = (city) => {
  return city
    .trim()
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

/**
 * Generate a canonical cache key for a city name.
 * - Remove diacritics
 * - Lowercase
 * - Replace non-alphanumeric with underscore
 */
const canonicalCityKey = (city) => {
  if (!city) return "";
  // Remove diacritics using Unicode normalization
  const noDiacritics = city.normalize('NFKD').replace(/\p{M}/gu, '');
  return noDiacritics
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[_]+|[_]+$/g, '');
};

const getVietnamDate = () => {
  const todayUTC = new Date();
  todayUTC.setHours(0, 0, 0, 0);
  const ICT_OFFSET = 7 * 60 * 60 * 1000; // 7 hours ahead of UTC
  const todayICT = new Date(todayUTC.getTime() + ICT_OFFSET);
  return todayICT;
};

module.exports = { getVietnamDate, normalizeCityName, canonicalCityKey };