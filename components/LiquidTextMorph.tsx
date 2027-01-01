"use client";

import { animate } from "animejs";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { LiquidMaterial } from "@/lib/liquidMaterial";
import { createLiquidTitleField, liquidTitleEvent, type LiquidTitleField, type LiquidTitleFrame } from "@/lib/liquidTitle";
import LiquidBackground from "./LiquidBackground";
import styles from "./LiquidTextMorph.module.css";

type LiquidTextMorphProps = {
  /** Pass text or wrap each measured word in an element with data-liquid-word. */
  from: ReactNode;
  /** Uses the same word markup as from. */
  to: ReactNode;
  label: string;
  canvasId?: string;
  duration?: number;
  prepareOnEntry?: boolean;
  material?: LiquidMaterial;
  className?: string;
  fromClassName?: string;
  toClassName?: string;
};

function textShapes(content: ReactNode) {
  if (typeof content !== "string") return content;
  return content.split(/\s+/).map((word, index) => <span data-liquid-word key={index}>{word}</span>);
}

type FieldCache = { layout?: string; field?: LiquidTitleField };

function getField(
  surface: HTMLCanvasElement, button: HTMLButtonElement, from: HTMLElement, to: HTMLElement, cache: FieldCache,
  visualOffsetY = 0,
) {
  const surfaceRect = surface.getBoundingClientRect();
  const surfaceBounds = new DOMRect(surfaceRect.x, surfaceRect.y + visualOffsetY, surfaceRect.width, surfaceRect.height);
  const titleBounds = button.getBoundingClientRect();
  const layout = [
    titleBounds.left - surfaceBounds.left, titleBounds.top - surfaceBounds.top,
    titleBounds.width, titleBounds.height, surfaceBounds.height, from.textContent, to.textContent, document.fonts.status,
  ].map(value => typeof value === "number" ? Math.round(value * 4) / 4 : value).join("|");
  if (cache.layout === layout) return cache.field;

  const fromWords = Array.from(from.querySelectorAll<HTMLElement>("[data-liquid-word]"));
  const toWords = Array.from(to.querySelectorAll<HTMLElement>("[data-liquid-word]"));
  if (!fromWords.length || !toWords.length) return;

  cache.field = createLiquidTitleField(surfaceBounds, titleBounds, fromWords, toWords);
  cache.layout = layout;
  return cache.field;
}

/** Share a LiquidBackground by ID, or let the morph render its own transparent surface. */
export default function LiquidTextMorph({
  from: fromContent, to: toContent, label, canvasId, duration = 420, material, className,
  fromClassName, toClassName, prepareOnEntry = false,
}: LiquidTextMorphProps) {
  const [hovered, setHovered] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const sourceLayer = useRef<HTMLSpanElement>(null);
  const destinationLayer = useRef<HTMLSpanElement>(null);
  const morph = useRef({ progress: 0 });
  const cachedField = useRef<FieldCache>({});
  const ownCanvasId = useId();
  const surfaceId = canvasId ?? ownCanvasId;
  const active = hovered || revealed;

  useEffect(() => {
    if (!prepareOnEntry) return;
    const button = trigger.current;
    const from = sourceLayer.current;
    const to = destinationLayer.current;
    const surface = document.getElementById(surfaceId);
    if (!button || !from || !to) return;
    let active = true;
    let fontsReady = false;
    function prepare() {
      if (!active || !fontsReady || !button || !from || !to) return;
      if (surface instanceof HTMLCanvasElement && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        if (surface.hasAttribute("data-ready")) {
          // The entrance translates the heading, but the cached glyphs belong at its resting position.
          const heading = button.closest("h1");
          const transform = heading ? getComputedStyle(heading).transform : "none";
          const visualOffsetY = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
          getField(surface, button, from, to, cachedField.current, visualOffsetY);
        }
        else if (!surface.hasAttribute("data-unavailable")) return;
      }
      button.dataset.morphReady = "";
      observer.disconnect();
    }
    const observer = new MutationObserver(prepare);
    if (surface) observer.observe(surface, { attributes: true, attributeFilter: ["data-ready", "data-unavailable"] });
    void document.fonts.ready.then(() => {
      fontsReady = true;
      prepare();
    });
    return () => {
      active = false;
      observer.disconnect();
      delete button.dataset.morphReady;
    };
  }, [prepareOnEntry, surfaceId]);

  useEffect(() => {
    const button = trigger.current;
    const from = sourceLayer.current;
    const to = destinationLayer.current;
    if (!button || !from || !to) return;
    const element = document.getElementById(surfaceId);
    const surface = element instanceof HTMLCanvasElement ? element : null;
    const state = morph.current;
    const goal = active ? 1 : 0;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    function draw(progress: number, field?: LiquidTitleField) {
      if (!button) return;
      button.dataset.liquidText = field ? "liquid" : progress === 1 ? "role" : "name";
      surface?.dispatchEvent(new CustomEvent(liquidTitleEvent, { detail: { field, progress, material } satisfies LiquidTitleFrame }));
    }

    function settle() {
      state.progress = goal;
      draw(goal);
    }

    if (state.progress === goal || duration <= 0 || motion.matches || !surface?.hasAttribute("data-ready")) {
      settle();
      return;
    }

    const field = getField(surface, button, from, to, cachedField.current);
    if (!field) {
      settle();
      return;
    }

    const animation = animate(state, {
      progress: goal,
      duration: duration * Math.abs(goal - state.progress),
      ease: "inOutSine",
      onUpdate: () => {
        if (state.progress > 0 && state.progress < 1) draw(state.progress, field);
      },
      onComplete: settle,
    });
    function finishWithoutMotion() {
      if (motion.matches || !surface?.hasAttribute("data-ready")) {
        animation.cancel();
        settle();
      }
    }
    motion.addEventListener("change", finishWithoutMotion);
    surface.addEventListener("webglcontextlost", finishWithoutMotion);
    return () => {
      animation.cancel();
      motion.removeEventListener("change", finishWithoutMotion);
      surface.removeEventListener("webglcontextlost", finishWithoutMotion);
    };
  }, [active, duration, material, surfaceId]);

  useEffect(() => {
    const canvas = document.getElementById(surfaceId);
    return () => {
      if (morph.current.progress > 0 && morph.current.progress < 1) {
        canvas?.dispatchEvent(new CustomEvent(liquidTitleEvent, { detail: { progress: 0 } satisfies LiquidTitleFrame }));
      }
    };
  }, [surfaceId]);

  return (
    <button
      ref={trigger}
      type="button"
      className={[styles.trigger, className].filter(Boolean).join(" ")}
      aria-label={label}
      aria-pressed={revealed}
      data-revealed={active}
      data-entry-morph={prepareOnEntry ? "" : undefined}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
      onClick={(event) => {
        const pointerType = (event.nativeEvent as PointerEvent).pointerType;
        const touch = pointerType === "touch" || (!pointerType && window.matchMedia("(hover: none)").matches);
        if (!event.detail || touch || pointerType === "pen") {
          setRevealed((value) => !value);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setHovered(false);
          setRevealed(false);
        }
      }}
    >
      {!canvasId && <LiquidBackground id={ownCanvasId} className={styles.surface} interactive={false} blobs={false} />}
      <span className={styles.layers} aria-hidden="true">
        <span className={[styles.from, fromClassName].filter(Boolean).join(" ")} ref={sourceLayer}>{textShapes(fromContent)}</span>
        <span className={[styles.to, toClassName].filter(Boolean).join(" ")} ref={destinationLayer}>{textShapes(toContent)}</span>
      </span>
    </button>
  );
}
