// Downloads the OurAirports public-domain dataset (airports, runways, frequencies, countries) into data/ourairports.
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://davidmegginson.github.io/ourairports-data/';
const FILES = ['airports.csv', 'runways.csv', 'airport-frequencies.csv', 'countries.csv'];
const dir = path.resolve('data/ourairports');
fs.mkdirSync(dir, { recursive: true });

for (const f of FILES) {
  process.stdout.write(`Downloading ${f} ... `);
  const res = await fetch(BASE + f);
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(path.join(dir, f), text);
  console.log(`${(text.length / 1e6).toFixed(1)} MB`);
}
fs.writeFileSync(path.join(dir, 'fetched-at.txt'), new Date().toISOString());
console.log('Done. Restart the server to load the new data.');
