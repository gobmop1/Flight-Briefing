// Winds and temperatures aloft from numerical weather prediction (Open-Meteo, best-match model).
// Clearly labelled in the app as model guidance, not an official aviation winds-aloft forecast.
import { getJson, ok, unavailable, guard } from './http.js';

const LEVELS = [925, 850, 700, 600, 500, 400, 300];
const SOURCE = { name: 'Winds & temperatures aloft', provider: 'Open-Meteo (NWP model data)', url: 'https://open-meteo.com/en/docs', kind: 'model' };

export const windsAloft = (points, startIso, endIso) => guard(SOURCE, async () => {
  if (!points.length) return unavailable(SOURCE, 'Airport positions are unknown, so winds aloft could not be requested.');
  const vars = LEVELS.flatMap((l) => [`wind_speed_${l}hPa`, `wind_direction_${l}hPa`, `temperature_${l}hPa`, `geopotential_height_${l}hPa`]);
  const start = new Date(startIso); start.setUTCMinutes(0, 0, 0);
  const end = new Date(Math.max(new Date(endIso).getTime(), start.getTime() + 3600e3));
  const day = (d) => d.toISOString().slice(0, 10);
  const url = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({
    latitude: points.map((p) => p.lat.toFixed(4)).join(','),
    longitude: points.map((p) => p.lon.toFixed(4)).join(','),
    hourly: vars.join(','), wind_speed_unit: 'kn', timezone: 'GMT',
    start_date: day(start), end_date: day(end),
  });
  const data = await getJson(url, { ttlMs: 900_000 });
  const list = Array.isArray(data) ? data : [data];
  const items = list.map((d, i) => {
    const times = d.hourly?.time || [];
    // pick hourly steps covering the flight window (max 6)
    const idx = times.map((t, k) => [new Date(t + 'Z').getTime(), k]).filter(([t]) => t >= start.getTime() - 3600e3 && t <= end.getTime() + 3600e3).map(([, k]) => k);
    const steps = (idx.length ? idx : [0]).filter((_, n, a) => a.length <= 6 || n % Math.ceil(a.length / 6) === 0).slice(0, 6);
    return {
      id: points[i].id, lat: points[i].lat, lon: points[i].lon,
      model: d.generationtime_ms != null ? 'best_match' : '',
      times: steps.map((k) => new Date(times[k] + 'Z').toISOString()),
      levels: LEVELS.map((l) => ({
        hPa: l,
        heightFt: steps.map((k) => mToFt(d.hourly[`geopotential_height_${l}hPa`]?.[k])),
        dir: steps.map((k) => d.hourly[`wind_direction_${l}hPa`]?.[k] ?? null),
        kt: steps.map((k) => d.hourly[`wind_speed_${l}hPa`]?.[k] ?? null),
        temp: steps.map((k) => d.hourly[`temperature_${l}hPa`]?.[k] ?? null),
      })),
    };
  });
  return ok(SOURCE, items);
});

const mToFt = (m) => (m == null ? null : Math.round((m * 3.28084) / 100) * 100);
