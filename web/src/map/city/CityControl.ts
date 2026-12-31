// The "3D city" button on the map. It shows only over Türkiye, where the buildings are.
import type { IControl } from 'maplibre-gl';

export type CityStatus = 'hidden' | 'off' | 'far' | 'loading' | 'ready' | 'empty' | 'failed' | 'before';
const TEXT: Record<CityStatus, string> = {
  hidden: '', off: '', far: 'Zoom in to see the buildings', loading: 'Loading buildings…', ready: '', empty: 'No buildings are mapped here',
  before: 'No building data before 1985',
  failed: 'Some buildings could not be loaded. Move the map to try again.',
};

export class CityControl implements IControl {
  private readonly box = document.createElement('div');
  private readonly button = document.createElement('button');
  private readonly tilt = document.createElement('button');
  private readonly note = document.createElement('span');
  constructor(on: { toggle: () => void; tilt: () => void }) {
    this.box.className = 'maplibregl-ctrl city-ctrl';
    this.button.type = this.tilt.type = 'button';
    this.button.className = this.tilt.className = 'tool';
    this.button.textContent = '3D city';
    this.button.title = 'Detailed 3D buildings and streets in Türkiye';
    this.tilt.textContent = 'Tilt view';
    this.tilt.title = 'Look at the buildings from the side';
    this.note.className = 'city-note';
    this.note.setAttribute('role', 'status');
    this.button.addEventListener('click', on.toggle);
    this.tilt.addEventListener('click', on.tilt);
    this.box.append(this.button, this.tilt, this.note);
  }
  onAdd(): HTMLElement { return this.box; }
  onRemove(): void { this.box.remove(); }
  show(status: CityStatus, flat: boolean): void {
    this.box.hidden = status === 'hidden';
    this.button.setAttribute('aria-pressed', String(status !== 'off' && status !== 'hidden'));
    this.tilt.hidden = !flat || !(status === 'loading' || status === 'ready');
    if (this.note.dataset.status === status) return;
    this.note.dataset.status = status;
    this.note.textContent = TEXT[status];
  }
}
