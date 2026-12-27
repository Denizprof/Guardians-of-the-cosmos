import { buildTile, type CityTile, type TileRequest } from './buildTile';
import { BuildingArchive, findArchive } from './overture';

export type ToWorker = { type: 'build'; key: string; request: TileRequest } | { type: 'cancel'; key: string };
export type FromWorker = { type: 'tile'; key: string; tile: CityTile } | { type: 'failed'; key: string; message: string } | { type: 'cancelled'; key: string };

const scope = self as unknown as { onmessage: ((e: MessageEvent<ToWorker>) => void) | null; postMessage: (m: FromWorker, transfer?: Transferable[]) => void };
const running = new Map<string, AbortController>();
let archive: Promise<BuildingArchive> | null = null;
const open = () => (archive ??= findArchive().then((url) => new BuildingArchive(url)).catch((e: unknown) => { archive = null; throw e; }));

async function build(key: string, request: TileRequest): Promise<void> {
  const stop = new AbortController();
  running.set(key, stop);
  try {
    const tile = await buildTile(await open(), request, stop.signal);
    if (stop.signal.aborted) return scope.postMessage({ type: 'cancelled', key });
    scope.postMessage({ type: 'tile', key, tile }, [tile.vertices, tile.indices.buffer, tile.items.data, tile.trees.data]);
  } catch (e) {
    if (stop.signal.aborted) return scope.postMessage({ type: 'cancelled', key });
    // the release may have been replaced while the page was open: look it up again next time
    archive = null;
    scope.postMessage({ type: 'failed', key, message: e instanceof Error ? e.message : String(e) });
  } finally {
    running.delete(key);
  }
}

scope.onmessage = ({ data }) => {
  if (data.type === 'cancel') running.get(data.key)?.abort();
  else void build(data.key, data.request);
};
