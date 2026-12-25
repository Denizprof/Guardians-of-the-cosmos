// Kept apart from hires.ts so that a worker can use it without loading MapLibre.
/** True for Esri's flat grey placeholder: nearly every pixel is the same light grey (the text is a few white strokes). */
export function isPlaceholder(rgba: Uint8ClampedArray | Uint8Array): boolean {
  let grey = 0;
  const total = rgba.length / 4;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (Math.abs(r - g) < 6 && Math.abs(g - b) < 6 && r > 185 && r < 225) grey++;
  }
  return total > 0 && grey / total > 0.9;
}
