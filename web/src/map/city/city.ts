// The 3D city of Türkiye on the main map: decides what to load, and owns the layers, the button and the card.
import * as maplibregl from 'maplibre-gl';
import type { Map as MlMap } from 'maplibre-gl';
import { onLangChange } from '../../i18n';
import { isLite, slowNetwork } from '../../app/perf';
import { TERRAIN } from '../style';
import { firstSymbolId } from '../overlays';
import { yearRule } from './built';
import { buildingCard } from './card';
import { CityControl, type CityStatus } from './CityControl';
import { CITY_LAYER, CityLayer } from './cityLayer';
import { inTurkiye, tileAt } from './constants';
import { TileLoader } from './loader';
import { Streets } from './streets';
import { CITY_ZOOM, tileKey, tilesToDrop, wantedTiles } from './tilePlan';
import type { CityTile } from './buildTile';

const KEY = 'gsar-city';
/** The button is of no use on the whole-globe view. */
const BUTTON_ZOOM = 9;
/** Closest view and lowest camera angle while the city is shown: street level. */
export const STREET_ZOOM = 20.5;
const STREET_PITCH = 80;
const FLAT = 20;
const RETRY_MS = 15_000;
const CREDIT = '<a href="https://overturemaps.org" target="_blank" rel="noopener">Buildings: Overture Maps Foundation</a>, © OpenStreetMap contributors, Microsoft, Google · Built-up years: WSF Evolution © DLR (CC BY 4.0)';

/** A touch screen as small as a phone's, upright or on its side. */
const PHONE = '(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 500px)';
/** The visitor's last choice. Until there is one: on, but off on a phone, where a city takes more memory than a page may use. */
const remembered = (): boolean => {
  const usual = !window.matchMedia(PHONE).matches;
  try { const v = localStorage.getItem(KEY); return v === null ? usual : v !== '0'; } catch { return usual; }
};
/** Fewer tiles on a computer that is probably weaker: a tile holds up to 17,000 buildings. */
const mostTiles = (): number => { const n = navigator as Navigator & { deviceMemory?: number; connection?: Parameters<typeof slowNetwork>[0] }; return (n.hardwareConcurrency ?? 8) < 8 || (n.deviceMemory ?? 8) < 8 || slowNetwork(n.connection) ? 4 : 9; };

export interface CityOptions { reducedMotion: () => boolean; onError: (source: string) => void; onLimits: () => void }

export class City {
  private on = remembered();
  private allowed = true;
  private year: number | 'before' | null = null;
  private yearTimer = 0;
  private loader: TileLoader | null = null;
  private layer: CityLayer | null = null;
  private streets: Streets | null = null;
  private popup: maplibregl.Popup | null = null;
  private broken = false;
  private wanted: string[] = [];
  private readonly loaded = new Map<string, CityTile>();
  private readonly failed = new Map<string, number>();
  private readonly most = mostTiles();
  private readonly basePitch: number;
  private readonly control = new CityControl({ toggle: () => this.toggle(), tilt: () => this.map.easeTo({ pitch: 62, duration: this.o.reducedMotion() ? 0 : 900 }) });
  private readonly offLang: () => void;
  private readonly update = () => this.sync();

  constructor(private readonly map: MlMap, private readonly o: CityOptions) {
    this.basePitch = map.getMaxPitch();
    map.addControl(this.control, 'bottom-left');
    map.on('moveend', this.update);
    this.offLang = onLangChange(() => this.streets?.relabel());
    this.sync();
  }

  /** Investigations and the radar lens need a clear view of their own imagery, so the city steps aside. */
  setAllowed(allowed: boolean): void { if (allowed !== this.allowed) { this.allowed = allowed; this.sync(); } }

  /** The year on the timeline. Old years rebuild the city with only what stood then, once the slider rests. */
  setYear(year: number | null): void {
    window.clearTimeout(this.yearTimer);
    const rule = yearRule(year);
    if (rule === this.year) return;
    this.yearTimer = window.setTimeout(() => {
      this.year = rule;
      this.popup?.remove();
      this.stop();
      this.failed.clear();
      this.sync();
      this.o.onLimits();
    }, 300);
  }

  /** How close the camera may go here, or null for the map's own limit. */
  zoomLimit(): number | null {
    const c = this.map.getCenter();
    return this.active() && inTurkiye(c.lng, c.lat) ? STREET_ZOOM : null;
  }

  private active(): boolean { return this.on && this.allowed && !this.broken && this.year !== 'before'; }

  private toggle(): void {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? '1' : '0'); } catch { /* storage blocked: applies to this visit */ }
    this.failed.clear();
    this.sync();
    this.o.onLimits();
    if (this.on && this.map.getPitch() < FLAT && this.map.getZoom() >= CITY_ZOOM) this.map.easeTo({ pitch: 62, duration: this.o.reducedMotion() ? 0 : 900 });
  }

  private sync(): void {
    const { map } = this, c = map.getCenter(), here = inTurkiye(c.lng, c.lat);
    const list = this.active() ? wantedTiles(c.lng, c.lat, map.getZoom(), this.most) : [];
    this.wanted = list.map((t) => tileKey(t.x, t.y));
    if (list.length && !this.layer) this.start();
    if (!this.active()) this.stop();
    for (const key of tilesToDrop([...this.loaded.keys()], this.wanted, ...tileAt(c.lng, c.lat), this.most)) this.drop(key);
    const now = performance.now();
    this.loader?.want(list.map((t) => ({ key: tileKey(t.x, t.y), request: {
      ...t, exaggeration: map.getTerrain()?.exaggeration ?? TERRAIN.exaggeration,
      ...(typeof this.year === 'number' ? { year: this.year, builtBase: new URL('data/built/', document.baseURI).href } : {}),
    } }))
      .filter(({ key }) => !this.loaded.has(key) && now - (this.failed.get(key) ?? -Infinity) > RETRY_MS));
    const pitch = this.active() && here && map.getZoom() >= CITY_ZOOM ? STREET_PITCH : this.basePitch;
    if (map.getMaxPitch() !== pitch) map.setMaxPitch(pitch);
    this.showStatus();
  }

  private status(): CityStatus {
    const c = this.map.getCenter(), z = this.map.getZoom();
    if (!this.allowed || this.broken || !inTurkiye(c.lng, c.lat) || z < BUTTON_ZOOM) return 'hidden';
    if (!this.on) return 'off';
    if (this.year === 'before') return 'before';
    if (z < CITY_ZOOM) return 'far';
    if (this.loader?.pending) return 'loading';
    if (this.wanted.some((k) => this.failed.has(k))) return 'failed';
    return this.wanted.some((k) => this.loaded.get(k)?.tops.length) ? 'ready' : 'empty';
  }
  private showStatus(): void { this.control.show(this.status(), this.map.getPitch() < FLAT); }

  private start(): void {
    const before = firstSymbolId(this.map);
    this.streets = new Streets(this.map, before);
    this.layer = new CityLayer((message) => { this.broken = true; console.warn('[map:city]', message); this.o.onError('3D city'); window.setTimeout(this.update); });
    this.map.addLayer(this.layer, before);
    this.loader = new TileLoader({
      tile: (key, t) => {
        this.failed.delete(key);
        if (this.wanted.includes(key) && this.layer && this.streets) { this.loaded.set(key, t); this.layer.add(key, t); this.streets.add(key, t); }
        window.setTimeout(() => this.showStatus());
      },
      failed: (key, message) => {
        console.warn(`[map:city] tile ${key} failed`, message);
        this.failed.set(key, performance.now());
        window.setTimeout(() => this.showStatus());
      },
    }, 2);
    this.credit(true);
  }

  private credit(show: boolean): void {
    if (show && !this.map.getSource('city-credit')) {
      // MapLibre lists the credit of a source only while a layer uses it
      this.map.addSource('city-credit', { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: CREDIT });
      this.map.addLayer({ id: 'city-credit', type: 'circle', source: 'city-credit' });
    } else if (!show && this.map.getSource('city-credit')) { this.map.removeLayer('city-credit'); this.map.removeSource('city-credit'); }
  }

  private drop(key: string): void { this.loaded.delete(key); this.layer?.drop(key); this.streets?.drop(key); }

  private stop(): void {
    if (!this.layer) return;
    this.popup?.remove();
    this.loader?.stop();
    this.streets?.remove();
    if (this.map.getLayer(CITY_LAYER)) this.map.removeLayer(CITY_LAYER);
    this.credit(false);
    this.loaded.clear();
    this.layer = this.streets = this.loader = null;
  }

  /** A click on the map that hit no marker: opens the card of the building there, if any. */
  async click(e: { point: { x: number; y: number }; lngLat: maplibregl.LngLat }): Promise<void> {
    const layer = this.layer;
    if (!layer || this.map.getZoom() < CITY_ZOOM) return;
    const hit = await layer.pickAt(e.point.x, e.point.y);
    this.popup?.remove();
    if (!hit || layer !== this.layer) return;
    layer.select(hit);
    const popup = new maplibregl.Popup({ maxWidth: '260px', className: 'city-popup' }).setLngLat(e.lngLat).setDOMContent(buildingCard(hit)).addTo(this.map);
    popup.once('close', () => { if (this.popup === popup) this.popup = null; layer.select(null); });
    this.popup = popup;
  }

  destroy(): void {
    window.clearTimeout(this.yearTimer);
    this.offLang();
    this.map.off('moveend', this.update);
    this.stop();
  }
}

/** Not in lite mode: software-drawn graphics cannot show thousands of buildings. */
export const attachCity = (map: MlMap, o: CityOptions): City | null => (isLite() ? null : new City(map, o));
