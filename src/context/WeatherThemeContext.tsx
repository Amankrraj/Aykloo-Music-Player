import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type WeatherCondition = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';
export type WeatherModeSetting = 'auto' | WeatherCondition;
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonModeSetting = 'auto' | Season;
export type Hemisphere = 'north' | 'south';

export interface LiveWeatherInfo {
  condition: WeatherCondition;
  isDay: boolean;
  temperatureC: number | null;
  city: string;
  weatherCode: number;
  hemisphere?: Hemisphere;
  updatedAt: number;
}

interface WeatherPaletteTokens {
  label: string;
  tintRgb: string;
  glowRgb: string;
  tintAlpha: number;
  dayTintRgb?: string;
}

export const WEATHER_THEMES: Record<WeatherCondition, WeatherPaletteTokens> = {
  clear: {
    label: 'Clear',
    tintRgb: '99, 102, 241',
    dayTintRgb: '245, 158, 11',
    glowRgb: '251, 191, 36',
    tintAlpha: 0.14,
  },
  cloudy: {
    label: 'Cloudy',
    tintRgb: '148, 163, 184',
    glowRgb: '100, 116, 139',
    tintAlpha: 0.14,
  },
  rain: {
    label: 'Rain',
    tintRgb: '56, 189, 248',
    glowRgb: '14, 165, 233',
    tintAlpha: 0.18,
  },
  storm: {
    label: 'Storm',
    tintRgb: '129, 140, 248',
    glowRgb: '99, 102, 241',
    tintAlpha: 0.22,
  },
  snow: {
    label: 'Snow',
    tintRgb: '186, 230, 253',
    glowRgb: '224, 242, 254',
    tintAlpha: 0.18,
  },
  fog: {
    label: 'Fog',
    tintRgb: '203, 213, 225',
    glowRgb: '148, 163, 184',
    tintAlpha: 0.16,
  },
};

const STORAGE_KEY_MODE = 'aykloo_weather_mode_v1';
const STORAGE_KEY_SEASON = 'aykloo_season_mode_v1';

export function getRealtimeSeason(date: Date, hemisphere: Hemisphere = 'north'): Season {
  const month = date.getMonth(); // 0 = Jan ... 11 = Dec
  let northSeason: Season;
  if (month >= 2 && month <= 4) northSeason = 'spring';
  else if (month >= 5 && month <= 7) northSeason = 'summer';
  else if (month >= 8 && month <= 10) northSeason = 'autumn';
  else northSeason = 'winter';

  if (hemisphere === 'north') return northSeason;
  const flip: Record<Season, Season> = {
    spring: 'autumn',
    summer: 'winter',
    autumn: 'spring',
    winter: 'summer',
  };
  return flip[northSeason];
}

interface WeatherThemeContextValue {
  weather: LiveWeatherInfo | null;
  weatherLoading: boolean;
  modeSetting: WeatherModeSetting;
  activeCondition: WeatherCondition;
  seasonModeSetting: SeasonModeSetting;
  activeSeason: Season;
  realtimeSeason: Season;
  hemisphere: Hemisphere;
  isDay: boolean;
  setModeSetting: (mode: WeatherModeSetting) => void;
  setSeasonModeSetting: (season: SeasonModeSetting) => void;
  refreshWeather: (useBrowserGeo?: boolean) => Promise<void>;
}

const WeatherThemeContext = createContext<WeatherThemeContextValue | null>(null);

export function WeatherThemeProvider({ children }: { children: React.ReactNode }) {
  const [weather, setWeather] = useState<LiveWeatherInfo | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  const [modeSetting, setModeSettingState] = useState<WeatherModeSetting>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MODE);
      if (
        saved === 'auto' ||
        saved === 'clear' ||
        saved === 'cloudy' ||
        saved === 'rain' ||
        saved === 'storm' ||
        saved === 'snow' ||
        saved === 'fog'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });

  const [seasonModeSetting, setSeasonModeSettingState] = useState<SeasonModeSetting>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SEASON);
      if (
        saved === 'auto' ||
        saved === 'spring' ||
        saved === 'summer' ||
        saved === 'autumn' ||
        saved === 'winter'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'auto';
  });

  const setModeSetting = useCallback((mode: WeatherModeSetting) => {
    setModeSettingState(mode);
    try {
      localStorage.setItem(STORAGE_KEY_MODE, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setSeasonModeSetting = useCallback((season: SeasonModeSetting) => {
    setSeasonModeSettingState(season);
    try {
      localStorage.setItem(STORAGE_KEY_SEASON, season);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Keep real-time season & daylight in sync with local wall clock
  useEffect(() => {
    const syncClock = () => setClockTick(Date.now());
    const id = window.setInterval(syncClock, 60 * 1000);
    window.addEventListener('focus', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, []);

  const fetchWeather = useCallback(async (lat?: number, lon?: number) => {
    setWeatherLoading(true);
    try {
      const qs =
        typeof lat === 'number' && typeof lon === 'number'
          ? `?lat=${encodeURIComponent(lat.toFixed(4))}&lon=${encodeURIComponent(lon.toFixed(4))}`
          : '';
      const res = await fetch(`/api/weather${qs}`);
      if (!res.ok) return;
      const data = (await res.json()) as Partial<LiveWeatherInfo>;
      if (
        data.condition === 'clear' ||
        data.condition === 'cloudy' ||
        data.condition === 'rain' ||
        data.condition === 'storm' ||
        data.condition === 'snow' ||
        data.condition === 'fog'
      ) {
        setWeather({
          condition: data.condition,
          isDay: Boolean(data.isDay),
          temperatureC: typeof data.temperatureC === 'number' ? data.temperatureC : null,
          city: typeof data.city === 'string' ? data.city : '',
          weatherCode: typeof data.weatherCode === 'number' ? data.weatherCode : 0,
          hemisphere: data.hemisphere === 'south' ? 'south' : 'north',
          updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
        });
      }
    } catch {
      // ignore offline weather errors gracefully
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const refreshWeather = useCallback(
    async (useBrowserGeo = false) => {
      if (useBrowserGeo && typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, {
              timeout: 5000,
              maximumAge: 10 * 60 * 1000,
            });
          });
          await fetchWeather(pos.coords.latitude, pos.coords.longitude);
          return;
        } catch {
          // fallback to IP-based location
        }
      }
      await fetchWeather();
    },
    [fetchWeather]
  );

  // Initial load + automatic 20-minute refresh; silently use geolocation only if already granted
  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      let usedGeo = false;
      try {
        if (navigator.permissions && navigator.geolocation) {
          const status = await navigator.permissions.query({ name: 'geolocation' });
          if (status.state === 'granted' && !cancelled) {
            usedGeo = true;
            await refreshWeather(true);
          }
        }
      } catch {
        // ignore permissions API errors
      }
      if (!usedGeo && !cancelled) {
        await fetchWeather();
      }
    };

    loadInitial();
    const interval = window.setInterval(() => {
      fetchWeather();
    }, 20 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [fetchWeather, refreshWeather]);

  const activeCondition: WeatherCondition = useMemo(() => {
    if (modeSetting !== 'auto') return modeSetting;
    return weather?.condition ?? 'clear';
  }, [modeSetting, weather?.condition]);

  const hemisphere: Hemisphere = weather?.hemisphere === 'south' ? 'south' : 'north';

  const realtimeSeason: Season = useMemo(() => {
    return getRealtimeSeason(new Date(clockTick), hemisphere);
  }, [clockTick, hemisphere]);

  const activeSeason: Season = useMemo(() => {
    return seasonModeSetting === 'auto' ? realtimeSeason : seasonModeSetting;
  }, [seasonModeSetting, realtimeSeason]);

  const isDay = useMemo(() => {
    if (weather) return weather.isDay;
    const hour = new Date(clockTick).getHours();
    return hour >= 6 && hour < 19;
  }, [weather, clockTick]);

  // Apply weather & season atmosphere tokens directly onto <html>
  useEffect(() => {
    const root = document.documentElement;
    const tokens = WEATHER_THEMES[activeCondition];
    const effectiveTint =
      activeCondition === 'clear' && isDay && tokens.dayTintRgb ? tokens.dayTintRgb : tokens.tintRgb;

    root.setAttribute('data-weather', activeCondition);
    root.setAttribute('data-weather-time', isDay ? 'day' : 'night');
    root.setAttribute('data-season', activeSeason);
    root.style.setProperty('--weather-tint-rgb', effectiveTint);
    root.style.setProperty('--weather-glow-rgb', tokens.glowRgb);
    root.style.setProperty('--weather-tint-alpha', String(tokens.tintAlpha));
  }, [activeCondition, activeSeason, isDay]);

  const value = useMemo<WeatherThemeContextValue>(
    () => ({
      weather,
      weatherLoading,
      modeSetting,
      activeCondition,
      seasonModeSetting,
      activeSeason,
      realtimeSeason,
      hemisphere,
      isDay,
      setModeSetting,
      setSeasonModeSetting,
      refreshWeather,
    }),
    [
      weather,
      weatherLoading,
      modeSetting,
      activeCondition,
      seasonModeSetting,
      activeSeason,
      realtimeSeason,
      hemisphere,
      isDay,
      setModeSetting,
      setSeasonModeSetting,
      refreshWeather,
    ]
  );

  return <WeatherThemeContext.Provider value={value}>{children}</WeatherThemeContext.Provider>;
}

export function useWeatherTheme() {
  const ctx = useContext(WeatherThemeContext);
  if (!ctx) {
    throw new Error('useWeatherTheme must be used within WeatherThemeProvider');
  }
  return ctx;
}
