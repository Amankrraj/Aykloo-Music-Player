import { Cloud, CloudFog, CloudLightning, CloudRain, Flower2, Leaf, Palette, RefreshCw, Snowflake, Sparkles, Sun, X } from 'lucide-react';
import { useCloudLibrary } from '../context/CloudLibraryContext';
import { useWeatherTheme, type SeasonModeSetting, type WeatherModeSetting } from '../context/WeatherThemeContext';

interface CustomizationModalProps {
  open: boolean;
  onClose: () => void;
  onOpenClassipod?: () => void;
  showReplay?: boolean;
  onToggleReplay?: () => void;
}

const PRESET_SWATCHES = [
  { label: 'Warm Amber', hex: '#E59866' },
  { label: 'Alpine Indigo', hex: '#6E8EFB' },
  { label: 'Crimson Tape', hex: '#E5484D' },
  { label: 'Emerald Studio', hex: '#34D399' },
  { label: 'Rose Quartz', hex: '#F472B6' },
  { label: 'Silver Slate', hex: '#A1A1AA' },
];

export function CustomizationModal({
  open,
  onClose,
  onOpenClassipod,
  showReplay = true,
  onToggleReplay,
}: CustomizationModalProps) {
  const { user, preferences, updatePreferences } = useCloudLibrary();
  const {
    weather,
    weatherLoading,
    modeSetting,
    activeCondition,
    seasonModeSetting,
    activeSeason,
    realtimeSeason,
    setModeSetting,
    setSeasonModeSetting,
    refreshWeather,
  } = useWeatherTheme();

  if (!open) return null;

  const weatherOptions: Array<{ id: WeatherModeSetting; label: string; icon: typeof Sun }> = [
    { id: 'auto', label: 'Auto', icon: Sparkles },
    { id: 'clear', label: 'Clear', icon: Sun },
    { id: 'cloudy', label: 'Cloudy', icon: Cloud },
    { id: 'rain', label: 'Rain', icon: CloudRain },
    { id: 'storm', label: 'Storm', icon: CloudLightning },
    { id: 'snow', label: 'Snow', icon: Snowflake },
    { id: 'fog', label: 'Fog', icon: CloudFog },
  ];

  const seasonOptions: Array<{ id: SeasonModeSetting; label: string; icon: typeof Sun }> = [
    { id: 'auto', label: 'Auto', icon: Sparkles },
    { id: 'spring', label: 'Spring', icon: Flower2 },
    { id: 'summer', label: 'Summer', icon: Sun },
    { id: 'autumn', label: 'Autumn', icon: Leaf },
    { id: 'winter', label: 'Winter', icon: Snowflake },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Customization Hub"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131316] p-6 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Palette className="w-5 h-5" style={{ color: 'var(--auris-accent)' }} />
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Customization Hub
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dynamic Ink Mode */}
        <div className="space-y-3">
          <label className="block text-xs font-medium text-slate-500 dark:text-zinc-400">
            Accent Ink Engine
          </label>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-white/5">
            <button
              type="button"
              onClick={() => updatePreferences({ inkMode: 'auto' })}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                preferences.inkMode === 'auto'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Auto Artwork</span>
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ inkMode: 'pinned' })}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                preferences.inkMode === 'pinned'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <Palette className="w-4 h-4" />
              <span>Pinned Color</span>
            </button>
          </div>

          {/* Swatch Selector */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-500 dark:text-zinc-400">
                {preferences.inkMode === 'auto'
                  ? 'Fallback & idle accent swatch'
                  : 'Active pinned accent color'}
              </span>
              <span className="text-xs font-mono-tabular text-slate-600 dark:text-zinc-300">
                {preferences.pinnedAccentHex}
              </span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              {PRESET_SWATCHES.map((swatch) => {
                const selected =
                  preferences.pinnedAccentHex.toUpperCase() === swatch.hex.toUpperCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    title={swatch.label}
                    aria-label={swatch.label}
                    onClick={() =>
                      updatePreferences({ inkMode: 'pinned', pinnedAccentHex: swatch.hex })
                    }
                    className={`w-8 h-8 rounded-full transition-transform ${
                      selected ? 'scale-110 ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#131316]' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  />
                );
              })}
              <input
                type="color"
                aria-label="Custom accent color"
                value={preferences.pinnedAccentHex}
                onChange={(e) =>
                  updatePreferences({
                    inkMode: 'pinned',
                    pinnedAccentHex: e.target.value.toUpperCase(),
                  })
                }
                className="w-8 h-8 rounded-full overflow-hidden border border-slate-300 dark:border-white/20 bg-transparent cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Weather-Reactive UI Atmosphere */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Weather Atmosphere
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                {weather
                  ? `${weather.city ? `${weather.city} · ` : ''}${weather.temperatureC !== null ? `${weather.temperatureC}°C · ` : ''}${activeCondition.charAt(0).toUpperCase() + activeCondition.slice(1)}`
                  : 'Automatically shifts UI mood with local weather'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => refreshWeather(true)}
              disabled={weatherLoading}
              aria-label="Refresh live weather"
              title="Refresh live weather"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {weatherOptions.map((opt) => {
              const Icon = opt.icon;
              const selected = modeSetting === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeSetting(opt.id)}
                  className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-black shadow-xs'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Search Bar Season Theme */}
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Search Bar Season
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              {seasonModeSetting === 'auto'
                ? `Auto · Currently ${realtimeSeason.charAt(0).toUpperCase() + realtimeSeason.slice(1)}`
                : `Previewing ${activeSeason.charAt(0).toUpperCase() + activeSeason.slice(1)}`}
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {seasonOptions.map((opt) => {
              const Icon = opt.icon;
              const selected = seasonModeSetting === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSeasonModeSetting(opt.id)}
                  className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-black shadow-xs'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Reduced Motion */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/10">
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-white">
              Reduced Motion
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              Minimize waveform and layout transitions
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.reducedMotion}
            onClick={() => updatePreferences({ reducedMotion: !preferences.reducedMotion })}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
              preferences.reducedMotion ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-zinc-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                preferences.reducedMotion ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Library Replay Toggle */}
        {onToggleReplay && (
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/10">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Replay in Library
              </div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Show listening replay stats inside Library overview
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showReplay}
              onClick={onToggleReplay}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                showReplay ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-zinc-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  showReplay ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        )}

        {/* Classic Mode Launcher */}
        {onOpenClassipod && (
          <div className="pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenClassipod();
              }}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-semibold text-slate-800 dark:text-zinc-100 transition-colors"
            >
              Launch Classipod Classic Click-Wheel Mode
            </button>
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-zinc-400">
          {user
            ? `Synced to your account (${user.email}).`
            : 'Saved locally on this browser. Connect YouTube Music or Spotify to sync across devices.'}
        </p>
      </div>
    </div>
  );
}
