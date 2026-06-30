/**
 * SkyFlow Weather Dashboard - Core JavaScript Controller
 * Powered by Open-Meteo APIs (Geocoding & Forecasts)
 */

// --- Constants & Configuration ---
const GEO_API_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_API_URL = 'https://api.open-meteo.com/v1/forecast';
const DEBOUNCE_DELAY = 350; // ms for search inputs
const MAX_RECENT_SEARCHES = 4;

// --- State Management ---
const state = {
  activeSearchQuery: '',
  recentSearches: JSON.parse(localStorage.getItem('recent_searches')) || ['London', 'Tokyo', 'New York', 'Paris'],
  currentLocation: null, // { name, country, lat, lon }
  weatherData: null,
  debounceTimer: null
};

// --- DOM Reference Selectors ---
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const suggestionsDropdown = document.getElementById('suggestions-dropdown');
const recentChipsContainer = document.getElementById('recent-chips');
const notificationBanner = document.getElementById('notification-banner');
const notificationMessage = document.getElementById('notification-message');
const closeNotificationBtn = document.getElementById('close-notification');

// Dashboard panels for skeleton loading toggling
const dashboardMain = document.getElementById('dashboard-main');
const currentWeatherPanel = document.getElementById('current-weather');
const detailsPanel = document.querySelector('.details-grid');
const hourlyContainer = document.getElementById('hourly-container');
const weeklyContainer = document.getElementById('weekly-container');
const skeletonLoader = document.querySelector('.skeleton-loader');

// --- WMO Weather Code Mappings ---
const weatherCodeMap = {
  0: { label: 'Clear Sky', icon: 'sun', iconNight: 'moon', theme: 'clear' },
  1: { label: 'Mainly Clear', icon: 'cloud-sun', iconNight: 'cloud-moon', theme: 'clear' },
  2: { label: 'Partly Cloudy', icon: 'cloud-sun', iconNight: 'cloud-moon', theme: 'cloudy' },
  3: { label: 'Overcast', icon: 'cloud', iconNight: 'cloud', theme: 'cloudy' },
  45: { label: 'Foggy', icon: 'cloud-fog', iconNight: 'cloud-fog', theme: 'cloudy' },
  48: { label: 'Depositing Rime Fog', icon: 'cloud-fog', iconNight: 'cloud-fog', theme: 'cloudy' },
  51: { label: 'Light Drizzle', icon: 'cloud-drizzle', iconNight: 'cloud-drizzle', theme: 'rainy' },
  53: { label: 'Moderate Drizzle', icon: 'cloud-drizzle', iconNight: 'cloud-drizzle', theme: 'rainy' },
  55: { label: 'Dense Drizzle', icon: 'cloud-drizzle', iconNight: 'cloud-drizzle', theme: 'rainy' },
  56: { label: 'Light Freezing Drizzle', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  57: { label: 'Dense Freezing Drizzle', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  61: { label: 'Slight Rain', icon: 'cloud-rain', iconNight: 'cloud-rain', theme: 'rainy' },
  63: { label: 'Moderate Rain', icon: 'cloud-rain', iconNight: 'cloud-rain', theme: 'rainy' },
  65: { label: 'Heavy Rain', icon: 'cloud-rain', iconNight: 'cloud-rain', theme: 'rainy' },
  66: { label: 'Light Freezing Rain', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  67: { label: 'Heavy Freezing Rain', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  71: { label: 'Slight Snowfall', icon: 'snowflake', iconNight: 'snowflake', theme: 'snowy' },
  73: { label: 'Moderate Snowfall', icon: 'snowflake', iconNight: 'snowflake', theme: 'snowy' },
  75: { label: 'Heavy Snowfall', icon: 'snowflake', iconNight: 'snowflake', theme: 'snowy' },
  77: { label: 'Snow Grains', icon: 'snowflake', iconNight: 'snowflake', theme: 'snowy' },
  80: { label: 'Slight Rain Showers', icon: 'cloud-rain', iconNight: 'cloud-rain', theme: 'rainy' },
  81: { label: 'Moderate Rain Showers', icon: 'cloud-rain', iconNight: 'cloud-rain', theme: 'rainy' },
  82: { label: 'Violent Rain Showers', icon: 'cloud-lightning', iconNight: 'cloud-lightning', theme: 'stormy' },
  85: { label: 'Slight Snow Showers', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  86: { label: 'Heavy Snow Showers', icon: 'cloud-snow', iconNight: 'cloud-snow', theme: 'snowy' },
  95: { label: 'Thunderstorm', icon: 'cloud-lightning', iconNight: 'cloud-lightning', theme: 'stormy' },
  96: { label: 'Thunderstorm with Hail', icon: 'cloud-lightning', iconNight: 'cloud-lightning', theme: 'stormy' },
  99: { label: 'Severe Thunderstorm with Hail', icon: 'cloud-lightning', iconNight: 'cloud-lightning', theme: 'stormy' }
};

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
  renderRecentSearches();
  setupEventListeners();
  
  // Load default city on startup (last searched or London)
  const startupCity = state.recentSearches[0] || 'London';
  fetchWeatherForCity(startupCity);
});

// --- Event Listeners Setup ---
function setupEventListeners() {
  // Clear search input trigger
  searchInput.addEventListener('input', (e) => {
    const value = e.target.value.trim();
    toggleClearButton(value.length > 0);
    
    // Trigger autocomplete suggestions
    if (value.length >= 2) {
      debounce(async () => {
        await getSuggestions(value);
      }, DEBOUNCE_DELAY)();
    } else {
      hideSuggestions();
    }
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchInput.focus();
    toggleClearButton(false);
    hideSuggestions();
  });

  // Search submission trigger
  searchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) return;

    hideSuggestions();
    await fetchWeatherForCity(query);
  });

  // Close notification banner
  closeNotificationBtn.addEventListener('click', hideNotification);

  // Close dropdown on click outside
  document.addEventListener('click', (e) => {
    if (!searchForm.contains(e.target)) {
      hideSuggestions();
    }
  });
}

// --- Debounce Utility ---
function debounce(func, delay) {
  return function(...args) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(() => func.apply(this, args), delay);
  };
}

// --- UI Actions & State Modifiers ---
function toggleClearButton(visible) {
  if (visible) {
    clearSearchBtn.classList.remove('hidden');
  } else {
    clearSearchBtn.classList.add('hidden');
  }
}

function showNotification(message) {
  notificationMessage.textContent = message;
  notificationBanner.classList.remove('hidden');
  // Auto hide error banner after 6 seconds
  setTimeout(hideNotification, 6000);
}

function hideNotification() {
  notificationBanner.classList.add('hidden');
}

function showLoader() {
  skeletonLoader.classList.remove('hidden');
  currentWeatherPanel.classList.add('loading-opacity');
  detailsPanel.classList.add('loading-opacity');
  hourlyContainer.classList.add('loading-opacity');
  weeklyContainer.classList.add('loading-opacity');
}

function hideLoader() {
  skeletonLoader.classList.add('hidden');
  currentWeatherPanel.classList.remove('loading-opacity');
  detailsPanel.classList.remove('loading-opacity');
  hourlyContainer.classList.remove('loading-opacity');
  weeklyContainer.classList.remove('loading-opacity');
}

// --- Autocomplete Suggestions Section ---
async function getSuggestions(query) {
  try {
    const response = await fetch(`${GEO_API_URL}?name=${encodeURIComponent(query)}&count=5&language=en&format=json`);
    
    if (!response.ok) {
      throw new Error(`Suggestions API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (data.results && data.results.length > 0) {
      renderSuggestions(data.results);
    } else {
      hideSuggestions();
    }
  } catch (error) {
    console.error('Failed fetching search suggestions:', error);
    hideSuggestions();
  }
}

function renderSuggestions(cities) {
  suggestionsDropdown.innerHTML = '';
  suggestionsDropdown.classList.remove('hidden');

  cities.forEach(city => {
    const item = document.createElement('div');
    item.className = 'suggestion-item';
    
    const adminDiv = city.admin1 ? `${city.admin1}, ` : '';
    const fullCountry = `${adminDiv}${city.country}`;
    
    item.innerHTML = `
      <i data-lucide="map-pin"></i>
      <div class="suggestion-text">
        <span class="suggestion-city">${city.name}</span>
        <span class="suggestion-country">${fullCountry}</span>
      </div>
    `;
    
    item.addEventListener('click', async () => {
      searchInput.value = city.name;
      toggleClearButton(true);
      hideSuggestions();
      
      const locData = {
        name: city.name,
        country: city.country_code || city.country,
        lat: city.latitude,
        lon: city.longitude
      };
      
      await loadWeatherForLocation(locData);
    });
    
    suggestionsDropdown.appendChild(item);
  });
  
  // Re-render Lucide Icons for dynamic dropdown content
  lucide.createIcons();
}

function hideSuggestions() {
  suggestionsDropdown.classList.add('hidden');
  suggestionsDropdown.innerHTML = '';
}

// --- Recent Search Persistence ---
function saveToRecentSearches(cityName) {
  let list = state.recentSearches.filter(name => name.toLowerCase() !== cityName.toLowerCase());
  list.unshift(cityName);
  if (list.length > MAX_RECENT_SEARCHES) {
    list = list.slice(0, MAX_RECENT_SEARCHES);
  }
  
  state.recentSearches = list;
  localStorage.setItem('recent_searches', JSON.stringify(list));
  renderRecentSearches();
}

function renderRecentSearches() {
  recentChipsContainer.innerHTML = '';
  state.recentSearches.forEach(city => {
    const chip = document.createElement('button');
    chip.className = 'quick-chip';
    chip.innerHTML = `<i data-lucide="clock"></i><span>${city}</span>`;
    chip.addEventListener('click', () => {
      searchInput.value = city;
      toggleClearButton(true);
      fetchWeatherForCity(city);
    });
    recentChipsContainer.appendChild(chip);
  });
  lucide.createIcons();
}

// --- Asynchronous APIs Handler ---

/**
 * Stage 1: Geocoding Fetch (City name -> Coordinates)
 */
async function fetchWeatherForCity(cityName) {
  showLoader();
  hideNotification();
  
  try {
    const response = await fetch(`${GEO_API_URL}?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`);
    
    if (!response.ok) {
      throw new Error(`Geocoding failed with status: ${response.status}`);
    }
    
    const data = await response.json();
    
    if (!data.results || data.results.length === 0) {
      throw new Error(`Could not find coordinates for city: "${cityName}".`);
    }
    
    const targetCity = data.results[0];
    const locData = {
      name: targetCity.name,
      country: targetCity.country_code || targetCity.country,
      lat: targetCity.latitude,
      lon: targetCity.longitude
    };
    
    await loadWeatherForLocation(locData);
  } catch (error) {
    console.error('Error fetching city details:', error);
    showNotification(error.message || 'Network issue. Check connection.');
    hideLoader();
  }
}

/**
 * Stage 2: Weather Forecast API Fetch (Coordinates -> JSON Metrics)
 */
async function loadWeatherForLocation(locData) {
  showLoader();
  state.currentLocation = locData;
  
  const queryParams = new URLSearchParams({
    latitude: locData.lat,
    longitude: locData.lon,
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'weather_code',
      'cloud_cover',
      'pressure_msl',
      'wind_speed_10m',
      'wind_direction_10m'
    ].join(','),
    hourly: [
      'temperature_2m',
      'weather_code'
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'apparent_temperature_max',
      'apparent_temperature_min',
      'sunrise',
      'sunset',
      'uv_index_max'
    ].join(','),
    timezone: 'auto',
    forecast_days: 7
  });

  try {
    const response = await fetch(`${WEATHER_API_URL}?${queryParams}`);
    
    if (!response.ok) {
      throw new Error(`Weather metrics download failed: code ${response.status}`);
    }
    
    const weatherData = await response.json();
    state.weatherData = weatherData;
    
    // Parse nested responses and render updates
    parseAndRenderWeather();
    
    // Save to recents once load succeeds
    saveToRecentSearches(locData.name);
  } catch (error) {
    console.error('Error fetching weather:', error);
    showNotification('Unable to fetch live meteorological data. Please retry.');
  } finally {
    hideLoader();
  }
}

// --- Data Parsing & UI Rendering ---
function parseAndRenderWeather() {
  const current = state.weatherData.current;
  const hourly = state.weatherData.hourly;
  const daily = state.weatherData.daily;
  
  // 1. Theme Configuration based on Weather Code & Day Cycle
  const wmoConfig = weatherCodeMap[current.weather_code] || { label: 'Unknown', icon: 'help-circle', iconNight: 'help-circle', theme: 'clear' };
  const isDay = current.is_day === 1;
  const targetTheme = `theme-${wmoConfig.theme}-${isDay ? 'day' : 'night'}`;
  
  document.body.className = ''; // clear prior theme classes
  document.body.classList.add(targetTheme);
  
  // 2. Primary Card Render
  document.getElementById('location-name').textContent = state.currentLocation.name;
  document.getElementById('country-code').textContent = state.currentLocation.country;
  
  // Parse Local Time from data
  const rawTime = new Date(current.time);
  const timeFormat = { weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: true };
  document.getElementById('local-time').textContent = rawTime.toLocaleDateString('en-US', timeFormat);
  
  document.getElementById('temp-value').textContent = Math.round(current.temperature_2m);
  document.getElementById('feels-like-temp').textContent = Math.round(current.apparent_temperature);
  document.getElementById('weather-description').textContent = wmoConfig.label;
  
  // Max / Min values from daily list (today is index 0)
  document.getElementById('temp-max').textContent = `${Math.round(daily.temperature_2m_max[0])}°C`;
  document.getElementById('temp-min').textContent = `${Math.round(daily.temperature_2m_min[0])}°C`;
  
  // Update main dynamic icon
  const largeIconName = isDay ? wmoConfig.icon : wmoConfig.iconNight;
  const mainIconEl = document.getElementById('main-weather-icon');
  mainIconEl.setAttribute('data-lucide', largeIconName);
  
  // Glow style color adjust
  const glowColorMap = {
    clear: isDay ? 'rgba(251, 191, 36, 0.4)' : 'rgba(192, 132, 252, 0.3)',
    cloudy: 'rgba(148, 163, 184, 0.3)',
    rainy: 'rgba(96, 165, 250, 0.4)',
    snowy: 'rgba(165, 243, 252, 0.4)',
    stormy: 'rgba(168, 85, 247, 0.4)'
  };
  document.getElementById('weather-glow').style.background = glowColorMap[wmoConfig.theme] || 'var(--accent-color)';

  // 3. Meteorological Detail Grid Render
  // Humidity
  document.getElementById('val-humidity').textContent = `${current.relative_humidity_2m}%`;
  document.getElementById('bar-humidity').style.width = `${current.relative_humidity_2m}%`;
  
  let humidityDesc = 'Dry atmosphere';
  if (current.relative_humidity_2m >= 30 && current.relative_humidity_2m <= 60) humidityDesc = 'Comfortable moisture levels';
  else if (current.relative_humidity_2m > 60) humidityDesc = 'High humidity saturation';
  document.getElementById('desc-humidity').textContent = humidityDesc;

  // Wind speed & direction
  const windSpd = Math.round(current.wind_speed_10m);
  document.getElementById('val-wind').textContent = `${windSpd} km/h`;
  const compassDir = getCompassDirection(current.wind_direction_10m);
  document.getElementById('val-wind-direction').textContent = `${compassDir} (${current.wind_direction_10m}°)`;
  
  // Rotate wind direction icon arrow
  // Adding 180deg because arrow point upwards by default
  const rotateDeg = current.wind_direction_10m - 180;
  document.getElementById('wind-dir-arrow').style.transform = `rotate(${rotateDeg}deg)`;

  // UV Index
  const uvIndex = daily.uv_index_max[0];
  document.getElementById('val-uv').textContent = uvIndex.toFixed(1);
  // Max level represented is 12 (extreme) for progress bar percent
  const uvPercent = Math.min((uvIndex / 12) * 100, 100);
  document.getElementById('marker-uv').style.left = `${uvPercent}%`;
  
  let uvDesc = 'Low hazard';
  if (uvIndex >= 3 && uvIndex <= 5) uvDesc = 'Moderate exposure risk';
  else if (uvIndex >= 6 && uvIndex <= 7) uvDesc = 'High exposure risk';
  else if (uvIndex >= 8) uvDesc = 'Very high to extreme danger';
  document.getElementById('desc-uv').textContent = uvDesc;

  // Pressure
  const pressure = Math.round(current.pressure_msl);
  document.getElementById('val-pressure').textContent = `${pressure} hPa`;
  
  let pressureDesc = 'Standard pressure';
  if (pressure > 1013) pressureDesc = 'High pressure system (Stable)';
  else if (pressure < 1009) pressureDesc = 'Low pressure system (Unstable)';
  document.getElementById('desc-pressure').textContent = pressureDesc;

  // Sunrise / Sunset times
  const sunriseRaw = new Date(daily.sunrise[0]);
  const sunsetRaw = new Date(daily.sunset[0]);
  const solarTimeFormat = { hour: '2-digit', minute: '2-digit', hour12: true };
  
  document.getElementById('val-sunrise').textContent = sunriseRaw.toLocaleTimeString('en-US', solarTimeFormat);
  document.getElementById('val-sunset').textContent = sunsetRaw.toLocaleTimeString('en-US', solarTimeFormat);

  // Cloud cover
  document.getElementById('val-cloud').textContent = `${current.cloud_cover}%`;
  document.getElementById('bar-cloud').style.width = `${current.cloud_cover}%`;
  
  let cloudDesc = 'Mainly sunny skies';
  if (current.cloud_cover > 30 && current.cloud_cover <= 70) cloudDesc = 'Partly cloudy sky';
  else if (current.cloud_cover > 70) cloudDesc = 'Fully overcast conditions';
  document.getElementById('desc-cloud').textContent = cloudDesc;

  // 4. Hourly Forecast Grid (24 items, filtering starting from current hour)
  renderHourlyTimeline(hourly, current.time);

  // 5. Weekly Outlook Grid (7 Days)
  renderWeeklyOutlook(daily);

  // Trigger Lucide updates on all freshly rendered elements
  lucide.createIcons();
}

/**
 * Filter hourly points relative to current hour and display them.
 */
function renderHourlyTimeline(hourly, currentHourStr) {
  hourlyContainer.innerHTML = '';
  
  const currentHourDate = new Date(currentHourStr);
  const hourlyData = [];
  
  // Find index of current hour or closest next hour
  let startIndex = 0;
  for (let i = 0; i < hourly.time.length; i++) {
    const itemDate = new Date(hourly.time[i]);
    if (itemDate >= currentHourDate) {
      startIndex = i;
      break;
    }
  }

  // Fetch next 24 hours
  for (let idx = startIndex; idx < startIndex + 24 && idx < hourly.time.length; idx++) {
    const rawTime = new Date(hourly.time[idx]);
    const wmo = weatherCodeMap[hourly.weather_code[idx]] || { label: 'Clear', icon: 'sun', iconNight: 'moon' };
    
    // Detect day or night hour to toggle matching icon
    const hrVal = rawTime.getHours();
    const isDayHour = hrVal >= 6 && hrVal < 18;
    const activeIcon = isDayHour ? wmo.icon : wmo.iconNight;
    
    const formattedHour = rawTime.toLocaleTimeString('en-US', { hour: '2-digit', hour12: true });

    hourlyData.push({
      time: formattedHour,
      temp: Math.round(hourly.temperature_2m[idx]),
      iconName: activeIcon,
      desc: wmo.label
    });
  }

  hourlyData.forEach(item => {
    const hrEl = document.createElement('div');
    hrEl.className = 'hourly-item';
    hrEl.innerHTML = `
      <span class="hourly-time-val">${item.time}</span>
      <i data-lucide="${item.iconName}" class="hourly-icon-val" title="${item.desc}"></i>
      <span class="hourly-temp-val">${item.temp}°</span>
    `;
    hourlyContainer.appendChild(hrEl);
  });
}

/**
 * Draw 7-Day Weekly rows.
 */
function renderWeeklyOutlook(daily) {
  weeklyContainer.innerHTML = '';
  
  for (let i = 0; i < 7; i++) {
    const rawDate = new Date(daily.time[i]);
    const wmo = weatherCodeMap[daily.weather_code[i]] || { label: 'Clear', icon: 'sun', iconNight: 'moon' };
    
    // Day display label (Today or day of week)
    let dayLabel = rawDate.toLocaleDateString('en-US', { weekday: 'long' });
    if (i === 0) dayLabel = 'Today';
    
    const tempMin = Math.round(daily.temperature_2m_min[i]);
    const tempMax = Math.round(daily.temperature_2m_max[i]);
    
    // Custom progress bar calculation relative to daily min/max in this cycle
    // Let's establish a relative scale to draw a nice range bar. 
    // Absolute low of week and high of week defines the track scale.
    const allLows = daily.temperature_2m_min.map(Math.round);
    const allHighs = daily.temperature_2m_max.map(Math.round);
    const absoluteLow = Math.min(...allLows);
    const absoluteHigh = Math.max(...allHighs);
    const rangeSpan = absoluteHigh - absoluteLow || 1;
    
    const leftPercent = ((tempMin - absoluteLow) / rangeSpan) * 100;
    const barWidthPercent = ((tempMax - tempMin) / rangeSpan) * 100;

    const row = document.createElement('div');
    row.className = 'weekly-row';
    row.innerHTML = `
      <span class="weekly-day">${dayLabel}</span>
      <div class="weekly-cond">
        <i data-lucide="${wmo.icon}" class="weekly-icon" title="${wmo.label}"></i>
        <span class="weekly-desc">${wmo.label}</span>
      </div>
      <div class="weekly-temp-range">
        <span class="weekly-temp-low">${tempMin}°</span>
        <div class="range-bar-track">
          <div class="range-bar-fill" style="left: ${leftPercent}%; width: ${barWidthPercent}%;"></div>
        </div>
        <span class="weekly-temp-high">${tempMax}°</span>
      </div>
    `;
    weeklyContainer.appendChild(row);
  }
}

// --- Meteorological Compass Resolver ---
function getCompassDirection(deg) {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round(deg / 22.5) % 16;
  return directions[index];
}
