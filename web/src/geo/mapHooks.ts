// Drawing and clicking on the map, shared by the geography tools.
import { useEffect, useRef } from 'react';
import type { GeoJSONSource, LayerSpecification, Map as MlMap, MapMouseEvent } from 'maplibre-gl';

export type Pt = [number, number];
export const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
export const dot = (p: Pt, color: string): GeoJSON.Feature => ({ type: 'Feature', properties: { color }, geometry: { type: 'Point', coordinates: p } });
export type Layer = Omit<LayerSpecification, 'id' | 'source'> & { id?: string };
export const dots = { type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } } as Layer;

/** Keeps one GeoJSON source and its layers on the map while the component is there. */
export function useMapData(map: MlMap | null, id: string, data: GeoJSON.FeatureCollection | string, layers: Layer[]) {
  useEffect(() => {
    if (!map) return;
    const draw = () => {
      if (!map.getLayer('satellite')) return;
      const src = map.getSource(id) as GeoJSONSource | undefined;
      if (src) { src.setData(data as GeoJSON.FeatureCollection); return; }
      map.addSource(id, { type: 'geojson', data: data as GeoJSON.FeatureCollection });
      layers.forEach((l, i) => map.addLayer({ ...l, id: `${id}-${i}`, source: id } as LayerSpecification));
    };
    draw();
    map.on('style.load', draw);
    return () => { map.off('style.load', draw); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, data]);
  useEffect(() => () => {
    if (!map?.getSource(id)) return;
    layers.forEach((_, i) => map.removeLayer(`${id}-${i}`));
    map.removeSource(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
}

export function useClick(map: MlMap | null, on: (p: Pt, e: MapMouseEvent) => void) {
  const latest = useRef(on);
  latest.current = on;
  useEffect(() => {
    if (!map) return;
    const click = (e: MapMouseEvent) => latest.current([e.lngLat.wrap().lng, e.lngLat.lat], e);
    map.on('click', click);
    map.getCanvas().style.cursor = 'crosshair';
    return () => { map.off('click', click); map.getCanvas().style.cursor = ''; };
  }, [map]);
}
