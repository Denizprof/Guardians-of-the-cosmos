// Two workers building tiles; the nearest tile is always next.
import type { FromWorker, ToWorker } from './tile.worker';
import type { CityTile, TileRequest } from './buildTile';

export interface LoaderEvents { tile: (key: string, t: CityTile) => void; failed: (key: string, message: string) => void }
interface Slot { worker: Worker; key: string | null; /** broke down: replaced when there is work again */ broken: boolean }

export class TileLoader {
  private queue: { key: string; request: TileRequest }[] = [];
  private readonly slots: Slot[];
  constructor(private readonly on: LoaderEvents, workers: number, private readonly make: () => Worker = () => new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' })) {
    this.slots = Array.from({ length: workers }, () => { const slot: Slot = { worker: make(), key: null, broken: false }; this.listen(slot); return slot; });
  }

  private listen(slot: Slot): void {
    slot.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      slot.key = null;
      if (data.type === 'tile') this.on.tile(data.key, data.tile);
      else if (data.type === 'failed') this.on.failed(data.key, data.message);
      this.next();
    };
    slot.worker.onerror = (e) => {
      const key = slot.key;
      slot.key = null;
      slot.broken = true;
      slot.worker.terminate();
      if (key) { this.on.failed(key, e.message || 'worker stopped'); this.next(); }
    };
  }

  /** Replaces the waiting list. Tiles being built that are no longer wanted are cancelled. */
  want(list: { key: string; request: TileRequest }[]): void {
    const keys = new Set(list.map((l) => l.key)), busy = new Set(this.slots.map((s) => s.key));
    for (const s of this.slots) if (s.key && !keys.has(s.key)) s.worker.postMessage({ type: 'cancel', key: s.key } satisfies ToWorker);
    this.queue = list.filter((l) => !busy.has(l.key));
    this.next();
  }

  get pending(): number { return this.queue.length + this.slots.filter((s) => s.key).length; }

  private next(): void {
    for (const s of this.slots) {
      if (s.key || !this.queue.length) continue;
      if (s.broken) { s.worker = this.make(); s.broken = false; this.listen(s); }
      const { key, request } = this.queue.shift()!;
      s.key = key;
      s.worker.postMessage({ type: 'build', key, request } satisfies ToWorker);
    }
  }

  stop(): void { this.queue = []; this.slots.forEach((s) => s.worker.terminate()); }
}
