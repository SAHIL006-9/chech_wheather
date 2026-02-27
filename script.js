const WEATHER_API_BASE = "https://api.openweathermap.org/data/2.5";
const ICON_BASE_URL = "https://openweathermap.org/img/wn";

const STORAGE_KEYS = {
    history: "weather_history",
    unit: "weather_unit",
    apiKey: "weather_api_key"
};

let currentUnit = localStorage.getItem(STORAGE_KEYS.unit) || "metric";
let apiKey = "2e53fa9d13d28f38ed8325d146e8abdb";

const locationInput = document.getElementById("locationInput");
const searchButton = document.getElementById("searchButton");
const locationButton = document.getElementById("locationButton");
const unitCButton = document.getElementById("unitC");
const unitFButton = document.getElementById("unitF");
const themeButton = document.getElementById("themeButton");

const locationElement = document.getElementById("location");
const temperatureElement = document.getElementById("temperature");
const descriptionElement = document.getElementById("description");
const weatherIcon = document.getElementById("weatherIcon");
const feelsLikeElement = document.getElementById("feelsLike");
const humidityElement = document.getElementById("humidity");
const windElement = document.getElementById("wind");

const errorMessageElement = document.getElementById("errorMessage");
const loadingElement = document.getElementById("loading");
const forecastContainer = document.getElementById("forecastContainer");
const historyContainer = document.getElementById("historyContainer");

init();

function init() {
    if (!apiKey) {
        const key = prompt("Enter your OpenWeather API key:");
        if (key) {
            apiKey = key.trim();
            localStorage.setItem(STORAGE_KEYS.apiKey, apiKey);
        }
    }

    applyUnitState();
    renderHistory();

    searchButton.onclick = () => searchCity();
    locationButton.onclick = useGeolocation;
    unitCButton.onclick = () => changeUnit("metric");
    unitFButton.onclick = () => changeUnit("imperial");
    themeButton.onclick = () => document.body.classList.toggle("dark-theme");

    locationInput.addEventListener("keydown", e => {
        if (e.key === "Enter") searchCity();
    });
}

function searchCity() {
    const city = locationInput.value.trim();
    if (!city) return;
    fetchWeather(city);
}

async function fetchWeather(city) {
    showLoading(true);
    clearError();

    try {
        const res = await fetch(
            `${WEATHER_API_BASE}/weather?q=${city}&appid=${apiKey}&units=${currentUnit}`
        );

        if (!res.ok) throw new Error("City not found or API error.");

        const data = await res.json();
        renderWeather(data);
        fetchForecast(data.coord.lat, data.coord.lon);
        saveHistory(data.name);

    } catch (err) {
        showError(err.message);
    } finally {
        showLoading(false);
    }
}

async function fetchForecast(lat, lon) {
    const res = await fetch(
        `${WEATHER_API_BASE}/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=${currentUnit}`
    );

    if (!res.ok) return;

    const data = await res.json();
    const daily = data.list.filter(item =>
        item.dt_txt.includes("12:00:00")
    ).slice(0, 5);

    forecastContainer.innerHTML = daily.map(day => `
        <div class="forecast-card">
            <p>${new Date(day.dt * 1000).toLocaleDateString(undefined,{weekday:'short'})}</p>
            <img src="${ICON_BASE_URL}/${day.weather[0].icon}.png">
            <p>${Math.round(day.main.temp)}°</p>
        </div>
    `).join("");
}

function renderWeather(data) {
    const unitSymbol = currentUnit === "metric" ? "°C" : "°F";

    locationElement.textContent = data.name;
    temperatureElement.textContent = Math.round(data.main.temp) + unitSymbol;
    descriptionElement.textContent = data.weather[0].description;
    weatherIcon.src = `${ICON_BASE_URL}/${data.weather[0].icon}@2x.png`;
    weatherIcon.classList.remove("hidden");

    feelsLikeElement.textContent = Math.round(data.main.feels_like) + unitSymbol;
    humidityElement.textContent = data.main.humidity + "%";
    windElement.textContent = data.wind.speed;
}

function changeUnit(unit) {
    currentUnit = unit;
    localStorage.setItem(STORAGE_KEYS.unit, unit);
    applyUnitState();
    searchCity();
}

function applyUnitState() {
    unitCButton.classList.toggle("active", currentUnit === "metric");
    unitFButton.classList.toggle("active", currentUnit === "imperial");
}

function useGeolocation() {
    navigator.geolocation.getCurrentPosition(pos => {
        fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude);
    });
}

async function fetchWeatherByCoords(lat, lon) {
    const res = await fetch(
        `${WEATHER_API_BASE}/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=${currentUnit}`
    );
    const data = await res.json();
    renderWeather(data);
    fetchForecast(lat, lon);
}

function saveHistory(city) {
    let history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history)) || [];
    history = [city, ...history.filter(c => c !== city)].slice(0, 5);
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const history = JSON.parse(localStorage.getItem(STORAGE_KEYS.history)) || [];
    historyContainer.innerHTML = history.map(city =>
        `<button onclick="fetchWeather('${city}')">${city}</button>`
    ).join("");
}

function showError(msg) {
    errorMessageElement.textContent = msg;
    errorMessageElement.classList.remove("hidden");
}

function clearError() {
    errorMessageElement.classList.add("hidden");
}

function showLoading(state) {
    loadingElement.classList.toggle("hidden", !state);
}