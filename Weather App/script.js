// ---------- DOM ----------
const searchScreen = document.getElementById("searchScreen");
const weatherScreen = document.getElementById("weatherScreen");
const cityInput = document.getElementById("cityInput");
const suggestionsEl = document.getElementById("suggestions");
const errorMsg = document.getElementById("errorMsg");
const locationBtn = document.getElementById("locationBtn");
const backBtn = document.getElementById("backBtn");

const tempEl = document.getElementById("temp");
const descEl = document.getElementById("desc");
const placeEl = document.getElementById("place");
const feelsEl = document.getElementById("feels");
const humidityEl = document.getElementById("humidity");
const iconEl = document.getElementById("weatherIcon");

// ---------- State ----------
let suggestionList = [];
let activeIndex = -1;
let debounceTimer;
let requestId = 0; // ignores outdated responses

// ---------- Weather code map (WMO) ----------
const weatherCodes = {
  0: ["Clear Sky", "☀️"],
  1: ["Mainly Clear", "🌤️"],
  2: ["Partly Cloudy", "⛅"],
  3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"],
  48: ["Rime Fog", "🌫️"],
  51: ["Light Drizzle", "🌦️"],
  53: ["Drizzle", "🌦️"],
  55: ["Heavy Drizzle", "🌧️"],
  56: ["Freezing Drizzle", "🌧️"],
  57: ["Freezing Drizzle", "🌧️"],
  61: ["Light Rain", "🌦️"],
  63: ["Rain", "🌧️"],
  65: ["Heavy Rain", "🌧️"],
  66: ["Freezing Rain", "🌧️"],
  67: ["Freezing Rain", "🌧️"],
  71: ["Light Snow", "🌨️"],
  73: ["Snow", "❄️"],
  75: ["Heavy Snow", "❄️"],
  77: ["Snow Grains", "❄️"],
  80: ["Rain Showers", "🌦️"],
  81: ["Rain Showers", "🌧️"],
  82: ["Violent Showers", "⛈️"],
  85: ["Snow Showers", "🌨️"],
  86: ["Heavy Snow Showers", "🌨️"],
  95: ["Thunderstorm", "⛈️"],
  96: ["Thunderstorm with Hail", "⛈️"],
  99: ["Thunderstorm with Hail", "⛈️"],
};

// ---------- Helpers ----------
function showError(message) {
  errorMsg.textContent = message;
  cityInput.classList.add("invalid");
}

function clearError() {
  errorMsg.textContent = "";
  cityInput.classList.remove("invalid");
}

function hideSuggestions() {
  suggestionsEl.classList.remove("show");
  suggestionsEl.innerHTML = "";
  suggestionList = [];
  activeIndex = -1;
}

function formatPlace(city) {
  return [city.name, city.admin1, city.country].filter(Boolean).join(", ");
}

// ---------- Geocoding: fetch city suggestions ----------
async function fetchCities(query) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query
  )}&count=8&language=en&format=json`;

  const res = await fetch(url);
  if (!res.ok) throw new Error("Geocoding request failed");
  const data = await res.json();
  return data.results || [];
}

function renderSuggestions(cities) {
  suggestionsEl.innerHTML = "";
  suggestionList = cities;
  activeIndex = -1;

  cities.forEach((city, i) => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");

    const title = document.createElement("span");
    title.textContent = city.name;

    const sub = document.createElement("small");
    sub.textContent = [city.admin1, city.country].filter(Boolean).join(", ");

    li.append(title, sub);
    li.addEventListener("click", () => selectCity(city));
    li.addEventListener("mouseenter", () => setActive(i));
    suggestionsEl.appendChild(li);
  });

  suggestionsEl.classList.add("show");
}

function setActive(index) {
  const items = suggestionsEl.querySelectorAll("li");
  items.forEach((li) => li.classList.remove("active"));
  activeIndex = index;
  if (items[index]) {
    items[index].classList.add("active");
    items[index].scrollIntoView({ block: "nearest" });
  }
}

// ---------- Input events ----------
cityInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  clearError();

  const query = cityInput.value.trim();

  if (query.length < 2) {
    hideSuggestions();
    return;
  }

  debounceTimer = setTimeout(async () => {
    const currentRequest = ++requestId;

    try {
      const cities = await fetchCities(query);
      if (currentRequest !== requestId) return; // outdated

      if (cities.length === 0) {
        hideSuggestions();
        showError(`No city found matching "${query}"`);
        return;
      }
      renderSuggestions(cities);
    } catch (err) {
      if (currentRequest !== requestId) return;
      hideSuggestions();
      showError("Something went wrong. Check your connection.");
    }
  }, 300);
});

cityInput.addEventListener("keydown", async (e) => {
  const count = suggestionList.length;

  if (e.key === "ArrowDown" && count) {
    e.preventDefault();
    setActive((activeIndex + 1) % count);
  } else if (e.key === "ArrowUp" && count) {
    e.preventDefault();
    setActive((activeIndex - 1 + count) % count);
  } else if (e.key === "Escape") {
    hideSuggestions();
  } else if (e.key === "Enter") {
    e.preventDefault();
    clearTimeout(debounceTimer);

    if (activeIndex >= 0 && suggestionList[activeIndex]) {
      selectCity(suggestionList[activeIndex]);
      return;
    }

    const query = cityInput.value.trim();
    if (!query) {
      showError("Please enter a city name");
      return;
    }

    // No suggestion highlighted: try the best match
    try {
      const cities = await fetchCities(query);
      if (cities.length === 0) {
        hideSuggestions();
        showError(`No city found matching "${query}"`);
      } else {
        selectCity(cities[0]);
      }
    } catch (err) {
      showError("Something went wrong. Check your connection.");
    }
  }
});

// Close dropdown when clicking elsewhere
document.addEventListener("click", (e) => {
  if (!e.target.closest(".input-wrap")) hideSuggestions();
});

// ---------- Weather: fetch by coordinates ----------
async function fetchWeather(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error("Weather request failed");
  const data = await res.json();
  return data.current;
}

async function selectCity(city) {
  hideSuggestions();
  cityInput.value = city.name;
  clearError();

  try {
    const current = await fetchWeather(city.latitude, city.longitude);
    showWeather(current, formatPlace(city));
  } catch (err) {
    showError("Could not load weather data. Try again.");
  }
}

function showWeather(current, placeName) {
  const [description, icon] = weatherCodes[current.weather_code] || ["Unknown", "🌡️"];

  tempEl.textContent = Math.round(current.temperature_2m);
  feelsEl.textContent = Math.round(current.apparent_temperature);
  humidityEl.textContent = current.relative_humidity_2m;
  descEl.textContent = description;
  iconEl.textContent = icon;
  placeEl.textContent = placeName;

  searchScreen.classList.add("hidden");
  weatherScreen.classList.remove("hidden");
}

// ---------- Device location ----------
locationBtn.addEventListener("click", () => {
  clearError();

  if (!navigator.geolocation) {
    showError("Geolocation is not supported by your browser");
    return;
  }

  locationBtn.disabled = true;
  locationBtn.textContent = "Getting location...";

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;

      try {
        const [current, placeName] = await Promise.all([
          fetchWeather(latitude, longitude),
          reverseGeocode(latitude, longitude),
        ]);
        showWeather(current, placeName);
      } catch (err) {
        showError("Could not load weather data. Try again.");
      } finally {
        resetLocationBtn();
      }
    },
    (err) => {
      const messages = {
        1: "Location permission denied",
        2: "Location unavailable",
        3: "Location request timed out",
      };
      showError(messages[err.code] || "Unable to get your location");
      resetLocationBtn();
    },
    { timeout: 10000 }
  );
});

function resetLocationBtn() {
  locationBtn.disabled = false;
  locationBtn.textContent = "Get Device Location";
}

// Open-Meteo has no reverse geocoding, so use a free keyless service for the name
async function reverseGeocode(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`;
    const res = await fetch(url);
    const data = await res.json();
    const name = [data.city || data.locality, data.countryName].filter(Boolean).join(", ");
    return name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  } catch {
    return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
  }
}

// ---------- Back button ----------
backBtn.addEventListener("click", () => {
  weatherScreen.classList.add("hidden");
  searchScreen.classList.remove("hidden");
  cityInput.value = "";
  clearError();
  cityInput.focus();
});
