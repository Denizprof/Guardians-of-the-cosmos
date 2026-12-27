// The card of a clicked building.
import { SOURCE } from './constants';
import type { Picked } from './cityLayer';
import { FLOOR_HEIGHT } from './look';

const HOW: Record<number, string> = {
  [SOURCE.mapped]: 'Height as mapped',
  [SOURCE.floors]: 'Height worked out from the mapped number of floors',
  [SOURCE.estimated]: 'Height estimated from nearby buildings and size',
};

export function buildingCard({ tile, id }: Picked): HTMLElement {
  const box = document.createElement('div'), line = (cls: string, text: string, keep = false) => {
    const p = document.createElement('p');
    p.className = cls;
    p.textContent = text;
    if (keep) p.setAttribute('data-no-i18n', ''); // a proper name is never translated
    box.append(p);
  };
  const height = tile.tops[id], source = tile.sources[id];
  box.className = 'city-card';
  if (tile.names[id]) line('city-card-name', tile.names[id], true); else line('city-card-name', 'Building');
  line('city-card-height', `${source === SOURCE.estimated ? 'About ' : ''}${height.toFixed(source === SOURCE.mapped ? 1 : 0)} m tall, about ${Math.max(1, Math.round(height / FLOOR_HEIGHT))} floors`);
  line('city-card-how', HOW[source]);
  line('city-card-how', 'Windows, balconies and colours are drawn, not surveyed');
  return box;
}
