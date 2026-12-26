import type { WeatherSnapshot } from '../../shared/types.js';
import { loadConfig } from '../config.js';

function mapWmoCode(
  code: number,
  isDay: boolean
): { text: string; icon: WeatherSnapshot['conditionIcon'] } {
  if (code === 0) return { text: 'Quang đãng', icon: isDay ? 'sun' : 'moon' };
  if (code === 1) return { text: 'Ít mây', icon: isDay ? 'partly' : 'moon' };
  if (code === 2) return { text: 'Có mây', icon: 'partly' };
  if (code === 3) return { text: 'Nhiều mây', icon: 'cloud' };
  if (code === 45 || code === 48) return { text: 'Sương mù', icon: 'fog' };
  if (code >= 51 && code <= 57) return { text: 'Mưa phùn', icon: 'rain' };
  if (code >= 61 && code <= 67) return { text: 'Mưa', icon: 'rain' };
  if (code >= 80 && code <= 82) return { text: 'Mưa rào', icon: 'rain' };
  if (code >= 95 && code <= 99) return { text: 'Giông', icon: 'storm' };
  return { text: 'Có mây', icon: 'cloud' };
}

export async function fetchWeather(): Promise<WeatherSnapshot> {
  const { location } = loadConfig();
  const tz = encodeURIComponent(location.timezone || 'Asia/Ho_Chi_Minh');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}` +
    `&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min` +
    `&timezone=${tz}&forecast_days=1`;

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Open-Meteo HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    current?: { temperature_2m?: number; weather_code?: number; is_day?: number };
    daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
  };

  const tempC = json.current?.temperature_2m;
  const code = json.current?.weather_code ?? 2;
  const isDay = json.current?.is_day !== 0;
  const maxC = json.daily?.temperature_2m_max?.[0] ?? tempC;
  const minC = json.daily?.temperature_2m_min?.[0] ?? tempC;

  if (typeof tempC !== 'number' || !Number.isFinite(tempC)) {
    throw new Error('Dữ liệu thời tiết thiếu nhiệt độ hiện tại');
  }

  const mapped = mapWmoCode(code, isDay);

  return {
    tempC,
    minC: typeof minC === 'number' ? minC : tempC,
    maxC: typeof maxC === 'number' ? maxC : tempC,
    conditionText: mapped.text,
    conditionIcon: mapped.icon,
    locationName: location.name,
    lat: location.lat,
    lon: location.lon,
    timezone: location.timezone,
    isDay,
  };
}
