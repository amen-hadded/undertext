// Levels (what the file stores, 0-255) and light (what reaches the eye, 0-1). The two are not proportional:
// half of the light is level 188, not 128. Most programs average levels; the eye averages light.

export const LIGHT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  LIGHT[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function toLevel(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 255;
  return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
}

export const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Contrast between two amounts of light, from 1 (the same) to 21 (black on white), as in the web accessibility rules. */
export const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
