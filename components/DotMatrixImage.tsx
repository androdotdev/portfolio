"use client";

import { type ComponentPropsWithoutRef, useEffect, useRef } from "react";
import styles from "./DotMatrixImage.module.css";

const colors = ["#2f2f2f", "#454545", "#5c5c5c", "#757575", "#909090", "#adadad", "#cccccc", "#ffffff"];
const MAX_TRAILS = 8;
const DURATION = 850;

type Point = { x: number; y: number };
type Trail = Point & { time: number };
type Dot = Point & { base: number };
type DotMatrixImageProps = Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  src: string;
  heatOnHover?: boolean;
};

export default function DotMatrixImage({ src, heatOnHover = true, className, ...props }: DotMatrixImageProps) {
  const matrix = useRef<HTMLSpanElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = matrix.current;
    const canvas = surface.current;
    if (!container || !canvas) return;

    const context = canvas.getContext("2d", { desynchronized: true });
    const mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    if (!context || !mask) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const trails: Trail[] = [];
    const weights = new Array<number>(MAX_TRAILS);
    const groups: Point[][] = colors.map(() => []);
    let width = 0;
    let height = 0;
    let step = 0;
    let dots: Dot[] = [];
    let pointer: Point | undefined;
    let pending: Trail | undefined;
    let request = 0;
    let resizeRequest = 0;
    let disposed = false;
    let loaded = false;

    const image = new Image();
    image.decoding = "async";

    function paint(now: number) {
      request = 0;
      if (!context) return;

      if (pending) {
        const rect = container!.getBoundingClientRect();
        const point = { x: pending.x - rect.left, y: pending.y - rect.top, time: pending.time };
        pointer = point;
        trails.push(point);
        if (trails.length > MAX_TRAILS) trails.shift();
        pending = undefined;
      }

      let trailCount = 0;
      for (let i = 0; i < trails.length; i++) {
        const trail = trails[i];
        const weight = 1 - (now - trail.time) / DURATION;
        if (weight <= 0) continue;
        trails[trailCount] = trail;
        weights[trailCount] = weight;
        trailCount++;
      }
      trails.length = trailCount;

      const reach = Math.max(55, Math.min(155, width * .11));
      const reachSquared = reach * reach;
      for (const group of groups) group.length = 0;

      for (const dot of dots) {
        let level = dot.base;
        let heat = 0;
        for (let i = 0; i < trailCount; i++) {
          const point = trails[i];
          const dx = dot.x - point.x;
          const dy = dot.y - point.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared >= reachSquared) continue;
          const value = (1 - distanceSquared / reachSquared) * weights[i];
          if (value > heat) heat = value;
        }
        if (pointer) {
          const dx = dot.x - pointer.x;
          const dy = dot.y - pointer.y;
          const distanceSquared = dx * dx + dy * dy;
          if (distanceSquared < reachSquared) {
            const value = 1 - distanceSquared / reachSquared;
            if (value > heat) heat = value;
          }
        }
        if (heat > 0) {
          const boosted = Math.round(heat * (colors.length - 1));
          if (boosted > level) level = boosted;
        }
        groups[level].push(dot);
      }

      context.clearRect(0, 0, width, height);
      groups.forEach((group, index) => {
        context.fillStyle = colors[index];
        context.beginPath();
        const radius = step * (.26 + index * .032);
        for (const dot of group) {
          context.moveTo(dot.x + radius, dot.y);
          context.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
        }
        context.fill();
      });

      if (trailCount) request = requestAnimationFrame(paint);
    }

    function resize() {
      resizeRequest = 0;
      if (!container || !canvas || !context || !mask || disposed || !loaded) return;
      width = container.clientWidth;
      height = container.clientHeight;
      if (!width || !height || !image.naturalWidth || !image.naturalHeight) return;

      const pixelRatio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.ceil(width * pixelRatio);
      canvas.height = Math.ceil(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const columns = Math.max(48, Math.min(112, Math.round(width / 4.2)));
      const rows = Math.max(1, Math.round(columns * (image.naturalHeight / image.naturalWidth)));
      mask.canvas.width = columns;
      mask.canvas.height = rows;
      mask.imageSmoothingEnabled = true;
      mask.drawImage(image, 0, 0, columns, rows);
      const pixels = mask.getImageData(0, 0, columns, rows).data;

      const stepX = width / columns;
      const stepY = height / rows;
      step = Math.min(stepX, stepY);
      dots = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const index = (y * columns + x) * 4;
          const luminance = (.2126 * pixels[index] + .7152 * pixels[index + 1] + .0722 * pixels[index + 2]) / 255;
          const nx = (x + .5) / columns * 2 - 1;
          const ny = (y + .5) / rows * 2 - 1;
          const distance = Math.hypot(nx, ny);
          const fade = Math.min(1, Math.max(0, (1 - distance) / .5));
          const base = Math.min(1, Math.max(0, Math.pow(luminance, .8) * (.3 + .7 * fade)));
          dots.push({
            x: (x + .5) * stepX,
            y: (y + .5) * stepY,
            base: Math.round(base * (colors.length - 1)),
          });
        }
      }

      if (request) cancelAnimationFrame(request);
      request = 0;
      paint(performance.now());
      container.dataset.ready = "true";
    }

    function scheduleResize() {
      if (resizeRequest || disposed) return;
      resizeRequest = requestAnimationFrame(resize);
    }

    function move(event: PointerEvent) {
      if (!heatOnHover || reducedMotion.matches || !container) return;
      pending = { x: event.clientX, y: event.clientY, time: performance.now() };
      if (!request) request = requestAnimationFrame(paint);
    }

    function leave() {
      pointer = undefined;
      pending = undefined;
      if (reducedMotion.matches) trails.length = 0;
      if (!request) request = requestAnimationFrame(paint);
    }

    image.onload = () => {
      if (disposed) return;
      loaded = true;
      container.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
      scheduleResize();
    };
    image.src = src;

    const observer = new ResizeObserver(scheduleResize);
    observer.observe(container);
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerleave", leave);
    container.addEventListener("pointercancel", leave);
    reducedMotion.addEventListener("change", leave);

    return () => {
      disposed = true;
      image.onload = null;
      observer.disconnect();
      cancelAnimationFrame(request);
      cancelAnimationFrame(resizeRequest);
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerleave", leave);
      container.removeEventListener("pointercancel", leave);
      reducedMotion.removeEventListener("change", leave);
      delete container.dataset.ready;
    };
  }, [src, heatOnHover]);

  return (
    <span {...props} className={className ? `${styles.matrix} ${className}` : styles.matrix} ref={matrix}>
      <canvas aria-hidden="true" ref={surface} />
    </span>
  );
}
