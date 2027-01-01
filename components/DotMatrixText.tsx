"use client";

import { type ComponentPropsWithoutRef, useEffect, useRef } from "react";
import styles from "./DotMatrixText.module.css";

const colors = ["#a9a9a9", "#b8b8b8", "#c4c4c4", "#d0d0d0", "#dbdbdb", "#e6e6e6", "#f2f2f2", "#fff"];
const MAX_TRAILS = 8;
const DURATION = 850;

type Point = { x: number; y: number };
type Trail = Point & { time: number };
type DotMatrixTextProps = Omit<ComponentPropsWithoutRef<"span">, "children"> & {
  text: string;
  heatOnHover?: boolean;
};

export default function DotMatrixText({ text, heatOnHover = true, className, ...props }: DotMatrixTextProps) {
  const matrix = useRef<HTMLSpanElement>(null);
  const surface = useRef<HTMLCanvasElement>(null);
  const ink = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const container = matrix.current;
    const canvas = surface.current;
    const inkArea = ink.current;
    if (!container || !canvas || !inkArea) return;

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
    let letters: Point[] = [];
    let pointer: Point | undefined;
    let pending: Trail | undefined;
    let request = 0;
    let resizeRequest = 0;
    let disposed = false;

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

      for (const dot of letters) {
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
        groups[Math.round(heat * (colors.length - 1))].push(dot);
      }

      context.clearRect(0, 0, width, height);
      groups.forEach((group, index) => {
        context.fillStyle = colors[index];
        context.beginPath();
        const radius = step * (.34 + index * .011);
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
      if (!container || !canvas || !context || !mask || disposed) return;
      width = container.clientWidth;
      height = container.clientHeight;
      if (!width || !height) return;

      const pixelRatio = Math.min(devicePixelRatio, 2);
      canvas.width = Math.ceil(width * pixelRatio);
      canvas.height = Math.ceil(height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      if (!text.trim()) return;
      const columns = width < 540 ? 95 : Math.min(200, Math.round(width / 5.8));
      step = width / columns;
      const rows = Math.max(1, Math.floor(height / step));
      mask.canvas.width = columns;
      mask.canvas.height = rows;
      const family = getComputedStyle(container).fontFamily;
      mask.font = `800 20px ${family}`;
      const sample = mask.measureText(text);
      const size = Math.min(20 * (columns - 3) / sample.width, rows * 1.12);
      mask.font = `800 ${size}px ${family}`;
      const metrics = mask.measureText(text);
      mask.textAlign = "center";
      mask.fillText(text, columns / 2, (rows + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
      const pixels = mask.getImageData(0, 0, columns, rows).data;

      letters = [];
      let left = columns;
      let right = -1;
      let top = rows;
      let bottom = -1;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          if (pixels[(y * columns + x) * 4 + 3] > 95) {
            letters.push({x: (x + .5) * step, y: (y + .5) * step});
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
        }
      }
      if (inkArea && letters.length) {
        inkArea.style.inset = `${top * step}px ${width - (right + 1) * step}px ${height - (bottom + 1) * step}px ${left * step}px`;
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

    const observer = new ResizeObserver(scheduleResize);
    observer.observe(container);
    void document.fonts.ready.then(scheduleResize);
    container.addEventListener("pointermove", move);
    container.addEventListener("pointerleave", leave);
    container.addEventListener("pointercancel", leave);
    reducedMotion.addEventListener("change", leave);

    return () => {
      disposed = true;
      observer.disconnect();
      cancelAnimationFrame(request);
      cancelAnimationFrame(resizeRequest);
      container.removeEventListener("pointermove", move);
      container.removeEventListener("pointerleave", leave);
      container.removeEventListener("pointercancel", leave);
      reducedMotion.removeEventListener("change", leave);
      delete container.dataset.ready;
    };
  }, [text, heatOnHover]);


  return (
    <span {...props} className={className ? `${styles.matrix} ${className}` : styles.matrix} ref={matrix}>
      <span className={styles.fallback}>{text}</span>
      <canvas aria-hidden="true" ref={surface} />
      <span className={styles.ink} data-dot-matrix-ink ref={ink} aria-hidden="true" />
    </span>
  );
}
