const normalizeCityName = (city) => {
  return city
    .trim()
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const getVietnamDate = () => {
  const todayUTC = new Date();
  todayUTC.setHours(0, 0, 0, 0);
  const ICT_OFFSET = 7 * 60 * 60 * 1000; // 7 hours ahead of UTC
  const todayICT = new Date(todayUTC.getTime() + ICT_OFFSET);
  return todayICT;
};

module.exports = { getVietnamDate, normalizeCityName };