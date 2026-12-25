import { describe, expect, it, vi } from 'vitest';
import { TileLoader } from '../../../src/map/city/loader';
import type { FromWorker, ToWorker } from '../../../src/map/city/tile.worker';

class FakeWorker {
  onmessage: ((e: MessageEvent<FromWorker>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  sent: ToWorker[] = [];
  terminate = vi.fn();
  postMessage(m: ToWorker): void { this.sent.push(m); }
  answer(m: Partial<FromWorker>): void { this.onmessage?.({ data: m } as MessageEvent<FromWorker>); }
  get last(): string { const m = this.sent[this.sent.length - 1]; return m ? `${m.type} ${m.key}` : ''; }
}
function setup() {
  const made: FakeWorker[] = [], on = { tile: vi.fn(), failed: vi.fn() };
  const loader = new TileLoader(on, 2, () => { const w = new FakeWorker(); made.push(w); return w as unknown as Worker; });
  const want = (...keys: string[]) => loader.want(keys.map((key) => ({ key, request: { x: 1, y: 2, exaggeration: 1 } })));
  return { loader, on, want, made, a: made[0], b: made[1] };
}

describe('loading tiles', () => {
  it('gives each worker one tile, nearest first, and the next one when it is done', () => {
    const { loader, on, want, a, b } = setup();
    want('1', '2', '3');
    expect([a.last, b.last, loader.pending]).toEqual(['build 1', 'build 2', 3]);
    b.answer({ type: 'tile', key: '2' });
    expect(on.tile).toHaveBeenCalledWith('2', undefined);
    expect([b.last, loader.pending]).toEqual(['build 3', 2]);
  });
  it('cancels a tile that is no longer wanted, and never builds one twice', () => {
    const { want, a, b } = setup();
    want('1', '2');
    want('2', '9');
    expect([a.last, b.sent.length]).toEqual(['cancel 1', 1]);
    a.answer({ type: 'cancelled', key: '1' });
    expect(a.last).toBe('build 9');
  });
  it('reports a failure and carries on', () => {
    const { loader, on, want, a, b } = setup();
    want('1', '2', '3');
    a.answer({ type: 'failed', key: '1', message: 'HTTP 500' });
    expect(on.failed).toHaveBeenCalledWith('1', 'HTTP 500');
    expect(a.last).toBe('build 3');
    b.answer({ type: 'tile', key: '2' });
    a.answer({ type: 'tile', key: '3' });
    expect(loader.pending).toBe(0);
  });
  it('a worker that breaks down is replaced, and does not hold up the tiles still waiting', () => {
    const { on, want, a, made } = setup();
    want('1', '2', '3');
    a.onerror?.({ message: '' } as ErrorEvent);
    expect(on.failed).toHaveBeenCalledWith('1', 'worker stopped');
    expect(a.terminate).toHaveBeenCalledOnce();
    expect([made.length, made[2].last]).toEqual([3, 'build 3']);
    made[2].answer({ type: 'tile', key: '3' });
    expect(on.tile).toHaveBeenCalledWith('3', undefined);
  });
  it('does not start workers over and over when they cannot start at all', () => {
    const { on, want, made } = setup();
    want('1', '2');
    for (let i = 0; i < made.length && i < 50; i++) made[i].onerror?.({ message: 'no script' } as ErrorEvent);
    expect(on.failed).toHaveBeenCalledTimes(2);
    expect(made.length).toBe(2);
  });
  it('stops its workers', () => {
    const { loader, want, a, b } = setup();
    want('1', '2', '3');
    loader.stop();
    expect([a.terminate.mock.calls.length, b.terminate.mock.calls.length]).toEqual([1, 1]);
  });
});
