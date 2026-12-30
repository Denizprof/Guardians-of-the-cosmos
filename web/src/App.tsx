import { stopSpin } from './map/placeData';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import MapView from './map/MapView';
import { isOnLand } from './map/land';
import { MapTools } from './map/MapTools';
import type { Map as MlMap } from 'maplibre-gl';
import SearchBox from './components/SearchBox';
import Filters from './components/Filters';
import { historyBordersYear } from './map/historyBorders';
import { bigFireEvents } from './data/bigFires';
import { loadFirePoints, type FirePoint } from './data/fireYear';
import ForecastPanel from './components/ForecastPanel';
import { FORECASTS } from './data/forecasts';
import EventPanel from './components/EventPanel';
import IntroPanel from './components/IntroPanel';
import AssistantSidePanel from './components/AssistantSidePanel';
import ContextPanel from './components/ContextPanel';
import InspectPanel from './components/InspectPanel';
import type { Box } from './inspect';
import CategoryExplorer, { CATALOG_FOR } from './components/CategoryExplorer';
import { PHOTO_FIRST, lookOf } from './map/oldEarth';
import Feedback from './components/Feedback';
import HistoryTimeline, { historyOverlay, FIRE_PIXEL_FIRST, FIRE_PIXEL_LAST } from './components/HistoryTimeline';
import Timeline from './components/Timeline';
import SarLens, { type LensGeometry } from './components/SarLens';
import { IconAsk, IconFilters, IconInspect, IconInvestigations, IconLayers, IconLesson, IconLens, IconProbe, IconSim, IconTools, IconWeather } from './components/icons';
import SimLab from './components/sim/SimLab';
import SimTimeline from './components/sim/SimTimeline';
import SimHelp from './components/sim/SimHelp';
import { topicForCategory, type HelpExample } from './sim/helpContent';
import { simStore } from './sim/store';
import { zoneRadiusAt } from './sim/time';
import { depthToDataUrl, frameAt } from './sim/floodRender';
import { cinemaFor } from './map/cinema';
import type { SimOverlay } from './map/MapView';
import Hint from './components/Hint';
import { InvestigationsMenu } from './components/Investigations';
import { readHash } from './app/readHash';
import { markIntroSeen, shouldShowIntro } from './app/introSeen';
import Welcome from './components/Welcome';
import FrontPage from './components/FrontPage';
import Tutorial, { type TutorialState } from './components/Tutorial';
import LangSwitch from './components/LangSwitch';
import { useIsMobile, useViewportHeight } from './app/viewport';
import { useCatalogs } from './app/useCatalogs';
import { PANEL_W, useSwipe } from './app/useSwipe';
import { GROUPS, loadData, layerLabel, markerKey } from './lib';
import { loadLayerCatalog, toOverlay, type CatalogLayer } from './layers';
import LayersPanel, { type LayerState } from './components/LayersPanel';
import { nisarCoverage, type CoverageResult, type GeocodeHit } from './services';
import { EVENT_CONTENT, type Pin } from './content/explain';
import { radarOverlay } from './map/radarView';
import { chooseLite, isLite } from './app/perf';
import WeatherMap from './map/WeatherMap';
import GeoLesson, { type GeoTool } from './geo/GeoLesson';
import { lessonFromUrl } from './geo/course';
import { rainOverlay } from './map/weatherMap';
import { SAR_LENS_SOURCE, lensDateLabel } from './map/sarLens';
import type { Category, CompareMode, ContextEvent, SarEvent } from './types';

/** Stable empty list: a fresh [] per render would re-run MapView's pin effect on every App render. */
const NO_PINS: Pin[] = [];
const ALL_CATS: Category[] = GROUPS.flatMap((g) => g.categories);

/** What the on-demand side panel shows when no investigation is open. */
/** Where each activity's records are thin in time: shown under the year bar so an empty year is not read as "nothing happened". */
const GAP_NOTE: Partial<Record<Category, { before: number; text: string }>> = {
  flood: { before: 2000, text: 'Our flood records (GDACS) start in 2000, so earlier years show no floods here.' },
  wildfire: { before: 2003, text: 'Satellite fire detections here start in 2003, so earlier years show only the big named fires.' },
};

type PanelView = 'forecast' | 'none' | 'about' | 'probe' | 'context' | 'assistant' | 'inspect' | 'sim' | 'category';
const LESSONS: [string, [GeoTool, string][]][] = [
  ['See the whole Earth', [['sun', 'Day and night'], ['climatemap', 'Climate zones'], ['population', 'Population map'], ['plates', 'Plate boundaries']]],
  ['Explore a place', [['countries', 'Countries'], ['climate', 'Climate chart'], ['landforms', 'Mountains and rivers'], ['coords', 'Coordinates and time'], ['size', 'True size'], ['regions', 'Regions of Türkiye']]],
  ['Game and tasks', [['quiz', 'Find it on the map'], ['tasks', 'Lesson tasks']]],
];
type Popover = null | 'investigations' | 'filters' | 'layers' | 'lesson';

export default function App() {
  const [events, setEvents] = useState<SarEvent[]>([]);
  const [context, setContext] = useState<ContextEvent[]>([]);
  const [generated, setGenerated] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Where the globe is looking, for the assistant's "what am I viewing?". */
  const [mainMap, setMainMap] = useState<MlMap | null>(null);
  const [toolOn, setToolOn] = useState(false);
  /** The map tool switched on, and how often each one was really used (the tutorial watches both). */
  const [activeTool, setActiveTool] = useState('');
  const [toolUses, setToolUses] = useState<Record<string, number>>({});
  const onToolUse = useCallback((t: string) => setToolUses((s) => ({ ...s, [t]: (s[t] ?? 0) + 1 })), []);
  const [toolProgress, setToolProgress] = useState({ points: 0, loading: false, result: '', failed: false });
  const onToolProgress = useCallback((points: number, loading: boolean, result: string, failed: boolean) => setToolProgress({ points, loading, result, failed }), []);
  /** Questions sent to the assistant during this visit (the tutorial's last step waits for one). */
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    const count = () => setAsked((n) => n + 1);
    window.addEventListener('gsar:asked', count);
    return () => window.removeEventListener('gsar:asked', count);
  }, []);
  const [mapView, setMapView] = useState<{ center: [number, number]; zoom: number; bbox: [number, number, number, number] } | null>(null);
  const [contextError, setContextError] = useState<string | null>(null);
  const [layersError, setLayersError] = useState<string | null>(null);
  const [mapErrors, setMapErrors] = useState<Set<string>>(() => new Set());
  const onMapError = useCallback((where: 'globe' | 'lens', source: string) => {
    const label =
      where === 'lens' ? 'SAR lens radar tiles'
      : source.startsWith('satellite') ? 'satellite imagery'
      : source === 'dem' ? 'terrain'
      : source === 'openmaptiles' ? 'labels and borders'
      : source.startsWith('ov-') ? `satellite layer "${source.slice(3)}"`
      : source === 'coverage-browse' ? 'NISAR browse picture of the selected product'
      : source.startsWith('sar-') ? 'NISAR investigation image'
      : source;
    setMapErrors((s) => (s.has(label) ? s : new Set(s).add(label)));
  }, []);

  const init = useMemo(readHash, []);
  const [selectedId, setSelectedId] = useState<string | null>(init.event);
  // Front page: a screen of its own on a first visit to the landing view (a link to an investigation skips it).
  const [frontOpen, setFrontOpen] = useState(() => !lessonFromUrl(location.search) && shouldShowIntro(init));
  // Guided tour: opened from the front page or from About.
  const [introOpen, setIntroOpen] = useState(false);
  // Interactive tutorial: a coach card over the live tool (from the front page or About).
  const [tutorialOn, setTutorialOn] = useState(false);
  /** Raised on every start, so starting again from About begins at step 1. */
  const [tutorialRun, setTutorialRun] = useState(0);
  /** Raised to switch every map tool off and clear its drawings (a tutorial chapter begins). */
  const [toolsKey, setToolsKey] = useState(0);
  /** Raised to switch the map tool in use off and keep its drawings (the probe takes the clicks now). */
  const [toolsOff, setToolsOff] = useState(0);
  const [beforeId, setBeforeId] = useState<string | null>(init.b);
  const [afterId, setAfterId] = useState<string | null>(init.a);
  const [mode, setMode] = useState<CompareMode>(init.mode ?? 'swipe');
  const [level, setLevel] = useState<'simple' | 'scientific'>(init.lvl ?? 'simple');
  const [overlayOpacity, setOverlayOpacity] = useState(0.5);
  const [slot, setSlot] = useState<'before' | 'after'>('after');
  const [activePin, setActivePin] = useState<string | null>(null);
  const [visible, setVisible] = useState<Set<Category>>(new Set(ALL_CATS));
  const [showContext, setShowContext] = useState(true);
  const [panelView, setPanelView] = useState<PanelView>('none');
  /** A link named an investigation that is not in the data: said on screen, never a silent blank globe. */
  const [missingId, setMissingId] = useState<string | null>(null);
  const [ctxSel, setCtxSel] = useState<ContextEvent | null>(null);
  const [popover, setPopover] = useState<Popover>(null);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [coverageMode, setCoverageMode] = useState(false);
  /** Inspect area: while on, a drag on the globe selects a box; the box stays while its panel is open. */
  const [inspectMode, setInspectMode] = useState(false);
  const [inspectBox, setInspectBox] = useState<Box | null>(null);
  const [coverage, setCoverage] = useState<CoverageResult | null>(null);
  /** Coverage probe: the one product shown on the map. A new probe result starts on its newest product. */
  const [coverageScene, setCoverageScene] = useState<string | null>(null);
  useEffect(() => setCoverageScene(coverage?.granules[0]?.scene ?? null), [coverage]);
  const [coverageState, setCoverageState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const [flyTo, setFlyTo] = useState<{ lon: number; lat: number; zoom?: number; bbox?: [number, number, number, number]; nonce: number } | null>(null);
  const isMobile = useIsMobile();
  const viewportH = useViewportHeight();
  const [years, setYears] = useState<[number, number]>([1900, new Date().getUTCFullYear()]);
  const [probe, setProbe] = useState<{ lon: number; lat: number; date: string | null; precision?: string | null } | null>(null);
  const [catalogLayers, setCatalogLayers] = useState<CatalogLayer[]>([]);
  const [layerState, setLayerState] = useState<Record<string, LayerState>>({});
  const layersNow = useRef(layerState);
  layersNow.current = layerState;
  const [lensOn, setLensOn] = useState(false);
  // ---- Planetary Simulation Lab
  const sims = useSyncExternalStore(simStore.subscribe, simStore.get);
  const activeSim = sims.scenarios.find((s) => s.id === sims.activeId) ?? null;
  const [simPick, setSimPick] = useState(false);
  const [simPicked, setSimPicked] = useState<{ lat: number; lon: number; nonce: number } | null>(null);
  const [simT, setSimT] = useState(0);
  const [simHidden, setSimHidden] = useState(false);
  // the Simulation Lab guide (help page) and an example it hands to the Lab
  const [helpTopic, setHelpTopic] = useState<string | null>(null);
  const [tryExample, setTryExample] = useState<{ category: HelpExample['category']; params: Record<string, unknown>; nonce: number } | null>(null);
  // a new or re-selected scenario shows its final state; Play replays it from before the event
  // a meteor or an earthquake starts from the beginning so the cinematic plays (the time bar auto-plays it)
  const cinematic = !!activeSim && cinemaFor(activeSim.result, 0) !== null;
  useEffect(() => {
    if (!activeSim) return;
    const [t0, t1] = activeSim.result.timeSpan;
    setSimT(cinemaFor(activeSim.result, 0) ? (activeSim.result.engine === 'impact' ? t0 : Math.max(t0, -2)) : t1);
    setSimHidden(false);
  }, [activeSim]);
  // a simulation the assistant ran: bring the globe to it (the Lab flies there itself)
  useEffect(() => {
    if (!sims.openNonce) return;
    const r = simStore.active()?.result;
    if (!r) return;
    const zoom = r.engine === 'flood' ? 10.5 : r.engine === 'tsunami' ? 4 : r.engine === 'volcano' ? 6 : r.engine === 'wildfire' ? 11 : r.engine === 'earthquake' ? 6 : r.engine === 'climate' ? 1.6 : 5;
    setFlyTo({ lon: r.location.lon, lat: r.location.lat, zoom, nonce: Date.now() });
  }, [sims.openNonce]);
  const simOverlay = useMemo<SimOverlay | null>(() => {
    if (!activeSim || simHidden) return null;
    const r = activeSim.result;
    return {
      lat: r.location.lat, lon: r.location.lon,
      cinema: cinemaFor(r, simT),
      zones: r.zones.map((z) => ({ id: z.id, label: `${z.label} · ${z.radiusKm < 10 ? z.radiusKm.toFixed(1) : Math.round(z.radiusKm)} km`, severity: z.severity, radiusKm: z.radiusKm, currentKm: zoneRadiusAt(z, simT) })),
      raster: r.raster ? (() => { const f = frameAt(r.raster, simT); const url = depthToDataUrl(f.depth, r.raster.nx, r.raster.ny, r.raster.kind); return url ? { url, corners: r.raster.corners, ...(r.engine === 'climate' ? { opacity: 0.62 } : {}) } : null; })() : null,
      compare: sims.scenarios.filter((s) => s.id !== activeSim.id && !s.result.raster).flatMap((s) => s.result.zones.slice(0, 1).map((z) => ({ lat: s.result.location.lat, lon: s.result.location.lon, radiusKm: z.radiusKm, label: s.name }))),
    };
  }, [activeSim, sims.scenarios, simT, simHidden]);
  const [lensFull, setLensFull] = useState(false);
  const [lensChoice, setLensChoice] = useState<'base' | 'nisar'>('base');
  const appRef = useRef<HTMLDivElement>(null);
  const lensGeometry = useRef<LensGeometry | null>(null);

  useEffect(() => {
    loadLayerCatalog()
      .then(setCatalogLayers)
      .catch((e: unknown) => {
        setCatalogLayers([]);
        setLayersError(e instanceof Error ? e.message : 'unknown error');
      });
  }, []);

  /** The year the history slider shows; null keeps today's map. */
  const [faults, setFaults] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [predictOn, setPredictOn] = useState(false);
  const [forecastId, setForecastId] = useState<string | null>(null);
  const [historyYear, setHistoryYear] = useState<number | null>(null);
  const [radarView, setRadarView] = useState(false);
  const [weatherMap, setWeatherMap] = useState(false);
  const [geo, setGeo] = useState<GeoTool | null>(() => lessonFromUrl(location.search)); // a teacher's link opens its tool
  const [compareYear, setCompareYear] = useState<number | null>(null);
  const [feedback, setFeedback] = useState(false);
  const [activeCat, setActiveCat] = useState<Category | null>(null);
  const [fireMonth, setFireMonth] = useState(8);
  const [firePoints, setFirePoints] = useState<FirePoint[]>([]);
  useEffect(() => {
    if (activeCat !== 'wildfire' || !historyYear || historyYear < FIRE_PIXEL_FIRST || historyYear > FIRE_PIXEL_LAST) { setFirePoints([]); return; }
    const ac = new AbortController();
    setFirePoints([]);
    loadFirePoints(historyYear, fireMonth, ac.signal).then((p) => { if (!ac.signal.aborted) setFirePoints(p); }).catch(() => {});
    return () => ac.abort();
  }, [activeCat, historyYear, fireMonth]);
  const tileOverlays = useMemo(
    () => [
      ...[historyYear && historyOverlay(Math.min(historyYear, 2025))].filter((o) => !!o),
      ...(radarView ? [radarOverlay()] : []),
      ...(weatherMap ? [rainOverlay()] : []),
      ...catalogLayers.filter((l) => layerState[l.id]?.on).map((l) => toOverlay(l, layerState[l.id].date, layerState[l.id].opacity)),
    ],
    [catalogLayers, layerState, historyYear, radarView, weatherMap]
  );

  const comparing = compareYear !== null && historyYear !== null && historyYear >= PHOTO_FIRST && !radarView && !selectedId;
  /** The right-hand map while two years are compared: the same layers with the other year's picture. */
  const tileOverlaysB = useMemo(
    () => (comparing ? [historyOverlay(compareYear!)!, ...tileOverlays.filter((o) => o.id !== 'history-truecolor')] : null),
    [comparing, compareYear, tileOverlays]
  );

  const { activeCatalogs, catalogEvents, catalogErrors, catalogRetrieved, catalogLimits, catalogCounts, onToggleCatalog } = useCatalogs();
  /** The slider ends at the latest year that has data for the chosen activity (2025 when nothing newer is known). */
  const [dataMinYear, dataMaxYear] = useMemo((): [number, number] => {
    const cid = activeCat ? CATALOG_FOR[activeCat] : undefined;
    const evs = cid ? catalogEvents[cid] : undefined;
    if (!activeCat) return [1900, 2025]; // nothing chosen: the whole picture range
    let lo = 9999, hi = 2025;
    if (evs) for (const e of evs) { const y = new Date(e.date).getUTCFullYear(); if (Number.isNaN(y)) continue; if (y < lo) lo = y; if (y > hi && y <= new Date().getUTCFullYear()) hi = y; }
    if (activeCat === 'wildfire') lo = 2000; // the big-fire list starts in 2000; the catalog only holds the last day
    if (lo === 9999) lo = 2001; // no year catalog (e.g. forest loss): the satellite era
    return [Math.max(1900, lo), hi];
  }, [activeCat, catalogEvents]);
  useEffect(() => {
    if (historyYear === null) return;
    if (historyYear > dataMaxYear) setHistoryYear(dataMaxYear);
    else if (historyYear < dataMinYear) setHistoryYear(dataMinYear);
  }, [dataMinYear, dataMaxYear, historyYear]);
  /** Choosing a history year switches on every event catalog (earthquakes, eruptions, tsunamis, floods) so that year's events can show. */
  const onHistoryYear = useCallback(
    (y: number | null) => {
      setHistoryYear(y);
      if (y !== null) for (const cid of new Set(Object.values(CATALOG_FOR))) if (cid && !activeCatalogs.has(cid)) onToggleCatalog(cid);
    },
    [activeCatalogs, onToggleCatalog]
  );

  // everything shown as reported/context markers: recent EONET/USGS + active catalogs, filtered by year
  const mapContext = useMemo(() => {
    // De-duplicate by id (context.json and the USGS catalog both emit usgs-<id>): one marker per event,
    // preferring the catalog record (it carries the fuller fields), so counts and clicks are not doubled.
    const byId = new Map<string, ContextEvent>();
    // (keyed by markerKey: the same GDACS flood arrives under different ids from the feed and from the catalog)
    for (const id of activeCatalogs) for (const e of catalogEvents[id] ?? []) if (!byId.has(markerKey(e))) byId.set(markerKey(e), e);
    if (showContext && !historyYear) for (const e of context) if (!byId.has(markerKey(e))) byId.set(markerKey(e), e);
    if (historyYear && activeCat === 'wildfire') for (const e of bigFireEvents(historyYear)) byId.set(e.id, e);
    const all = [...byId.values()];
    // the history slider shows exactly one year of recorded events
    const [y0, y1] = historyYear ? [historyYear, historyYear] : years;
    return all.filter((e) => {
      const y = new Date(e.date).getUTCFullYear();
      // live fire detections (last 24 h) belong to "now": they stay visible on the latest years instead of vanishing
      if (e.category === 'wildfire' && !e.id.startsWith('bigfire-') && (!historyYear || historyYear >= 2026)) return true;
      // with the flood activity chosen and no year picked, only the latest year (matches the blue regions)
      if (activeCat === 'flood' && e.category === 'flood' && !historyYear) return y >= 2025;
      return Number.isNaN(y) || (y >= y0 && y <= y1);
    });
  }, [context, showContext, activeCatalogs, catalogEvents, years, historyYear, activeCat]);
  const mapContextRef = useRef(mapContext);
  mapContextRef.current = mapContext;

  useEffect(() => {
    loadData()
      .then((d) => {
        setEvents(d.events);
        setContext(d.context);
        setContextError(d.contextError);
        setGenerated(d.generated);
      })
      .catch((e) => setLoadError(String(e.message || e)));
  }, []);

  const selected = useMemo(() => events.find((e) => e.id === selectedId) ?? null, [events, selectedId]);
  const before = selected?.layers.find((l) => l.id === beforeId) ?? null;
  const after = selected?.layers.find((l) => l.id === afterId) ?? null;

  // A link to an investigation that does not exist (old or mistyped): say so and go to the landing view.
  // Declared before the URL-write effect, so the dead link is replaced and does not stay as a Back entry.
  const firstLink = useRef(true);
  useEffect(() => {
    if (!events.length) return;
    const first = firstLink.current;
    firstLink.current = false;
    if (!selectedId || selected) return;
    setMissingId(selectedId);
    setSelectedId(null);
    setBeforeId(null);
    setAfterId(null);
    if (readHash().event === selectedId) history.replaceState(null, '', '#/');
    // the link named nothing after all: a first visit gets the front page, as on the landing view
    if (first && !lessonFromUrl(location.search) && shouldShowIntro({ event: null })) setFrontOpen(true);
  }, [events.length, selectedId, selected]);

  // default before/after when an event opens (or the URL names unknown layers)
  useEffect(() => {
    if (!selected) return;
    // Prefer our measured (derived) layers when they exist; NASA browse images otherwise.
    const pick = (role: string) =>
      selected.layers.find((l) => l.role === role && l.kind !== 'browse') ?? selected.layers.find((l) => l.role === role);
    if (!before) setBeforeId(pick('before')?.id ?? selected.layers[0]?.id ?? null);
    if (!after) setAfterId(pick('after')?.id ?? selected.layers.at(-1)?.id ?? null);
  }, [selected, before, after]);

  // follow external hash changes (pasted/shared links, back/forward)
  useEffect(() => {
    const onHash = () => {
      // In-page anchors (e.g. assistant citation links "#asst-c-1") are not app routes.
      if (window.location.hash && !window.location.hash.startsWith('#/')) return;
      const h = readHash();
      setSelectedId(h.event);
      setBeforeId(h.b);
      setAfterId(h.a);
      if (h.mode) setMode(h.mode);
      if (h.lvl) setLevel(h.lvl);
      setActivePin(null);
      if (h.place) openPlace(h.place);
      if (h.event) {
        // a linked investigation takes the side panel over, exactly like opening it from the UI
        setPanelView('none');
        setCtxSel(null);
        setPopover(null);
        clearCoverageRef.current();
        // the reader asked for this investigation: it must not stay hidden behind the front page or the tour
        setFrontOpen(false);
        setIntroOpen(false);
        focusToolAfterFront.current = true;
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // a shared place link (#/p/lat,lon): open it once the data is there
  const linkedPlace = useRef(init.place);
  const runCoverageRef = useRef<(lon: number, lat: number) => unknown>(() => undefined);
  const openPlace = useCallback((at: { lat: number; lon: number }) => {
    setFrontOpen(false);
    setIntroOpen(false);
    setFlyTo({ lon: at.lon, lat: at.lat, zoom: 8, nonce: Date.now() });
    runCoverageRef.current(at.lon, at.lat);
  }, []);
  useEffect(() => {
    if (!events.length || !linkedPlace.current) return;
    openPlace(linkedPlace.current);
    linkedPlace.current = null;
  }, [events.length, openPlace]);

  // write URL state
  useEffect(() => {
    if (!events.length) return;
    const hash = selected
      ? `#/e/${selected.id}?${new URLSearchParams({ mode, b: beforeId ?? '', a: afterId ?? '', lvl: level })}`
      : panelView === 'probe' && probe
        ? `#/p/${probe.lat.toFixed(4)},${probe.lon.toFixed(4)}`
        : '#/';
    // a place link that is still waiting to be opened stays as it is
    if (!selected && linkedPlace.current) return;
    if (window.location.hash === hash) return;
    // Opening/closing an investigation is a navigation (Back returns to the globe);
    // mode/layer/level tweaks only replace the current entry.
    const curEvent = readHash().event;
    if (curEvent !== (selected?.id ?? null)) history.pushState(null, '', hash);
    else history.replaceState(null, '', hash);
  }, [events.length, selected, mode, beforeId, afterId, level, panelView, probe]);

  const covAbort = useRef<AbortController | null>(null);
  const clearCoverage = useCallback(() => {
    covAbort.current?.abort(); // a slow probe must not bring cleared results back
    setCoverage(null);
    setProbe(null);
    setCoverageState('idle');
    setCoverageError(null);
  }, []);
  const clearCoverageRef = useRef(clearCoverage);
  clearCoverageRef.current = clearCoverage;

  const focusToolAfterFront = useRef(false);
  const selectEvent = useCallback((id: string | null) => {
    setSelectedId(id);
    setBeforeId(null);
    setAfterId(null);
    setActivePin(null);
    setPanelCollapsed(false);
    if (id) {
      // an investigation takes the side panel over; probe results must not linger (or reappear on Back)
      setCoverageMode(false);
      setInspectMode(false);
      setInspectBox(null);
      setPanelView('none');
      setCtxSel(null);
      setPopover(null);
      clearCoverage();
    }
  }, [clearCoverage]);

  /** Close whatever the side panel is showing. */
  const closePanel = useCallback(() => {
    selectEvent(null);
    setPanelView('none');
    setCtxSel(null);
    setInspectBox(null);
    clearCoverage();
  }, [selectEvent, clearCoverage]);

  const runCoverage = useCallback(async (lon: number, lat: number, date: string | null = null, precision: string | null = null) => {
    setSelectedId(null);
    setCtxSel(null);
    setPanelView('probe');
    setPopover(null);
    setProbe({ lon, lat, date, precision });
    setCoverage(null);
    setCoverageState('loading');
    setCoverageError(null);
    setPanelCollapsed(false);
    covAbort.current?.abort();
    covAbort.current = new AbortController();
    try {
      const r = await nisarCoverage(lon, lat, covAbort.current.signal);
      setCoverage(r);
      setCoverageState('idle');
    } catch (e: any) {
      if (e.name === 'AbortError') return;
      setCoverageState('error');
      setCoverageError(`Could not reach the ASF search service (${e.message}). The curated investigations still work offline.`);
    }
  }, []);
  runCoverageRef.current = runCoverage;

  const selectContext = useCallback(
    (id: string) => {
      const ev = mapContextRef.current.find((e) => e.id === id);
      if (!ev) return;
      clearCoverage();
      setCtxSel(ev);
      setPanelView('context');
      setPanelCollapsed(false);
      setPopover(null);
    },
    [clearCoverage]
  );

  /** The landing cards open their type as an activity: every past event of that type, searchable. */
  const [categoryId, setCategoryId] = useState<string | null>(null);
  /** The activity type chosen in the Activities menu. It stays lit on the globe after its panel is closed; choosing it again clears it. */
  const openCategory = useCallback(
    (id: string) => {
      selectEvent(null);
      clearCoverage();
      setCtxSel(null);
      const cat = events.find((e) => e.id === id)?.category;
      if (cat && cat === activeCat) {
        setActiveCat(null);
        setCategoryId(null);
        setPanelView('none');
        setPopover(null);
        return;
      }
      setActiveCat(cat ?? null);
      setCategoryId(id);
      const cid = cat ? CATALOG_FOR[cat] : undefined;
      if (cid && !activeCatalogs.has(cid)) onToggleCatalog(cid);
      setPanelView('category');
      setPanelCollapsed(false);
      setPopover(null);
    },
    [selectEvent, clearCoverage, events, activeCatalogs, onToggleCatalog, activeCat]
  );
  const openCatalogEvent = useCallback((ev: ContextEvent) => {
    setCtxSel(ev);
    setPanelView('context');
    setPanelCollapsed(false);
  }, []);
  // Like Google Earth: a chosen event opens as a tilted 3D close-up of real satellite photos, not radar.
  const ctxSelId = ctxSel?.id ?? null;
  useEffect(() => {
    if (!ctxSel || !mainMap) return;
    let live = true;
    // at sea there is nothing to see close up but dark water: stay high enough to show the nearest coasts
    void isOnLand(ctxSel.lon, ctxSel.lat).then((land) => {
      if (!live) return;
      stopSpin(mainMap).flyTo(land
        ? { center: [ctxSel.lon, ctxSel.lat], zoom: 12.8, pitch: 55, bearing: -20, duration: 4000 }
        : { center: [ctxSel.lon, ctxSel.lat], zoom: 5, pitch: 0, bearing: 0, duration: 3000 });
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctxSelId, mainMap]);
  const categoryEvent = events.find((e) => e.id === categoryId) ?? null;
  const glowEvent = useMemo(() => (panelView === 'context' && ctxSel ? { id: ctxSel.id, category: ctxSel.category } : null), [panelView, ctxSel]);

  /** Simple mode (default): only the tools a first-time student needs. "Tools" holds the rest. */
  const [advanced, setAdvanced] = useState<boolean>(false); // always starts closed: the first view stays simple
  const toggleAdvanced = useCallback(() => {
    setPopover((p) => (p === 'lesson' ? null : p));
    setAdvanced((v) => {
      try {
        window.localStorage.setItem('gsar-advanced', v ? '0' : '1');
      } catch {
        // not persisted
      }
      return !v;
    });
  }, []);

  const panelOpen = !!selected || panelView !== 'none';

  // Focus management (keyboard / screen-reader users): when the side panel opens or switches to new content,
  // move focus to its heading; when it closes, return focus to the control that opened it (otherwise focus
  // falls to <body> and the reader loses their place).
  const panelKey = selected ? `e:${selected.id}` : panelView === 'context' ? `c:${ctxSel?.id ?? ''}` : panelView === 'none' ? null : `v:${panelView}`;
  const panelReturnFocus = useRef<HTMLElement | null>(null);
  const prevPanelKey = useRef<string | null>(null);
  /** The panel closes to make room for the tutorial card or the introduction, which takes the focus: do not hand it back. */
  const keepFocus = useRef(false);
  useEffect(() => {
    const prev = prevPanelKey.current;
    prevPanelKey.current = panelKey;
    const quiet = keepFocus.current;
    keepFocus.current = false;
    if (panelKey && panelKey !== prev) {
      if (!prev) panelReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const t = window.setTimeout(() => {
        const h = appRef.current?.querySelector<HTMLElement>('section.panel h2');
        if (!h) return;
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
      }, 0);
      return () => window.clearTimeout(t);
    }
    if (!panelKey && prev) {
      const back = panelReturnFocus.current;
      panelReturnFocus.current = null;
      if (quiet) return;
      if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
      else {
        // the opener unmounted (e.g. the investigations strip hides while a panel is open): wait for it to
        // re-render, then land on it or, failing that, on the first toolbar control
        const t = window.setTimeout(() => {
          appRef.current?.querySelector<HTMLElement>('.inv-strip button, .topbar .tool')?.focus({ preventScroll: true });
        }, 0);
        return () => window.clearTimeout(t);
      }
    }
  }, [panelKey]);

  // Escape steps back one layer at a time: popover, full-screen lens, then the side panel.
  // Only a "global" Escape counts: never from form controls, the assistant textarea, selects or date pickers.
  const esc = useRef({ popover, lensFull, panelOpen });
  esc.current = { popover, lensFull: lensOn && lensFull, panelOpen };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const inControl = !!t?.closest?.('input, textarea, select, [contenteditable="true"], .maplibregl-popup');
      if (e.key !== 'Escape' || e.defaultPrevented || inControl) return;
      if (esc.current.popover) setPopover(null);
      else if (esc.current.lensFull) setLensFull(false);
      else if (esc.current.panelOpen) closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closePanel]);

  const { demoSwipe, freeWidth, swipeX, handleRef, swipePct, swipes, onSwipeKey, onSwipeDown, onSwipeMove, onSwipeUp } = useSwipe(appRef, isMobile, selectedId ?? (compareYear !== null ? 'years' : null));

  const pins = (selected && EVENT_CONTENT[selected.id]?.pins) || NO_PINS;
  const sheet = Math.round(viewportH * 0.52); // matches the 52vh mobile sheet in styles.css
  const insetRight = !isMobile && panelOpen ? PANEL_W : 0;
  const insetBottom = isMobile ? (panelOpen ? sheet + 84 : 84 + 96) : selected ? 116 : 0;
  const panelInset = useMemo(() => ({ right: insetRight, bottom: insetBottom }), [insetRight, insetBottom]);

  const focus = useMemo(() => {
    if (selected) return null;
    if (panelView === 'context' && ctxSel) return { lon: ctxSel.lon, lat: ctxSel.lat };
    if (panelView === 'probe' && probe) return { lon: probe.lon, lat: probe.lat };
    return null;
  }, [selected, panelView, ctxSel, probe]);

  // ---- SAR lens
  const lensNisar = lensOn && lensChoice === 'nisar' && selected && after ? after : null;
  const lensProp = useMemo(() => (lensOn ? { nisar: lensNisar } : null), [lensOn, lensNisar]);
  const lensInfo = useMemo(() => {
    if (lensNisar) {
      const pr = lensNisar.provenance;
      return {
        label: `${pr.mission} ${lensNisar.product} (this investigation), ${layerLabel(lensNisar)}`,
        note: 'investigation footprint only',
        provenance: [
          `${pr.mission} · ${pr.sensor}. Product ${lensNisar.product}, data tier ${pr.tier}.`,
          `Granule ${pr.granule}. Track ${pr.track}, frame ${pr.frame}, ${pr.direction.toLowerCase()}.`,
          `Distributor: ${pr.distributor}. ${pr.credit}`,
          `Outside this footprint the lens shows ${SAR_LENS_SOURCE.label}, ${lensDateLabel(SAR_LENS_SOURCE)}.`,
        ],
      };
    }
    const date = lensDateLabel(SAR_LENS_SOURCE);
    return {
      label: `${SAR_LENS_SOURCE.label}${date ? `, ${date}` : ''}`,
      note: SAR_LENS_SOURCE.partial ? SAR_LENS_SOURCE.partialNote : null,
      provenance: SAR_LENS_SOURCE.provenance,
    };
    // lensOn: the date range is recomputed each time the lens opens, the same moment MapView builds the
    // lens tile URLs, so the label and the tiles always name the same days (also across a UTC midnight).
  }, [lensNisar, lensOn]);
  const lensChoiceProp = useMemo(
    () => (selected && after ? { value: lensChoice, baseLabel: 'Global mosaic', nisarLabel: 'This investigation', onChange: setLensChoice } : null),
    [selected, after, lensChoice]
  );
  const closeLens = useCallback(() => {
    setLensOn(false);
    setLensFull(false);
  }, []);

  // ---- stable callbacks for the memoized children
  const onMapClick = useCallback(
    (lon: number, lat: number) => {
      if (simPick) { setSimPicked({ lat, lon, nonce: Date.now() }); return; }
      if (coverageMode && !selected) runCoverage(lon, lat);
    },
    [simPick, coverageMode, selected, runCoverage]
  );
  const onInspectBox = useCallback(
    (box: Box) => {
      clearCoverage();
      setSelectedId(null);
      setCtxSel(null);
      setInspectBox(box);
      setPanelView('inspect');
      setPopover(null);
      setPanelCollapsed(false);
    },
    [clearCoverage]
  );
  const toggleInspect = useCallback(() => {
    setInspectMode((on) => {
      if (on) return false;
      setCoverageMode(false);
      return true;
    });
  }, []);
  const onMapPin = useCallback((id: string) => setActivePin((cur) => (cur === id ? null : id)), []);
  const onPlace = useCallback(
    (hit: GeocodeHit) => {
      selectEvent(null);
      setFlyTo({ lon: hit.lon, lat: hit.lat, bbox: hit.extent, zoom: 8, nonce: Date.now() });
      runCoverage(hit.lon, hit.lat);
    },
    [selectEvent, runCoverage]
  );
  const onSetVisible = useCallback(
    (cats: Category[], on: boolean) =>
      setVisible((s) => {
        const n = new Set(s);
        cats.forEach((c) => (on ? n.add(c) : n.delete(c)));
        return n;
      }),
    []
  );
  const onLayerChange = useCallback((id: string, s: LayerState) => setLayerState((m) => ({ ...m, [id]: s })), []);
  const closePopover = useCallback(() => setPopover(null), []);
  const toggleCollapsed = useCallback(() => setPanelCollapsed((v) => !v), []);
  const onTimelinePick = useCallback((id: string) => (slot === 'before' ? setBeforeId(id) : setAfterId(id)), [slot]);
  const toggle = (p: Exclude<Popover, null>) => setPopover((cur) => (cur === p ? null : p));

  // Hooks must all run before the early return below (a failed data load must show the error card, not crash).
  const closeIntro = useCallback(() => {
    markIntroSeen();
    setIntroOpen(false);
    // hand keyboard focus to the tool: its first toolbar control
    window.setTimeout(() => appRef.current?.querySelector<HTMLElement>('.topbar .tool')?.focus({ preventScroll: true }), 0);
  }, []);
  const startFromFront = useCallback(() => {
    setFrontOpen(false);
    markIntroSeen();
    focusToolAfterFront.current = true; // focus moves once the tool is no longer inert (effect below)
  }, []);
  useEffect(() => {
    if (frontOpen || !focusToolAfterFront.current) return;
    focusToolAfterFront.current = false;
    if (appRef.current?.contains(document.activeElement)) return; // focus is already in the tool (e.g. a panel heading)
    appRef.current?.querySelector<HTMLElement>('.topbar .tool')?.focus({ preventScroll: true });
  }, [frontOpen]);
  /** A map tool went on or off. It takes the clicks on the globe, so the probe and Inspect area step aside; on a
   *  phone the drawer covers the globe, so it closes and leaves the globe free to click. */
  const onToolActive = useCallback((tool: string, clicks: boolean) => {
    setActiveTool(tool);
    setToolOn(clicks);
    if (clicks) {
      setCoverageMode(false);
      setInspectMode(false);
    }
    if (tool && isMobile) setAdvanced(false);
  }, [isMobile]);
  /** The satellite layers the visitor had on before the tutorial. What its steps switch on goes off again. */
  const layersBefore = useRef<Record<string, LayerState>>({});
  const dropTutorialLayers = useCallback(() => setLayerState((m) => {
    const extra = Object.keys(m).filter((id) => m[id].on && !layersBefore.current[id]?.on);
    return extra.length ? { ...m, ...Object.fromEntries(extra.map((id) => [id, { ...m[id], on: false }])) } : m;
  }), []);
  /** Every tutorial chapter begins on a clean tool: nothing open, nothing left over from an earlier visit. */
  const cleanForTutorial = useCallback(() => {
    keepFocus.current = true;
    dropTutorialLayers();
    setAdvanced(false); // the tutorial shows where Tools is
    setActiveCat(null);
    setCategoryId(null);
    setInspectMode(false);
    setPredictOn(false);
    setForecastId(null);
    clearCoverage();
    setToolsKey((k) => k + 1);
    selectEvent(null);
    closePanel();
    setPopover(null);
    // nothing left over from before: a step must not be "done" or behave oddly because of an earlier visit
    closeLens();
    setCoverageMode(false);
    setMode('swipe');
    setLevel('simple');
  }, [selectEvent, closePanel, closeLens, clearCoverage, dropTutorialLayers]);
  const startTutorial = useCallback(() => {
    layersBefore.current = layersNow.current;
    cleanForTutorial();
    markIntroSeen();
    setIntroOpen(false);
    setFrontOpen(false);
    setTutorialRun((n) => n + 1);
    setTutorialOn(true);
  }, [cleanForTutorial]);
  /** Between two steps: the open list and panel go; with `results` also what the tools left on the globe. */
  const tidyForTutorial = useCallback((results: boolean) => {
    keepFocus.current = true;
    closePanel();
    setPopover(null);
    if (!results) return;
    clearCoverage();
    setCoverageMode(false);
    setToolsKey((k) => k + 1);
    dropTutorialLayers();
  }, [closePanel, clearCoverage, dropTutorialLayers]);
  const endTutorial = useCallback(() => {
    setTutorialOn(false);
    dropTutorialLayers();
  }, [dropTutorialLayers]);
  const bareGlobe = useCallback(() => {
    setPopover(null);
    setAdvanced(false);
  }, []);
  /** The flood step of the tutorial shows the water the team counted, on top of the image after the flood. */
  const [revealWater, setRevealWater] = useState(false);
  const probeKey = probe ? `${probe.lon},${probe.lat}` : null;
  const flyNonce = flyTo?.nonce ?? 0;
  /** Layers the visitor switched on (the history picture is not one of them). */
  const layerCount = tileOverlays.filter((o) => o.id !== 'history-truecolor' && !o.id.startsWith('radar-view-') && o.id !== 'weather-rain').length;
  const layersOn = layerCount;
  const tutorialState = useMemo<TutorialState>(
    () => ({ selectedId, mode, level, layersOn, probing: coverageMode, probeKey, flyNonce, swipes, asked, activeTool, toolPoints: toolProgress.points, toolUses, busy: coverageState === 'loading' || toolProgress.loading, result: toolProgress.result, failed: coverageState === 'error' || toolProgress.failed }),
    [selectedId, mode, level, layersOn, coverageMode, probeKey, flyNonce, swipes, asked, activeTool, toolUses, toolProgress, coverageState],
  );
  const introCredits = useCallback(() => {
    markIntroSeen();
    setIntroOpen(false);
    setSelectedId(null);
    setPopover(null);
    setPanelCollapsed(false);
    setPanelView('about'); // the About panel carries the full credits; focus moves to its heading
  }, []);
  /** Open the assistant: from "Ask" in the top bar (a second press closes it) or from the satellite on the globe. */
  const askAssistant = useCallback((toggle: boolean) => {
    setPopover(null);
    if (selected) {
      // inside an investigation the chat lives in that panel, where it knows the event and its layers
      const ask = appRef.current?.querySelector<HTMLDetailsElement>('section.panel details[data-ask]');
      if (ask) {
        setPanelCollapsed(false);
        ask.open = true;
        ask.scrollIntoView({ block: 'start' });
        ask.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
      }
      return;
    }
    if (panelView === 'assistant') {
      if (toggle) closePanel();
      else setPanelCollapsed(false);
      return;
    }
    closePanel();
    setPanelView('assistant');
    setPanelCollapsed(false);
  }, [selected, panelView, closePanel]);
  const askFromSatellite = useCallback(() => askAssistant(false), [askAssistant]);
  /** About > "Back to the front page": the front page covers the tool again until Get started. */
  const showFront = useCallback(() => {
    closePanel();
    setPopover(null);
    setTutorialOn(false); // leaving the tool ends the tutorial; it does not resume by surprise
    setFrontOpen(true);
  }, [closePanel]);
  const showIntro = useCallback(() => {
    keepFocus.current = true; // the introduction has it
    closePanel();
    setPopover(null);
    setTutorialOn(false);
    setIntroOpen(true);
  }, [closePanel]);

  // behind the introduction the globe rests
  useEffect(() => { if (introOpen && mainMap) stopSpin(mainMap); }, [introOpen, mainMap]);
  const introFromFront = useCallback(() => {
    markIntroSeen();
    setFrontOpen(false);
    setIntroOpen(true);
  }, []);

  if (loadError) {
    return (
      <div className="app error-screen">
        <div className="error-card">
          <h2>Data package missing</h2>
          <p className="muted">
            Could not load the event data ({loadError}). Run the pipeline first: <span className="mono">cd pipeline &amp;&amp; node src/fetch-browse.mjs</span>
          </p>
        </div>
      </div>
    );
  }

  const appClass = ['app', panelOpen ? 'has-panel' : '', selected ? 'has-event' : '', coverageMode && !selected ? 'probing' : '', lensOn ? (lensFull ? 'lens-on lens-full' : 'lens-on') : '']
    .filter(Boolean)
    .join(' ');

  return (
    <>
    <div className={appClass} ref={appRef} data-ready={events.length > 0} inert={frontOpen}>
      <header className="topbar">
        <h1 className="brand">
          <button
            type="button"
            className="brand-btn"
            aria-label="About Global SAR"
            title="What is Global SAR? Click for a short explanation"
            onClick={() => {
              if (!selected && panelView === 'about') return;
              closePanel();
              setPanelView('about');
              setPanelCollapsed(false);
              setPopover(null);
            }}
          >
            <b>GLOBAL SAR</b>
            <span className="mono">Earth change explorer</span>
          </button>
        </h1>
        <SearchBox events={events} onEvent={selectEvent} onPlace={onPlace} />
        <div className="tools" role="toolbar" aria-label="Map tools">
          <button className="tool" aria-expanded={popover === 'investigations'} aria-pressed={!!activeCat} onClick={() => toggle('investigations')} title="Curated before/after investigations" aria-label="Investigations" data-tut="investigations">
            <IconInvestigations />
            <span className="tool-label">Investigations</span>
          </button>
          <button
            className="tool"
            aria-expanded={popover === 'layers'}
            onClick={() => toggle('layers')}
            title="Global satellite layers (NASA, ESA, partners)"
            data-tut="layers"
            aria-label={`Satellite layers${layerCount ? ` (${layerCount})` : ''}`}
          >
            <IconLayers />
            <span className="tool-label">Satellite layers</span>
            {layerCount > 0 && <span className="tool-count">{layerCount}</span>}
          </button>
          <button className="tool" aria-expanded={popover === 'filters'} onClick={() => toggle('filters')} title="Categories, event catalogs and years" aria-label="Filters" data-tut="filters">
            <IconFilters />
            <span className="tool-label">Filters</span>
          </button>
          <button className="tool" aria-expanded={popover === 'lesson'} aria-pressed={!!geo} onClick={() => { setAdvanced(false); toggle('lesson'); }} title="Geography class: maps, charts and a quiz" aria-label="Lesson" data-tut="lesson">
            <IconLesson />
            <span className="tool-label">Lesson</span>
          </button>
          <button className="tool tools-open" data-tut="more" aria-expanded={advanced} onClick={toggleAdvanced} title="What if?, predictions, coverage probe and map tools" aria-label="Tools">
            <IconTools />
            <span className="tool-label">Tools</span>
          </button>
          <LangSwitch />
          <button
            className="tool"
            aria-pressed={!selected && panelView === 'assistant'}
            onClick={() => askAssistant(true)}
            title="Ask the assistant about radar, NISAR and this app"
            aria-label="Ask the assistant"
            data-tut="ask"
          >
            <IconAsk />
            <span className="tool-label">Ask</span>
          </button>
        </div>
      </header>
      {popover === 'lesson' && (
        <aside className="tools-drawer lesson-drawer" aria-label="Geography class">
          <div className="tools-drawer-head">
            <h2>Geography class</h2>
            <button className="close" onClick={closePopover} aria-label="Close">
              ×
            </button>
          </div>
          {LESSONS.map(([group, tools]) => (
            <div key={group} className="tools-drawer-body" role="group" aria-label={group}>
              <h3>{group}</h3>
              <div className="geo-buttons">
                {tools.map(([id, name]) => (
                  <button key={id} type="button" className="tool" aria-pressed={geo === id} data-tut={`geo-${id}`} onClick={() => {
                    setPopover(null);
                    if (geo === id) { setGeo(null); return; }
                    // one thing at a time: other tools that listen to the globe are put down
                    closePanel(); setCoverageMode(false); setInspectMode(false); setToolsOff((k) => k + 1); setWeatherMap(false); setGeo(id);
                  }}>
                    <span className="tool-label">{name}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </aside>
      )}
      {advanced && (
        <aside className="tools-drawer" aria-label="Tools">
          <div className="tools-drawer-head">
            <h2>Tools</h2>
            <button className="close" onClick={toggleAdvanced} aria-label="Close tools">
              ×
            </button>
          </div>
          <div className="tools-drawer-body" role="group" aria-labelledby="tools-explore">
          <h3 id="tools-explore">Explore the future</h3>
          <button
            className="tool tool-feature"
            aria-pressed={!selected && panelView === 'sim'}
            onClick={() => {
              if (!selected && panelView === 'sim') { closePanel(); setSimPick(false); return; }
              closePanel();
              setCoverageMode(false);
              setInspectMode(false);
              setPanelView('sim');
              setPanelCollapsed(false);
              setPopover(null);
              setAdvanced(false); // the lab needs the room: its time bar sits where the drawer is
            }}
            title="WHAT IF? Planetary Simulation Lab: simulate an asteroid impact or an earthquake anywhere on Earth"
            aria-label="What if? Simulation Lab"
          >
            <IconSim />
            <span className="tool-label">What if?</span>
            <span className="tool-sub">Simulate an asteroid impact or an earthquake anywhere</span>
          </button>
          <button
            className="tool tool-feature"
            aria-pressed={predictOn}
            onClick={() => {
              if (predictOn) { setPredictOn(false); setForecastId(null); if (panelView === 'forecast') closePanel(); return; }
              setHistoryYear(null);
              setRadarView(false);
              setPredictOn(true);
              setForecastId(null);
            }}
            title="Prediction lens: where scientists expect big events, shown as forecasts"
            aria-label="Prediction lens"
            data-tut="predictions"
          >
            <IconLens />
            <span className="tool-label">Predictions</span>
            <span className="tool-sub">Where scientists expect big events</span>
          </button>
          </div>
          {!selected && (
          <div className="tools-drawer-body" role="group" aria-labelledby="tools-place">
          <h3 id="tools-place">Check a place</h3>
            <button className="tool" aria-pressed={weatherMap} onClick={() => { setWeatherMap((v) => !v); setGeo(null); if (isMobile) setAdvanced(false); }} title="Rain from satellites, and temperature and wind over big cities" data-tut="weather-map">
              <IconWeather />
              <span className="tool-label">Weather map</span>
            </button>
            <button className="tool" aria-pressed={coverageMode} onClick={() => { setInspectMode(false); setCoverageMode((v) => !v); setToolsOff((k) => k + 1); if (isMobile) setAdvanced(false); }} title="Click the map to list real NISAR acquisitions there" aria-label="Coverage probe" data-tut="probe">
              <IconProbe />
              <span className="tool-label">Coverage probe</span>
            </button>
            <button className="tool" aria-pressed={inspectMode} onClick={toggleInspect} title="Drag a box on the globe to see what is known inside it" aria-label="Inspect area" data-tut="inspect">
              <IconInspect />
              <span className="tool-label">Inspect area</span>
            </button>
          </div>
          )}
          <div className="tools-drawer-body">
          <h3>Measure and draw</h3>
            <div id="maptools-slot" className="tools-drawer-maptools" />
          </div>
          <div className="tools-drawer-body">
            <button type="button" className="tool" aria-pressed={isLite()} onClick={() => chooseLite(!isLite())} title="For old computers and slow connections: simpler graphics. The page reloads." data-tut="lite">
              <IconTools />
              <span className="tool-label">Light mode</span>
            </button>
            <button type="button" className="tool" onClick={() => { setAdvanced(false); setFeedback(true); }}>
              <IconAsk />
              <span className="tool-label">Send feedback</span>
            </button>
          </div>
        </aside>
      )}


      {activeCat === 'flood' && !predictOn && !panelOpen && catalogEvents['gdacs-floods'] && !mapContext.some((e) => e.category === 'flood' && (historyYear ? new Date(e.date).getUTCFullYear() === historyYear : new Date(e.date).getUTCFullYear() >= 2025)) && (
        <div className="history-badge history-badge-2" role="status">
          {historyYear ? `No flood data found for ${historyYear}` : 'No flood data found for this year'}
        </div>
      )}
      <MapView
        events={events}
        context={mapContext}
        visibleCategories={visible}
        showContext={true}
        selected={selected}
        before={before}
        after={after}
        reveal={revealWater ? selected?.layers.find((l) => l.kind === 'water') ?? null : null}
        mode={mode}
        overlayOpacity={overlayOpacity}
        coverage={selected ? null : coverage}
        coverageScene={coverageScene}
        pins={pins}
        activePin={activePin}
        panelInset={panelInset}
        onSelectEvent={selectEvent}
        onSelectContext={selectContext}
        onMapClick={onMapClick}
        probing={(coverageMode && !selected) || simPick || toolOn}
        onMapReady={setMainMap}
        inspecting={inspectMode && !selected}
        onInspectBox={onInspectBox}
        inspectBox={panelView === 'inspect' && !selected ? inspectBox : null}
        onAskAssistant={askFromSatellite}
        onPin={onMapPin}
        flyTo={flyTo}
        tileOverlays={tileOverlays}
        focus={focus}
        lens={lensProp}
        onMapError={onMapError}
        onViewChange={setMapView}
        sim={selected ? null : simOverlay}
        faults={faults}
        historyBorders={historyYear !== null && historyYear < 2000 ? historyBordersYear(historyYear) : null}
        forecasts={predictOn ? (activeCat ? FORECASTS.filter((f) => f.category === activeCat) : FORECASTS) : null}
        onForecast={(id) => { setForecastId(id); setPanelView('forecast'); setPanelCollapsed(false); }}
        allDots={historyYear !== null}
        regionYear={historyYear}
        tileOverlaysB={tileOverlaysB}
        look={lookOf(historyYear)}
        lookB={comparing ? lookOf(compareYear) : undefined}
        firePoints={firePoints}
        highlight={panelView === 'context' && ctxSel ? ctxSel.category : activeCat}
        glow={glowEvent}
      />

      <MapTools key={`tools-${toolsKey}`} offKey={toolsOff} map={mainMap} onActive={onToolActive} onUse={onToolUse} onProgress={onToolProgress} />

      {mapErrors.size > 0 && (
        <div className="map-error" role="alert">
          <span>Some map data failed to load: {[...mapErrors].join(', ')}. What you see may be incomplete; it does not mean there is no data.</span>
          <button type="button" className="link" onClick={() => setMapErrors(new Set())}>Dismiss</button>
        </div>
      )}

      {missingId && (
        <div className="map-error" role="status" style={mapErrors.size > 0 ? { top: 'auto', bottom: 'var(--sp-4, 16px)' } : undefined}>
          <span>{`The linked investigation "${missingId}" was not found.`}</span>
          <button type="button" className="link" onClick={() => setMissingId(null)}>Dismiss</button>
        </div>
      )}

      {comparing && (
        <>
          <div className="map-tag swipe-before">{historyYear}</div>
          <div className="map-tag swipe-after">{compareYear}</div>
        </>
      )}
      {((selected && mode === 'swipe') || comparing) && (
        <>
          <div
            ref={handleRef}
            className="swipe-handle"
            onPointerDown={onSwipeDown}
            onPointerMove={onSwipeMove}
            onPointerUp={onSwipeUp}
            onPointerCancel={onSwipeUp}
            role="slider"
            aria-label="Swipe between before and after"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={swipePct}
            aria-valuetext={`${swipePct} percent before, ${100 - swipePct} percent after`}
            aria-orientation="horizontal"
            tabIndex={0}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 96 : 24;
              const to =
                e.key === 'ArrowLeft' ? swipeX.current - step
                : e.key === 'ArrowRight' ? swipeX.current + step
                : e.key === 'Home' ? 0
                : e.key === 'End' ? freeWidth()
                : null;
              if (to === null) return;
              e.preventDefault(); // keep the arrows from also panning the map / scrolling the page
              onSwipeKey(to);
            }}
          >
            <div className="grip">⇔</div>
          </div>
          {selected && before && <div className="map-tag swipe-before">BEFORE · {layerLabel(before)}</div>}
          {selected && after && <div className="map-tag swipe-after">AFTER · {layerLabel(after)}</div>}
        </>
      )}
      {selected && mode === 'side' && (
        <>
          {before && <div className="map-tag side-before">BEFORE · {layerLabel(before)}</div>}
          {after && <div className="map-tag side-after">AFTER · {layerLabel(after)}</div>}
        </>
      )}
      {selected && mode === 'overlay' && before && after && (
        <div className="map-tag side-before">
          BEFORE {layerLabel(before)} · AFTER {layerLabel(after)} at {Math.round(overlayOpacity * 100)}%
        </div>
      )}

      {lensOn && (
        <SarLens
          rootRef={appRef}
          geometry={lensGeometry}
          full={lensFull}
          label={lensInfo.label}
          note={lensInfo.note}
          provenance={lensInfo.provenance}
          attribution={SAR_LENS_SOURCE.attribution}
          choice={lensChoiceProp}
          insetRight={insetRight}
          insetBottom={insetBottom}
          onFull={setLensFull}
          onClose={closeLens}
        />
      )}

      {simPick && (
        <Hint gesture="map">Simulation Lab: click the globe to set the event location</Hint>
      )}

      {activeSim && !selected && !simHidden && (
        <div className="sim-timeline-wrap">
          <SimTimeline key={activeSim.id} result={activeSim.result} t={simT} onTime={setSimT} autoPlay={cinematic} />
          <div className="sim-tl-actions">
            {panelView !== 'sim' && <button className="link small" onClick={() => { closePanel(); setPanelView('sim'); setPanelCollapsed(false); }}>Open in Simulation Lab</button>}
            <button className="link small" onClick={() => setHelpTopic(topicForCategory(activeSim.category))}>What does this show?</button>
            <button className="link small" onClick={() => setSimHidden(true)}>Hide simulation</button>
          </div>
        </div>
      )}

      {predictOn && panelView !== 'forecast' && !selected && (
        <Hint gesture="press">These are forecasts, not dates. Click a circle to read about it.</Hint>
      )}

      {coverageMode && !selected && (
        <Hint gesture="map">Coverage probe on: click anywhere on the globe</Hint>
      )}

      {inspectMode && !selected && (
        <Hint gesture="drag">Inspect area on: drag a box on the globe, or click a place</Hint>
      )}

      {popover === 'investigations' && <InvestigationsMenu events={events} selectedId={selectedId} activeCategory={activeCat} onSelect={openCategory} onClose={closePopover} />}
      {popover === 'layers' && <LayersPanel layers={catalogLayers} state={layerState} level={level} onChange={onLayerChange} onClose={closePopover} error={layersError} />}
      {popover === 'filters' && (
        <Filters
          events={events}
          context={mapContext}
          visible={visible}
          showContext={showContext}
          activeCatalogs={activeCatalogs}
          catalogCounts={catalogCounts}
          catalogErrors={catalogErrors}
          catalogRetrieved={catalogRetrieved}
          catalogLimits={catalogLimits}
          contextError={contextError}
          onToggleCatalog={onToggleCatalog}
          years={years}
          onYears={setYears}
          onSetVisible={onSetVisible}
          faults={faults}
          onFaults={setFaults}
          onShowContext={setShowContext}
          onClose={closePopover}
        />
      )}

      {weatherMap && <WeatherMap map={mainMap} onClose={() => setWeatherMap(false)} />}
      {geo && <GeoLesson tool={geo} map={mainMap} onClose={() => setGeo(null)} onOpen={setGeo} />}
      {feedback && <Feedback onClose={() => setFeedback(false)} />}
      {!panelOpen && !predictOn && timelineOpen && <HistoryTimeline year={historyYear} onYear={onHistoryYear} radar={radarView} onRadar={setRadarView} gapNote={activeCat ? GAP_NOTE[activeCat] : undefined} maxYear={dataMaxYear} minYear={dataMinYear} fireMonth={activeCat === 'wildfire' ? fireMonth : undefined} onFireMonth={setFireMonth} compare={compareYear} onCompare={selected ? undefined : setCompareYear} onClose={() => { setCompareYear(null); setHistoryYear(null); setRadarView(false); setTimelineOpen(false); }} />}
      {!panelOpen && !predictOn && !timelineOpen && (
        <button type="button" className="history-open" onClick={() => setTimelineOpen(true)} aria-label="Open the year bar" title="Open the year bar">⌃</button>
      )}

      {selected ? (
        <EventPanel
          event={selected}
          before={before}
          after={after}
          mode={mode}
          overlayOpacity={overlayOpacity}
          level={level}
          activePin={activePin}
          collapsed={panelCollapsed}
          onMode={setMode}
          onBefore={setBeforeId}
          onAfter={setAfterId}
          onOpacity={setOverlayOpacity}
          onLevel={setLevel}
          onPin={setActivePin}
          onClose={closePanel}
          onToggleCollapsed={toggleCollapsed}
        />
      ) : panelView === 'context' && ctxSel ? (
        <ContextPanel key={ctxSel.id} event={ctxSel} collapsed={panelCollapsed} onCheckCoverage={runCoverage} onClose={closePanel} onToggleCollapsed={toggleCollapsed} />
      ) : panelView === 'inspect' && inspectBox ? (
        <InspectPanel
          box={inspectBox}
          context={mapContext}
          events={events}
          collapsed={panelCollapsed}
          onSelectEvent={selectEvent}
          onSelectContext={selectContext}
          onCheckCoverage={runCoverage}
          onClose={closePanel}
          onToggleCollapsed={toggleCollapsed}
        />
      ) : panelView === 'sim' ? (
        <SimLab
          collapsed={panelCollapsed}
          picking={simPick}
          picked={simPicked}
          simT={simT}
          onPicking={setSimPick}
          onFly={(lat, lon, zoom) => setFlyTo({ lon, lat, zoom, nonce: Date.now() })}
          onToggleCollapsed={toggleCollapsed}
          onClose={() => { closePanel(); setSimPick(false); }}
          onHelp={setHelpTopic}
          tryExample={tryExample}
        />
      ) : panelView === 'category' && categoryEvent ? (
        <CategoryExplorer key={categoryEvent.category} event={categoryEvent} context={context} onOpenInvestigation={selectEvent} onOpenEvent={openCatalogEvent} onClose={closePanel} />
      ) : panelView === 'forecast' && FORECASTS.some((x) => x.id === forecastId) ? (
        <ForecastPanel forecast={FORECASTS.find((x) => x.id === forecastId) ?? null} onClose={() => { setForecastId(null); closePanel(); }} />
      ) : panelView === 'assistant' ? (
        <AssistantSidePanel mapView={mapView} collapsed={panelCollapsed} onToggleCollapsed={toggleCollapsed} onClose={closePanel} />
      ) : panelView === 'about' || panelView === 'probe' ? (
        <IntroPanel
          events={events}
          onShowEvent={(e) => setFlyTo({ lon: e.lon, lat: e.lat, zoom: 9, nonce: Date.now() })}
          generated={generated}
          coverage={panelView === 'probe' ? coverage : null}
          coverageState={panelView === 'probe' ? coverageState : 'idle'}
          coverageError={coverageError}
          coverageMode={coverageMode}
          probe={panelView === 'probe' ? probe : null}
          collapsed={panelCollapsed}
          onSelect={selectEvent}
          onCoverageMode={setCoverageMode}
          onClearCoverage={closePanel}
          selectedScene={coverageScene}
          onSelectScene={setCoverageScene}
          onToggleCollapsed={toggleCollapsed}
          onClose={closePanel}
          onShowIntro={showIntro}
          onFeedback={() => setFeedback(true)}
              onShowFront={showFront}
          onShowTutorial={startTutorial}
        />
      ) : null}

      {selected && <Timeline event={selected} before={before} after={after} slot={slot} onSlot={setSlot} onPick={onTimelinePick} />}

      {introOpen && <Welcome onClose={closeIntro} onCredits={introCredits} onTutorial={startTutorial} />}
      {tutorialOn && !frontOpen && !introOpen && (
        <Tutorial
          key={`tutorial-${tutorialRun}`}
          state={tutorialState}
          map={mainMap}
          onEnd={endTutorial}
          onChapter={cleanForTutorial}
          onTidy={tidyForTutorial}
          onSheet={setPanelCollapsed}
          onBare={bareGlobe}
          onReveal={setRevealWater}
          onDemoWipe={(at) => demoSwipe(freeWidth() * at)}
        />
      )}
    </div>
    {frontOpen && <FrontPage map={mainMap} onStart={startFromFront} onTutorial={startTutorial} onIntro={introFromFront} onLesson={() => { startFromFront(); setPopover('lesson'); }} />}
    {helpTopic && (
      <SimHelp
        topic={helpTopic}
        onTopic={setHelpTopic}
        onClose={() => setHelpTopic(null)}
        onTry={(ex) => {
          setTryExample({ category: ex.category, params: ex.params, nonce: Date.now() });
          closePanel();
          setPanelView('sim');
          setPanelCollapsed(false);
          setPopover(null);
          setHelpTopic(null);
        }}
      />
    )}
    </>
  );
}

