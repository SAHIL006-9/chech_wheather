const WEATHER_API_BASE = 'https://api.openweathermap.org/data/2.5';
const ICON_BASE_URL = 'https://openweathermap.org/img/wn';
const STORAGE_KEYS = {
    history: 'weather_search_history',
    unit: 'weather_unit',
    apiKey: 'weather_api_key'
};

const locationInput = document.getElementById('locationInput');
const searchButton = document.getElementById('searchButton');
const locationButton = document.getElementById('locationButton');
const themeButton = document.getElementById('themeButton');
const unitCButton = document.getElementById('unitC');
const unitFButton = document.getElementById('unitF');

const locationElement = document.getElementById('location');
const temperatureElement = document.getElementById('temperature');
const descriptionElement = document.getElementById('description');
const weatherIcon = document.getElementById('weatherIcon');
const feelsLikeElement = document.getElementById('feelsLike');
const humidityElement = document.getElementById('humidity');
const windElement = document.getElementById('wind');

const loadingElement = document.getElementById('loading');
const errorMessageElement = document.getElementById('errorMessage');
const securityNoteElement = document.getElementById('securityNote');
const forecastContainer = document.getElementById('forecastContainer');
const historyContainer = document.getElementById('historyContainer');

let currentUnit = localStorage.getItem(STORAGE_KEYS.unit) || 'metric';
let currentCoords = null;

const defaultApiKey = '';
let apiKey = localStorage.getItem(STORAGE_KEYS.apiKey) || defaultApiKey;

initialize();

function initialize() {
    applyUnitState();
    renderHistory();
    setThemeByTime();

    if (!apiKey) {
        promptForApiKey();
    }

    searchButton.addEventListener('click', () => {
        const location = locationInput.value.trim();
        if (location) {
            fetchWeatherByCity(location);
        }
    });

    locationInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            const location = locationInput.value.trim();
            if (location) {
                fetchWeatherByCity(location);
            }
        }
    });

    locationButton.addEventListener('click', fetchWeatherByGeolocation);

    unitCButton.addEventListener('click', () => updateUnit('metric'));
    unitFButton.addEventListener('click', () => updateUnit('imperial'));

    themeButton.addEventListener('click', () => {
        document.body.classList.toggle('dark-theme');
    });
}

function promptForApiKey() {
    const entered = window.prompt('Enter your OpenWeatherMap API key. It will be stored in your browser only.');
    if (entered && entered.trim()) {
        apiKey = entered.trim();
        localStorage.setItem(STORAGE_KEYS.apiKey, apiKey);
        showSecurityNote('API key saved in localStorage (client-side). For production, use a backend proxy.');
    } else {
        showError('API key is required to fetch weather data.');
        showSecurityNote('Tip: add your API key when prompted or store it in localStorage key "weather_api_key".');
    }
}

function updateUnit(unit) {
    if (currentUnit === unit) return;

    currentUnit = unit;
    localStorage.setItem(STORAGE_KEYS.unit, currentUnit);
    applyUnitState();

    if (currentCoords) {
        fetchWeatherByCoords(currentCoords.lat, currentCoords.lon, { saveHistory: false });
    } else if (locationElement.textContent) {
        fetchWeatherByCity(locationElement.textContent, { saveHistory: false });
    }
}

function applyUnitState() {
    unitCButton.classList.toggle('active', currentUnit === 'metric');
    unitFButton.classList.toggle('active', currentUnit === 'imperial');
}

async function fetchWeatherByCity(city, options = { saveHistory: true }) {
    clearError();
    if (!ensureApiKey()) return;

    setLoading(true);
    try {
        const weatherUrl = `${WEATHER_API_BASE}/weather?q=${encodeURIComponent(city)}&appid=${apiKey}&units=${currentUnit}`;
        const weatherResponse = await fetch(weatherUrl);
        if (!weatherResponse.ok) throw new Error('City not found or API request failed.');

        const weatherData = await weatherResponse.json();
        currentCoords = {
            lat: weatherData.coord.lat,
            lon: weatherData.coord.lon
        };

        renderCurrentWeather(weatherData);
        await fetchAndRenderForecast(weatherData.coord.lat, weatherData.coord.lon);

        if (options.saveHistory) {
            saveToHistory(weatherData.name);
        }

        setThemeByWeather(weatherData.weather[0].main);
    } catch (error) {
        showError(error.message);
    } finally {
        setLoading(false);
    }
}

async function fetchWeatherByCoords(lat, lon, options = { saveHistory: true }) {
    clearError();
    if (!ensureApiKey()) return;

    setLoading(true);
    try {
        const weatherUrl = `${WEATHER_API_BASE}/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=${currentUnit}`;
        const weatherResponse = await fetch(weatherUrl);
        if (!weatherResponse.ok) throw new Error('Unable to load weather for your location.');

        const weatherData = await weatherResponse.json();
        currentCoords = { lat, lon };

        renderCurrentWeather(weatherData);
        await fetchAndRenderForecast(lat, lon);

        if (options.saveHistory) {
            saveToHistory(weatherData.name);
        }

        setThemeByWeather(weatherData.weather[0].main);
    } catch (error) {
        showError(error.message);
    } finally {
        setLoading(false);
    }
}

function fetchWeatherByGeolocation() {
    if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser.');
        return;
    }

    navigator.geolocation.getCurrentPosition(
        (position) => {
            fetchWeatherByCoords(position.coords.latitude, position.coords.longitude);
        },
        () => {
            showError('Could not retrieve your location.');
        }
    );
}

async function fetchAndRenderForecast(lat, lon) {
    const forecastUrl = `${WEATHER_API_BASE}/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=${currentUnit}`;
    const forecastResponse = await fetch(forecastUrl);
    if (!forecastResponse.ok) throw new Error('Unable to load forecast data.');

    const forecastData = await forecastResponse.json();
    const dailyForecast = pickDailyNoonForecasts(forecastData.list);
    renderForecast(dailyForecast);
}

function pickDailyNoonForecasts(entries) {
    const days = new Map();

    entries.forEach((entry) => {
        const date = new Date(entry.dt * 1000);
        const dayKey = date.toISOString().split('T')[0];

        const currentStored = days.get(dayKey);
        const hourDiff = Math.abs(date.getHours() - 12);

        if (!currentStored || hourDiff < currentStored.hourDiff) {
            days.set(dayKey, { entry, hourDiff });
        }
    });

    return Array.from(days.values())
        .slice(0, 5)
        .map(({ entry }) => entry);
}

function renderCurrentWeather(data) {
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';
    const windUnit = currentUnit === 'metric' ? 'm/s' : 'mph';

    locationElement.textContent = data.name;
    temperatureElement.textContent = `${Math.round(data.main.temp)}${unitSymbol}`;
    descriptionElement.textContent = data.weather[0].description;

    weatherIcon.src = `${ICON_BASE_URL}/${data.weather[0].icon}@2x.png`;
    weatherIcon.classList.remove('hidden');

    feelsLikeElement.textContent = `${Math.round(data.main.feels_like)}${unitSymbol}`;
    humidityElement.textContent = `${data.main.humidity}%`;
    windElement.textContent = `${data.wind.speed} ${windUnit}`;
}

function renderForecast(entries) {
    const unitSymbol = currentUnit === 'metric' ? '°C' : '°F';

    forecastContainer.innerHTML = entries.map((entry) => {
        const date = new Date(entry.dt * 1000);
        const day = date.toLocaleDateString(undefined, { weekday: 'short' });
        const icon = `${ICON_BASE_URL}/${entry.weather[0].icon}.png`;
        return `
            <article class="forecast-card">
                <p class="day">${day}</p>
                <img src="${icon}" alt="${entry.weather[0].description}">
                <p class="temp">${Math.round(entry.main.temp)}${unitSymbol}</p>
                <p class="desc">${entry.weather[0].description}</p>
            </article>
        `;
    }).join('');
}

function saveToHistory(city) {
    const history = getHistory();
    const updatedHistory = [city, ...history.filter((item) => item.toLowerCase() !== city.toLowerCase())].slice(0, 8);

    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(updatedHistory));
    renderHistory();
}

function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.history)) || [];
    } catch {
        return [];
    }
}

function renderHistory() {
    const history = getHistory();
    if (!history.length) {
        historyContainer.innerHTML = '<p class="muted">No recent searches yet.</p>';
        return;
    }

    historyContainer.innerHTML = history.map((city) => `<button class="history-item" data-city="${city}">${city}</button>`).join('');

    historyContainer.querySelectorAll('.history-item').forEach((button) => {
        button.addEventListener('click', () => {
            const city = button.getAttribute('data-city');
            locationInput.value = city;
            fetchWeatherByCity(city, { saveHistory: false });
        });
    });
}

function setThemeByTime() {
    const hour = new Date().getHours();
    const isNight = hour < 6 || hour >= 18;
    document.body.classList.toggle('dark-theme', isNight);
}

function setThemeByWeather(mainCondition) {
    const calmConditions = ['Clear', 'Clouds'];
    const stormyConditions = ['Thunderstorm', 'Rain', 'Drizzle', 'Snow'];

    document.body.classList.remove('sunny-theme', 'storm-theme');

    if (calmConditions.includes(mainCondition)) {
        document.body.classList.add('sunny-theme');
    }

    if (stormyConditions.includes(mainCondition)) {
        document.body.classList.add('storm-theme');
    }
}

function setLoading(isLoading) {
    loadingElement.classList.toggle('hidden', !isLoading);
}

function showError(message) {
    errorMessageElement.textContent = message;
    errorMessageElement.classList.remove('hidden');
}

function clearError() {
    errorMessageElement.textContent = '';
    errorMessageElement.classList.add('hidden');
}

function ensureApiKey() {
    if (apiKey) return true;

    promptForApiKey();
    return Boolean(apiKey);
}

function showSecurityNote(message) {
    securityNoteElement.textContent = message;
    securityNoteElement.classList.remove('hidden');
}
