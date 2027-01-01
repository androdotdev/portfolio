import type { LiquidMaterial } from "./liquidMaterial";

export const maxTitleGlyphs = 24;
export const glyphTileSize = 48;
const distanceRange = 10;

export const liquidTitleEvent = "portfolio:liquid-title";

export type LiquidTitleField = {
  pixels: Uint8Array;
  width: number;
  height: number;
  bounds: [number, number, number, number];
  from: Float32Array;
  to: Float32Array;
  count: number;
};

export type LiquidTitleFrame = { field?: LiquidTitleField; progress: number; material?: LiquidMaterial };

function distanceMap(ink: Uint8ClampedArray, width: number, height: number, inside: boolean) {
  const count = width * height;
  const distances = new Float32Array(count);
  const diagonal = Math.SQRT2;
  for (let i = 0; i < count; i++) {
    distances[i] = (ink[i * 4 + 3] >= 128) === inside ? 0 : 10000;
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let closest = distances[i];
      if (x > 0) closest = Math.min(closest, distances[i - 1] + 1);
      if (y > 0) {
        closest = Math.min(closest, distances[i - width] + 1);
        if (x > 0) closest = Math.min(closest, distances[i - width - 1] + diagonal);
        if (x < width - 1) closest = Math.min(closest, distances[i - width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }

  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let closest = distances[i];
      if (x < width - 1) closest = Math.min(closest, distances[i + 1] + 1);
      if (y < height - 1) {
        closest = Math.min(closest, distances[i + width] + 1);
        if (x > 0) closest = Math.min(closest, distances[i + width - 1] + diagonal);
        if (x < width - 1) closest = Math.min(closest, distances[i + width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }

  return distances;
}

type Glyph = {
  font: string;
  text: string;
  x: number;
  baseline: number;
  box: [left: number, top: number, width: number, height: number];
};

function measureGlyphs(words: HTMLElement[], context: CanvasRenderingContext2D) {
  const glyphs: Glyph[] = [];
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const range = document.createRange();

  for (const word of words) {
    const walker = document.createTreeWalker(word, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement ?? word;
      const style = getComputedStyle(parent);
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      context.font = font;
      for (const {segment: text, index} of segmenter.segment(node.textContent ?? "")) {
        if (!text.trim()) continue;
        range.setStart(node, index);
        range.setEnd(node, index + text.length);
        const bounds = range.getBoundingClientRect();
        const metrics = context.measureText(text);
        const inkWidth = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight;
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (inkWidth <= 0 || inkHeight <= 0) continue;

        const ascent = metrics.fontBoundingBoxAscent || parseFloat(style.fontSize) * .78;
        const descent = metrics.fontBoundingBoxDescent || parseFloat(style.fontSize) * .22;
        const baseline = bounds.top + (bounds.height - ascent - descent) / 2 + ascent;
        const paddingX = Math.max(2, inkWidth * .25);
        const paddingY = Math.max(2, inkHeight * .21);
        glyphs.push({
          font, text, x: bounds.left, baseline,
          box: [
            bounds.left - metrics.actualBoundingBoxLeft - paddingX,
            baseline - metrics.actualBoundingBoxAscent - paddingY,
            inkWidth + paddingX * 2,
            inkHeight + paddingY * 2,
          ],
        });
      }
    }
  }
  return glyphs;
}

function rasterizeGlyph(glyph: Glyph, context: CanvasRenderingContext2D) {
  const size = glyphTileSize;
  const [left, top, width, height] = glyph.box;
  context.resetTransform();
  context.clearRect(0, 0, size, size);
  context.setTransform(size / width, 0, 0, size / height, 0, 0);
  context.font = glyph.font;
  context.fillText(glyph.text, glyph.x - left, glyph.baseline - top);
  const ink = context.getImageData(0, 0, size, size).data;
  const toInk = distanceMap(ink, size, size, true);
  const toPaper = distanceMap(ink, size, size, false);
  return Uint8Array.from(toPaper, (distance, i) =>
    Math.round(255 * Math.max(0, Math.min(1, .5 + (distance - toInk[i]) / (2 * distanceRange)))),
  );
}

export function createLiquidTitleField(
  surface: DOMRect, title: DOMRect, nameWords: HTMLElement[], roleWords: HTMLElement[],
): LiquidTitleField | undefined {
  if (!surface.height || !title.width || !title.height) return;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = glyphTileSize;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;

  const layers = [measureGlyphs(nameWords, context), measureGlyphs(roleWords, context)];
  const count = Math.max(layers[0].length, layers[1].length);
  if (!layers[0].length || !layers[1].length || count > maxTitleGlyphs) return;

  const height = glyphTileSize;
  const width = glyphTileSize * count;
  const pixels = new Uint8Array(width * height * 4);
  const from = new Float32Array(maxTitleGlyphs * 4);
  const to = new Float32Array(maxTitleGlyphs * 4);

  layers.forEach((glyphs, channel) => {
    const boxes = channel === 0 ? from : to;
    const tiles = glyphs.map(glyph => rasterizeGlyph(glyph, context));
    for (let i = 0; i < count; i++) {
      // Extra destination glyphs unfurl from the same stroke as their neighbour.
      const glyphIndex = Math.floor((i + .5) * glyphs.length / count);
      const [left, top, boxWidth, boxHeight] = glyphs[glyphIndex].box;
      boxes.set([
        (left - surface.left) / surface.height, (top - surface.top) / surface.height,
        boxWidth / surface.height, boxHeight / surface.height,
      ], i * 4);
      const tile = tiles[glyphIndex];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < glyphTileSize; x++) {
          const output = (y * width + i * glyphTileSize + x) * 4;
          pixels[output + channel] = tile[y * glyphTileSize + x];
          pixels[output + 3] = 255;
        }
      }
    }
  });

  const padding = Math.max(24, title.height * .2);
  return {
    pixels, width, height, from, to, count,
    bounds: [
      (title.left - padding - surface.left) / surface.height,
      (title.top - padding - surface.top) / surface.height,
      (title.width + 2 * padding) / surface.height,
      (title.height + 2 * padding) / surface.height,
    ],
  };
}
