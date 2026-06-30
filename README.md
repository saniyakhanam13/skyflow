# SkyFlow 🌤️

### Real-Time Weather Intelligence & Analytics

SkyFlow is a premium, client-side Weather Dashboard designed with modern web aesthetics. Built entirely with Vanilla HTML5, Vanilla CSS3, and ES6+ JavaScript, it leverages asynchronous JavaScript (`async/await` and the Fetch API) to download, parse, and render live weather forecasts dynamically using the public **Open-Meteo APIs**.

---

## ✨ Core Features

*   **Asynchronous Weather Search**: Debounced city autocomplete suggestions powered by the Geocoding API.
*   **Dynamic Theme Atmospheres**: The dashboard background and ambient lighting dynamically shift (e.g., Clear Day, Cloudy, Rainy, Snowy, Stormy, Night Mode) matching the WMO weather condition code of the searched location.
*   **Meteorological Grid**: Real-time metrics including relative humidity, wind velocity with compass direction arrow, UV index, cloud cover, atmospheric pressure, and solar schedules (sunrise/sunset).
*   **24-Hour Horizon**: Chronological timeline displaying the next 24 hours of local forecast changes.
*   **7-Day Outlook**: Progress range bars representing temperature bands (min to max relative scale) over the week.
*   **Error Tolerance**: Graceful error handling (city not found, network offline) via visual notification banners.
*   **History Logs**: Fast access chips containing recent searches, persistent across browser reloads via `localStorage`.

---

## 🛠️ Technology Stack

*   **Structure**: HTML5
*   **Styling**: Modern Vanilla CSS3 featuring custom properties, flexbox, CSS Grid layouts, skeleton screens, and glassmorphism.
*   **Logic**: Modern Asynchronous JavaScript (ES6+, Fetch API, Promises, async/await).
*   **Graphics & Icons**: Lucide Icons CDN.
*   **Fonts**: Google Fonts (`Outfit` and `Plus Jakarta Sans`).
*   **API Provider**: Open-Meteo Open Geocoding & Forecast APIs (No API keys required).

---

## 🚀 How to Run Locally

Since SkyFlow is built on clean, static files, it can be launched instantly:

### Option A: Using Python (Simplest & Built-In)
Run the following in the project root folder:
```bash
python -m http.server 3000
```
Then visit: [http://localhost:3000](http://localhost:3000)

### Option B: Using Vite (With Live-Reload)
Install development dependencies and run:
```bash
npm install
npm run dev
```
Then visit the local link output in your terminal (typically `http://localhost:5173` or `http://localhost:3000`).

---

## 📡 API Architecture

The application communicates with two remote RESTful services:
1.  **Geocoding REST API**: `https://geocoding-api.open-meteo.com/v1/search`  
    Translates raw city text (e.g., "Paris") into geographical coordinates (latitude and longitude).
2.  **Weather Forecast REST API**: `https://api.open-meteo.com/v1/forecast`  
    Extracts current metrics, 24-hour hourly tracks, and 7-day parameters.
