import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Moon,
  Sun,
  Wind,
} from 'lucide-react';
import { ActivityWeatherSnapshot } from '../types';
import { inferOpenWeatherIconCode } from '../utils/weatherClient';

export interface WeatherConditionIconProps {
  weather: Pick<
    ActivityWeatherSnapshot,
    'iconCode' | 'iconBaseUri' | 'conditionType' | 'conditionText' | 'isDaytime'
  >;
  sizeClass?: string;
  fallbackColorClass?: string;
}

export const WeatherConditionIcon: React.FC<WeatherConditionIconProps> = ({
  weather,
  sizeClass = 'w-5 h-5',
  fallbackColorClass = 'text-sky-600',
}) => {
  const iconCode =
    weather.iconCode ||
    inferOpenWeatherIconCode(weather.conditionType, weather.conditionText, weather.isDaytime ?? true);

  const prefix = iconCode.slice(0, 2);
  const isNight = iconCode.endsWith('n') || weather.isDaytime === false;

  if (prefix === '01') {
    return isNight ? (
      <Moon className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Clear night'} />
    ) : (
      <Sun className={`${sizeClass} text-amber-500 shrink-0`} aria-label={weather.conditionText || 'Sunny'} />
    );
  }
  if (prefix === '02') {
    return isNight ? (
      <CloudMoon className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Partly cloudy night'} />
    ) : (
      <CloudSun className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Partly cloudy'} />
    );
  }
  if (prefix === '09') {
    return <CloudDrizzle className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Drizzle'} />;
  }
  if (prefix === '10') {
    return <CloudRain className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Rain'} />;
  }
  if (prefix === '11') {
    return <CloudLightning className={`${sizeClass} text-amber-500 shrink-0`} aria-label={weather.conditionText || 'Thunderstorm'} />;
  }
  if (prefix === '13') {
    return <CloudSnow className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Snow'} />;
  }
  if (prefix === '50') {
    return <CloudFog className={`${sizeClass} text-slate-500 shrink-0`} aria-label={weather.conditionText || 'Fog'} />;
  }
  return <Cloud className={`${sizeClass} ${fallbackColorClass} shrink-0`} aria-label={weather.conditionText || 'Cloudy'} />;
};

export interface WeatherEntryBadgeProps {
  weather?: ActivityWeatherSnapshot | null;
  variant?: 'light' | 'dark' | 'inline';
  showWindAndRain?: boolean;
  className?: string;
}

export const WeatherEntryBadge: React.FC<WeatherEntryBadgeProps> = ({
  weather,
  variant = 'inline',
  showWindAndRain = true,
  className = '',
}) => {
  if (!weather) return null;

  const isDark = variant === 'dark';

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums ${
        isDark ? 'text-sky-200' : 'text-sky-900'
      } ${className}`}
    >
      <span className="inline-flex items-center gap-1 font-semibold">
        <WeatherConditionIcon
          weather={weather}
          sizeClass={variant === 'inline' ? 'w-4 h-4' : 'w-5 h-5'}
          fallbackColorClass={isDark ? 'text-sky-300' : 'text-sky-700'}
        />
        <span>
          {Math.round(weather.temperatureC)}°C {weather.conditionText}
        </span>
      </span>
      {showWindAndRain && (
        <>
          <span
            className={`inline-flex items-center gap-1 ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            <Wind className={`w-3 h-3 ${isDark ? 'text-sky-400' : 'text-sky-600'}`} />
            {Math.round(weather.windSpeedKmh)} km/h {weather.windCardinal}
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            <Droplets className={`w-3 h-3 ${isDark ? 'text-sky-400' : 'text-sky-600'}`} />
            {Math.round(weather.precipProbabilityPct)}%
          </span>
        </>
      )}
    </span>
  );
};
