// Real fire detections of one month as map points: NASA MODIS thermal anomalies (via GIBS WMS), one picture every 3 days of
// the month, read pixel by pixel and merged into 0.5-degree cells. The map then draws them as burning regions.
const W = 2048, H = 1024;

export interface FirePoint { lon: number; lat: number; n: number }

async function dayPoints(day: string, signal: AbortSignal): Promise<{ lon: number; lat: number }[]> {
  const url = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=MODIS_Combined_Thermal_Anomalies_All&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=${W}&HEIGHT=${H}&FORMAT=image/png&TRANSPARENT=true&TIME=${day}`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const bmp = await createImageBitmap(await res.blob());
  const c = new OffscreenCanvas(W, H);
  const g = c.getContext('2d');
  if (!g) return [];
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, W, H).data;
  const out: { lon: number; lat: number }[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) out.push({ lon: -180 + ((x + 0.5) * 360) / W, lat: 90 - ((y + 0.5) * 180) / H });
  return out;
}

export async function loadFirePoints(year: number, month: number, signal: AbortSignal): Promise<FirePoint[]> {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const days: string[] = [];
  for (let d = 1; d <= last; d += 3) days.push(`${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  const lists = await Promise.all(days.map((d) => dayPoints(d, signal).catch(() => [] as { lon: number; lat: number }[])));
  const cells = new Map<string, FirePoint>();
  for (const p of lists.flat()) {
    const k = `${Math.round(p.lon / 0.5)},${Math.round(p.lat / 0.5)}`;
    const c = cells.get(k);
    if (c) c.n++; else cells.set(k, { lon: Math.round(p.lon / 0.5) * 0.5, lat: Math.round(p.lat / 0.5) * 0.5, n: 1 });
  }
  // a lone detection is often noise or a single small burn: keep only cells where fire was seen repeatedly
  return [...cells.values()].filter((c) => c.n >= 20);
}
