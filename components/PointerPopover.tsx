"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import styles from "./PointerPopover.module.css";

type Point = { x: number; y: number };
type Side = "above" | "below";
type Follow = {
  current: Point;
  target: Point;
  offset: number;
  targetOffset: number;
  rootLeft: number;
  rootTop: number;
  rootWidth: number;
  rootHeight: number;
  panelHeight: number;
  halfWidth: number;
  pointerClientX: number;
  frame: number;
  previousTime: number;
  reducedMotion: boolean;
  side: Side;
};

type PointerPopoverProps = {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  className?: string;
  triggerClassName?: string;
  width?: string;
  hoverTarget?: string;
  keyboardColumns?: number;
};

const GAP = 14;

function sideFor(anchorY: number, panelHeight: number): Side {
  const clearance = panelHeight + GAP;
  return anchorY < clearance && window.innerHeight - anchorY > anchorY ? "below" : "above";
}

function offsetFor(side: Side, panelHeight: number) {
  return side === "below" ? GAP : -(panelHeight + GAP);
}

export default function PointerPopover({
  trigger, label, children, className, triggerClassName, width = "16rem",
  hoverTarget, keyboardColumns = 1,
}: PointerPopoverProps) {
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const follow = useRef<Follow | null>(null);
  const hideTimer = useRef<number | undefined>(undefined);
  const focusOnOpen = useRef(false);
  const dismissed = useRef(false);
  const panelId = useId();
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [anchored, setAnchored] = useState(false);
  const visible = hover || pinned;

  function stopFollowing() {
    const state = follow.current;
    if (!state) return;
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    state.previousTime = 0;
  }

  function renderCard(state: Follow) {
    const card = panel.current;
    if (!card) return;
    if (card.dataset.side !== state.side) card.dataset.side = state.side;
    const half = state.halfWidth;
    const maxX = Math.max(half, state.rootWidth - half);
    const clampedX = Math.min(Math.max(state.current.x, half), maxX);
    card.style.setProperty("--pointer-x", `${state.current.x}px`);
    card.style.setProperty("--panel-x", `${clampedX - half}px`);
    card.style.setProperty("--panel-y", `${state.current.y + state.offset}px`);
  }

  function tick(now: number) {
    const state = follow.current;
    if (!state) return;
    state.frame = 0;
    const card = panel.current;
    if (!card) return;

    const dt = state.previousTime ? Math.min(now - state.previousTime, 50) : 16;
    state.previousTime = now;

    const bounds = root.current?.getBoundingClientRect();
    if (bounds) {
      state.rootLeft = bounds.left;
      state.rootTop = bounds.top;
      state.rootWidth = bounds.width;
      state.rootHeight = bounds.height;
    }
    state.target.x = state.pointerClientX - state.rootLeft;
    state.target.y = state.rootHeight / 2;

    const nextSide = sideFor(state.rootTop + state.target.y, state.panelHeight);
    if (nextSide !== state.side) {
      state.side = nextSide;
      state.targetOffset = offsetFor(nextSide, state.panelHeight);
    }

    const dx = state.target.x - state.current.x;
    const dy = state.target.y - state.current.y;
    const dOffset = state.targetOffset - state.offset;
    const settled = Math.abs(dx) < .5 && Math.abs(dy) < .5 && Math.abs(dOffset) < .5;
    const step = state.reducedMotion || settled ? 1 : 1 - Math.exp(-dt / 30);
    state.current.x += dx * step;
    state.current.y += dy * step;
    state.offset += dOffset * step;

    renderCard(state);

    if (settled) {
      state.previousTime = 0;
    } else {
      state.frame = requestAnimationFrame(tick);
    }
  }

  function startFollowing(clientX: number) {
    const bounds = root.current?.getBoundingClientRect();
    const card = panel.current;
    if (!bounds || !card) return;
    stopFollowing();
    const panelHeight = card.offsetHeight || 100;
    const halfWidth = card.offsetWidth / 2 || bounds.width / 2;
    const x = clientX - bounds.left;
    const y = bounds.height / 2;
    const side = sideFor(bounds.top + y, panelHeight);
    const offset = offsetFor(side, panelHeight);
    const state: Follow = {
      current: { x, y },
      target: { x, y },
      offset,
      targetOffset: offset,
      rootLeft: bounds.left,
      rootTop: bounds.top,
      rootWidth: bounds.width,
      rootHeight: bounds.height,
      panelHeight,
      halfWidth,
      pointerClientX: clientX,
      frame: 0,
      previousTime: 0,
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      side,
    };
    follow.current = state;
    renderCard(state);
    setAnchored(true);
  }

  function inHoverTarget(target: EventTarget | null) {
    return !hoverTarget || (target instanceof Element && Boolean(target.closest(hoverTarget)));
  }

  function closeCard() {
    stopFollowing();
    window.clearTimeout(hideTimer.current);
    setHover(false);
    setPinned(false);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && visible) {
      event.preventDefault();
      dismissed.current = Boolean(root.current?.matches(":hover"));
      closeCard();
      button.current?.focus();
      return;
    }

    const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target === button.current) {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      stopFollowing();
      setAnchored(false);
      setPinned(true);
      if (visible) panel.current?.querySelector<HTMLElement>("a[href], button:enabled")?.focus();
      else focusOnOpen.current = true;
      return;
    }

    const links = Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:enabled") ?? []);
    const current = links.findIndex(link => link === event.target);
    if (current < 0) return;
    event.preventDefault();
    const offset = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1
      : event.key === "ArrowUp" ? -keyboardColumns : keyboardColumns;
    const next = event.key === "Home" ? 0 : event.key === "End" ? links.length - 1
      : (current + offset + links.length) % links.length;
    links[next]?.focus();
  }

  useLayoutEffect(() => {
    if (!visible || !panel.current) return;
    const card = panel.current;
    if (anchored && follow.current) {
      const state = follow.current;
      const panelHeight = card.offsetHeight || state.panelHeight;
      const halfWidth = card.offsetWidth / 2 || state.halfWidth;
      if (panelHeight !== state.panelHeight || halfWidth !== state.halfWidth) {
        state.panelHeight = panelHeight;
        state.halfWidth = halfWidth;
        state.targetOffset = offsetFor(state.side, panelHeight);
        if (state.reducedMotion) state.offset = state.targetOffset;
      }
      renderCard(state);
    } else if (!anchored) {
      card.style.removeProperty("--panel-x");
      card.style.removeProperty("--panel-y");
      card.style.removeProperty("--pointer-x");
    }
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      card.querySelector<HTMLElement>("a[href], button:enabled")?.focus();
    }
  }, [visible, anchored]);

  useEffect(() => {
    const rootEl = root.current;
    const card = panel.current;
    if (!rootEl || !card) return;
    const observer = new ResizeObserver(() => {
      if (!card.hasAttribute("data-open") || !card.hasAttribute("data-anchored")) return;
      const state = follow.current;
      if (!state) return;
      state.panelHeight = card.offsetHeight;
      state.halfWidth = card.offsetWidth / 2;
      state.targetOffset = offsetFor(state.side, state.panelHeight);
      if (!state.frame) state.frame = requestAnimationFrame(tick);
    });
    observer.observe(rootEl);
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    cancelAnimationFrame(follow.current?.frame ?? 0);
    window.clearTimeout(hideTimer.current);
  }, []);

  return (
    <div
      className={className ? `${styles.root} ${className}` : styles.root}
      ref={root}
      onPointerEnter={() => {
        window.clearTimeout(hideTimer.current);
        dismissed.current = false;
      }}
      onPointerLeave={() => {
        stopFollowing();
        dismissed.current = false;
        hideTimer.current = window.setTimeout(() => setHover(false), 200);
      }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPinned(false); }}
      onKeyDown={handleKeys}
    >
      <button
        className={triggerClassName ? `${styles.trigger} ${triggerClassName}` : styles.trigger}
        ref={button}
        type="button"
        aria-label={label}
        aria-controls={panelId}
        aria-expanded={visible}
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse" || pinned) return;
          const inTarget = inHoverTarget(event.target);
          if (dismissed.current) {
            if (!inTarget) dismissed.current = false;
            return;
          }
          const state = follow.current;
          if (!hover || !state) {
            if (!inTarget) return;
            const bounds = root.current?.getBoundingClientRect();
            if (!bounds || event.clientY - bounds.top < bounds.height / 2) return;
            startFollowing(event.clientX);
            setHover(true);
            return;
          }
          if (event.clientY - state.rootTop < state.rootHeight / 2) {
            stopFollowing();
            return;
          }
          state.pointerClientX = event.clientX;
          if (!state.frame) state.frame = requestAnimationFrame(tick);
        }}
        onClick={(event) => {
          const pointerType = (event.nativeEvent as PointerEvent).pointerType;
          const mouse = event.detail > 0 && (!pointerType || pointerType === "mouse");
          if (mouse && !inHoverTarget(event.target)) return;
          if (pinned) {
            closeCard();
            return;
          }
          if (mouse) {
            const state = hover ? follow.current : null;
            if (state) {
              state.pointerClientX = event.clientX;
              if (!state.frame) state.frame = requestAnimationFrame(tick);
            } else {
              startFollowing(event.clientX);
            }
          } else {
            stopFollowing();
            setAnchored(false);
          }
          setPinned(true);
          setHover(false);
        }}
      >
        {trigger}
      </button>
      <div
        className={styles.panel}
        ref={panel}
        id={panelId}
        data-anchored={anchored ? "" : undefined}
        data-open={visible ? "" : undefined}
        aria-hidden={!visible ? true : undefined}
        inert={!visible}
        onPointerEnter={stopFollowing}
        onFocus={() => {
          stopFollowing();
          setPinned(true);
        }}
        style={{ width: `min(${width}, 100%)` }}
      >
        {anchored && <span className={styles.tip} aria-hidden="true" />}
        {children}
      </div>
    </div>
  );
}
