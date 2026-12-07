// Nearby airspace structures from openAIP (https://www.openaip.net). Requires OPENAIP_API_KEY.
import { getJson, ok, unavailable, guard } from './http.js';

const SOURCE = { name: 'Airspace', provider: 'openAIP', url: 'https://www.openaip.net', kind: 'reference' };
export const airspaceConfigured = () => !!process.env.OPENAIP_API_KEY;

const TYPES = ['Other', 'Restricted', 'Danger', 'Prohibited', 'CTR', 'TMZ', 'RMZ', 'TMA', 'TRA', 'TSA', 'FIR', 'UIR', 'ADIZ', 'ATZ', 'MATZ', 'Airway', 'MTR', 'Alert area', 'Warning area', 'Protected area', 'HTZ', 'Gliding sector', 'TRP', 'TIZ', 'TIA', 'MTA', 'CTA', 'ACC sector', 'Aerial sporting', 'Low overflight restriction', 'MRT', 'TFR', 'VFR sector', 'FIS sector', 'LTA', 'UTA', 'MCTR'];
const CLASSES = { 0: 'A', 1: 'B', 2: 'C', 3: 'D', 4: 'E', 5: 'F', 6: 'G', 8: 'Unclassified' };
const limit = (l) => {
  if (!l) return '';
  if (l.unit === 6) return `FL${String(l.value).padStart(3, '0')}`;
  if (l.value === 0 && l.referenceDatum === 0) return 'GND';
  const unit = l.unit === 0 ? 'm' : 'ft';
  return `${l.value} ${unit} ${['AGL', 'AMSL', 'STD'][l.referenceDatum] || ''}`.trim();
};

export async function airspace(points) {
  if (!airspaceConfigured()) return unavailable(SOURCE, 'No airspace data provider is configured on this server. Consult current aeronautical charts and the AIP.');
  return guard(SOURCE, async () => {
    const pages = await Promise.all(points.map((p) =>
      getJson(`https://api.core.openaip.net/api/airspaces?pos=${p.lat},${p.lon}&dist=${Math.round((p.radiusNm || 25) * 1852)}&limit=100`,
        { headers: { 'x-openaip-api-key': process.env.OPENAIP_API_KEY }, ttlMs: 86_400_000 })));
    const seen = new Map();
    pages.forEach((page, i) => {
      for (const a of page.items || []) {
        if (seen.has(a._id)) { seen.get(a._id).near.push(points[i].id); continue; }
        seen.set(a._id, {
          id: a._id, name: a.name, type: TYPES[a.type] || 'Other', cls: CLASSES[a.icaoClass] || '',
          lower: limit(a.lowerLimit), upper: limit(a.upperLimit), country: a.country || '',
          activity: a.activity ?? null, onDemand: !!a.onDemand, onRequest: !!a.onRequest, byNotam: !!a.byNotam,
          near: [points[i].id],
        });
      }
    });
    return ok(SOURCE, [...seen.values()].filter((a) => !['FIR', 'UIR', 'Airway', 'ACC sector'].includes(a.type)));
  });
}
