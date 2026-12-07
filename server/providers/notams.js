// NOTAMs from the FAA NOTAM API (https://api.faa.gov/s/), which covers US and many international locations.
// Requires FAA_NOTAM_CLIENT_ID / FAA_NOTAM_CLIENT_SECRET. Without them the section is reported as unavailable.
import { getJson, ok, unavailable, guard } from './http.js';

const SOURCE = { name: 'NOTAM', provider: 'FAA NOTAM API', url: 'https://api.faa.gov/s/', kind: 'official' };
const API = 'https://external-api.faa.gov/notamapi/v1/notams';
export const notamConfigured = () => !!(process.env.FAA_NOTAM_CLIENT_ID && process.env.FAA_NOTAM_CLIENT_SECRET);

export async function notams(ids, area) {
  if (!notamConfigured()) {
    return unavailable(SOURCE, 'No NOTAM provider is configured on this server. Obtain NOTAMs from your official AIS before flight.');
  }
  return guard(SOURCE, async () => {
    const headers = { client_id: process.env.FAA_NOTAM_CLIENT_ID, client_secret: process.env.FAA_NOTAM_CLIENT_SECRET };
    const queries = ids.map((id) => `${API}?responseFormatType=geoJson&pageSize=1000&icaoLocation=${encodeURIComponent(id)}`);
    if (area) {
      queries.push(`${API}?responseFormatType=geoJson&pageSize=1000&locationLatitude=${area.lat}&locationLongitude=${area.lon}&locationRadius=${Math.min(100, area.radiusNm || 25)}`);
    }
    const pages = await Promise.all(queries.map((q) => getJson(q, { headers, ttlMs: 300_000 })));
    const seen = new Map();
    for (const page of pages) for (const f of page.items || []) {
      const n = f.properties?.coreNOTAMData?.notam;
      if (!n) continue;
      const icao = (f.properties.coreNOTAMData.notamTranslation || []).find((t) => t.type === 'ICAO')?.formattedText;
      const item = {
        id: n.id || `${n.location}-${n.number}`, number: n.number, series: n.series || '', type: n.type || 'N',
        location: n.icaoLocation || n.location, issued: n.issued || null,
        start: n.effectiveStart || null,
        end: n.effectiveEnd && n.effectiveEnd !== 'PERM' ? n.effectiveEnd : null,
        permanent: n.effectiveEnd === 'PERM', estimated: /EST/i.test(n.effectiveEnd || '') || !!n.estimatedEnd,
        qcode: n.selectionCode || '', schedule: n.schedule || '', lower: n.minimumFL || '', upper: n.maximumFL || '',
        text: n.text || '', raw: icao || n.text || '', classification: n.classification || '',
        coordinates: n.coordinates || '', radius: n.radius || '', fromArea: false,
      };
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
    return ok(SOURCE, [...seen.values()], { note: 'An empty result does not confirm that no NOTAMs exist. Verify with your official AIS.' });
  });
}
