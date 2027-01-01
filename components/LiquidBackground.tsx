"use client";

import { animate } from "animejs";
import { useEffect, useRef } from "react";
import { stepSpring, type LiquidPhysics } from "@/lib/liquidPhysics";
import type { LiquidMaterial } from "@/lib/liquidMaterial";
import { createLiquidSurface, maxDrops } from "@/lib/liquidSurface";
import { liquidTitleEvent, type LiquidTitleFrame } from "@/lib/liquidTitle";
import styles from "./LiquidBackground.module.css";

const minRadius = .071;
const maxRadius = .252;

/** Horizontal and vertical positions are 0–1. Radius is relative to the surface height. */
export type LiquidBlobSeed = { x: number; y: number; radius: number };

const defaultSeeds: readonly LiquidBlobSeed[] = [
  { x: .064, y: .143, radius: .241 },
  { x: .179, y: .277, radius: .153 },
  { x: .916, y: .797, radius: .238 },
  { x: .781, y: .929, radius: .149 },
  { x: .037, y: .401, radius: .107 },
  { x: .966, y: .593, radius: .123 },
  { x: .244, y: .432, radius: .071 },
  { x: .124, y: .659, radius: .064 },
  { x: .231, y: .803, radius: .055 },
  { x: .856, y: .396, radius: .073 },
  { x: .741, y: .214, radius: .060 },
  { x: .432, y: .067, radius: .052 },
  { x: .523, y: .921, radius: .058 },
];

type Point = { x: number; y: number };
type Drop = Point & {
  radius: number;
  home: Point;
  velocity: Point;
  phase: number;
  sway: number;
  stick: boolean;
  cooldown: number;
  contact?: { target: Drop; duration: number };
  origin?: Drop;
};
type Tear = {
  source: Drop;
  piece: Drop;
  originalRadius: number;
  pieceRadius: number;
  age: number;
  progress: number;
};
type Drag = {
  id: number;
  drop: Drop;
  target: Point;
  offset: Point;
  lastPointer: Point;
  lastTime: number;
  pointerVelocity: Point;
  velocity: Point;
  tension: number;
  travel: number;
};
type Join = {
  piece: Drop;
  target: Drop;
  pieceArea: number;
  targetArea: number;
  transferArea: number;
  offset: Point;
  progress: number;
};

function smoothTravel(progress: number) {
  return progress ** 3 * (10 + progress * (-15 + 6 * progress));
}

type LiquidBackgroundProps = {
  id?: string;
  className?: string;
  interactive?: boolean;
  material?: LiquidMaterial;
  blobs?: boolean;
  seeds?: readonly LiquidBlobSeed[];
  physics?: LiquidPhysics;
};

/** Fill a positioned container with a liquid surface. Render foreground content after it. */
export default function LiquidBackground({
  id, className, interactive = true, material, blobs = true, seeds = defaultSeeds, physics,
}: LiquidBackgroundProps) {
  const dragFrequency = Math.max(.8, physics?.dragFrequency ?? 2.9);
  const elasticity = Math.min(1.5, Math.max(0, physics?.elasticity ?? 1));
  const surfaceTension = Math.max(.25, physics?.surfaceTension ?? 1);
  const surface = useRef<HTMLCanvasElement>(null);
  const appearance = useRef(material);
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    appearance.current = material;
    redraw.current?.();
  }, [material]);

  useEffect(() => {
    const canvas = surface.current;
    if (!canvas) return;

    let renderer = createLiquidSurface(canvas, !blobs);
    if (!renderer) {
      canvas.dataset.unavailable = "";
      return () => { delete canvas.dataset.unavailable; };
    }
    redraw.current = requestFrame;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const flow = { phase: 0 };
    const flowAnimation = animate(flow, {
      phase: [0, Math.PI * 2],
      duration: 24000,
      ease: "linear",
      loop: true,
      autoplay: false,
    });
    const points = new Float32Array(maxDrops * 3);
    const drops: Drop[] = [];
    const bridge = new Float32Array(4);
    const dragFringe = new Float32Array(4);
    const stretch = new Float32Array([1, 0, 0, -1]);
    let stretchedDrop: Drop | undefined;
    let strain = 0;
    let strainVelocity = 0;
    let fringeDrop: Drop | undefined;
    let tear: Tear | undefined;
    let joining: Join | undefined;
    let drag: Drag | undefined;
    let aspect = 1;
    let scale = 1;
    let frame = 0;
    let lastFrame = 0;
    let elapsed = 0;
    let visible = true;
    let title: LiquidTitleFrame | undefined;

    function updateTitle(event: Event) {
      title = (event as CustomEvent<LiquidTitleFrame>).detail;
      requestFrame();
    }

    function resize() {
      if (!canvas || !renderer) return;
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!width || !height) return;
      const previousAspect = aspect;
      const previousScale = scale;
      aspect = width / height;
      scale = Math.min(1, .56 + aspect * .4);
      const density = Math.min(devicePixelRatio, 1.25, Math.sqrt(790_000 / (width * height)));

      renderer.resize(Math.round(width * density), Math.round(height * density));
      if (drops.length) {
        for (const drop of drops) {
          drop.x *= aspect / previousAspect;
          drop.home.x *= aspect / previousAspect;
          drop.radius *= scale / previousScale;
        }
        if (tear) {
          tear.originalRadius *= scale / previousScale;
          tear.pieceRadius *= scale / previousScale;
        }
        if (joining) {
          const areaScale = (scale / previousScale) ** 2;
          joining.pieceArea *= areaScale;
          joining.targetArea *= areaScale;
          joining.transferArea *= areaScale;
          joining.offset.x *= aspect / previousAspect;
        }
      } else if (blobs) {
        seeds.slice(0, maxDrops).forEach((seed, index) => {
          const home = { x: seed.x * aspect, y: seed.y };
          drops.push({
            ...home, home, radius: Math.min(maxRadius, Math.max(minRadius, seed.radius)) * scale,
            phase: index, sway: 1, velocity: { x: 0, y: 0 }, stick: false, cooldown: 0,
          });
        });
      }
      requestFrame();
    }

    function requestFrame() {
      if (renderer && visible && !frame) frame = requestAnimationFrame(update);
    }

    function update(now: number) {
      frame = 0;
      if (!renderer) return;
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 1 / 60;
      lastFrame = now;
      if (!motion.matches) elapsed += dt;

      if (stretchedDrop) {
        const held = drag?.drop === stretchedDrop ? drag : undefined;
        let targetStrain = 0;
        if (held) {
          const dx = held.target.x - stretchedDrop.x;
          const dy = held.target.y - stretchedDrop.y;
          const gap = Math.hypot(dx, dy);
          const pull = gap / stretchedDrop.radius;
          targetStrain = Math.min(1.08, pull * 1.15) * elasticity * (motion.matches ? .42 : 1);
          if (gap > .003) {
            const angle = Math.atan2(stretch[1], stretch[0]);
            const delta = Math.atan2(dy, dx) - angle;
            const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
            const direction = angle + turn * (1 - Math.exp(-dt * 22));
            stretch[0] = Math.cos(direction);
            stretch[1] = Math.sin(direction);
          }

          // Only a sustained pull that is still moving away can overcome surface tension.
          const elapsedSinceMove = Math.max(0, now - held.lastTime);
          const outward = (held.pointerVelocity.x * dx + held.pointerVelocity.y * dy)
            / Math.max(gap, .001) * Math.exp(-elapsedSinceMove / 65);
          held.tension = outward > .52 && pull > .65 && strain > .36
            ? held.tension + dt * Math.min(1.4, (pull - .65) * 2)
            : Math.max(0, held.tension - dt * 2.5);
          if (!tear && !joining && stretchedDrop.radius >= minRadius * scale * Math.SQRT2 &&
              held.tension > .145 * surfaceTension && drops.length < maxDrops) {
            split(held);
          }
        }

        [strain, strainVelocity] = stepSpring(strain, strainVelocity, targetStrain, held ? 4 : 2.85,
          motion.matches ? .96 : held ? .74 : .36, dt);
        stretch[2] = Math.max(-.27 * elasticity, Math.min(1.22 * elasticity, strain));
        stretch[3] = drops.indexOf(stretchedDrop);
        if (stretch[3] < 0 || (!held && Math.abs(strain) < .004 && Math.abs(strainVelocity) < .05)) {
          stretch[2] = 0;
          stretch[3] = -1;
          stretchedDrop = undefined;
        }
      }

      if (tear) {
        tear.age += dt;
        const time = Math.min(1, tear.age / (motion.matches ? .12 : .53));
        const progress = time * time * (3 - 2 * time);
        tear.progress = progress;
        tear.piece.radius = minRadius * scale + (tear.pieceRadius - minRadius * scale) * progress;
        tear.source.radius = Math.sqrt(tear.originalRadius ** 2 - tear.piece.radius ** 2);
        if (time === 1) {
          tear.piece.stick = true;
          tear.piece.cooldown = .25;
          tear = undefined;
        }
      }

      for (const drop of drops) {
        drop.cooldown = Math.max(0, drop.cooldown - dt);
        if (joining?.piece === drop) continue;
        drop.home.x = Math.max(.025, Math.min(aspect - .025, drop.home.x + drop.velocity.x * dt));
        drop.home.y = Math.max(.025, Math.min(.975, drop.home.y + drop.velocity.y * dt));
        const damping = Math.exp(-dt * 3.5);
        drop.velocity.x *= damping;
        drop.velocity.y *= damping;

        const sway = motion.matches ? 0 : Math.sin(flow.phase * 2 + drop.phase * 1.7) * .038 * scale * drop.sway;
        const bob = motion.matches ? 0 : Math.cos(flow.phase * 3 + drop.phase * 2.1) * .032 * scale * drop.sway;
        const held = drag?.drop === drop ? drag : undefined;
        const inset = Math.min(drop.radius * .42, .07);
        const target = held?.target ?? {
          x: Math.max(inset, Math.min(aspect - inset, drop.home.x + sway)),
          y: Math.max(inset, Math.min(1 - inset, drop.home.y + bob)),
        };
        if (held) {
          const frequency = motion.matches ? Math.max(dragFrequency, 4.5) : dragFrequency;
          const damping = motion.matches ? .96 : .77;
          [drop.x, held.velocity.x] = stepSpring(drop.x, held.velocity.x, target.x, frequency, damping, dt);
          [drop.y, held.velocity.y] = stepSpring(drop.y, held.velocity.y, target.y, frequency, damping, dt);
        } else {
          const follow = 1 - Math.exp(-dt * 5.5);
          drop.x += (target.x - drop.x) * follow;
          drop.y += (target.y - drop.y) * follow;
        }
      }

      if (joining) {
        const previous = joining.progress;
        joining.progress = Math.min(1, previous + dt / (motion.matches ? .24 : .82));
        const {piece, target, pieceArea, targetArea, transferArea, progress, offset} = joining;
        const fullMerge = transferArea === pieceArea;
        const closure = smoothTravel(progress);
        const transfer = smoothTravel(Math.max(0, (progress - .09) / .91));
        if (drag?.drop !== target) {
          // Let the receiving blob move toward the incoming mass as their centers close.
          const shift = (closure - smoothTravel(previous)) * transferArea / (pieceArea + targetArea);
          target.x += offset.x * shift;
          target.y += offset.y * shift;
          target.home = { x: target.home.x + offset.x * shift, y: target.home.y + offset.y * shift };
        }
        const spacing = 1 - closure * (fullMerge ? 1 : .42);
        piece.x = target.x + offset.x * spacing;
        piece.y = target.y + offset.y * spacing;
        piece.home = { x: piece.x, y: piece.y };
        piece.radius = Math.sqrt(pieceArea - transferArea * transfer);
        target.radius = Math.sqrt(targetArea + transferArea * transfer);
        if (progress === 1) {
          if (fullMerge) drops.splice(drops.indexOf(piece), 1);
          else moveApart(piece, target);
          joining = undefined;
        }
      }
      if (!joining && !tear) {
        for (const piece of drops) {
          if (!piece.stick || piece.cooldown > 0 || drag?.drop === piece) continue;
          let target: Drop | undefined;
          let nearest = .86;
          for (const drop of drops) {
            if (drop === piece || drop === piece.origin) continue;
            const separation = Math.hypot(drop.x - piece.x, drop.y - piece.y) / (drop.radius + piece.radius);
            if (separation < nearest) {
              target = drop;
              nearest = separation;
            }
          }
          if (target) {
            const duration = piece.contact?.target === target ? piece.contact.duration + dt : dt;
            piece.contact = { target, duration };
            if (duration < .12) continue;
            piece.contact = undefined;
            const pieceArea = piece.radius ** 2;
            const targetArea = target.radius ** 2;
            const capacity = (maxRadius * scale) ** 2 - targetArea;
            const transferArea = pieceArea <= capacity ? pieceArea
              : Math.max(0, Math.min(capacity, pieceArea - (minRadius * scale) ** 2));
            if (transferArea > .00001) {
              const offset = { x: piece.x - target.x, y: piece.y - target.y };
              joining = {piece, target, pieceArea, targetArea, transferArea, offset, progress: 0};
              piece.velocity = { x: 0, y: 0 };
            }
            else moveApart(piece, target);
            break;
          }
          piece.contact = undefined;
          if (Math.hypot(piece.x - piece.home.x, piece.y - piece.home.y) < .008 &&
              Math.hypot(piece.velocity.x, piece.velocity.y) < .01) {
            piece.stick = false;
          }
        }
      }

      points.fill(0);
      let offset = 0;
      for (const drop of drops) {
        points[offset++] = drop.x;
        points[offset++] = drop.y;
        points[offset++] = drop.radius;
      }
      let neckRadius = 0;
      if (tear) {
        bridge[0] = tear.source.x;
        bridge[1] = tear.source.y;
        bridge[2] = tear.piece.x;
        bridge[3] = tear.piece.y;
        const grow = Math.min(1, tear.age / .105);
        neckRadius = tear.pieceRadius * .7 * grow * (1 - tear.progress) ** 1.16;
      } else if (joining) {
        bridge[0] = joining.target.x;
        bridge[1] = joining.target.y;
        bridge[2] = joining.piece.x;
        bridge[3] = joining.piece.y;
        neckRadius = Math.min(joining.piece.radius, joining.target.radius) * .62
          * Math.sin(Math.PI * joining.progress);
      }
      if (fringeDrop) {
        const motionBoost = drag ? Math.min(1, Math.hypot(drag.target.x - fringeDrop.x, drag.target.y - fringeDrop.y) * 9) : 0;
        const targetStrength = drag ? .72 + motionBoost * .28 : 0;
        dragFringe[0] = fringeDrop.x;
        dragFringe[1] = fringeDrop.y;
        dragFringe[2] = fringeDrop.radius;
        dragFringe[3] = motion.matches ? targetStrength : dragFringe[3] +
          (targetStrength - dragFringe[3]) * (1 - Math.exp(-dt * (drag ? 16 : 7)));
        if (!drag && dragFringe[3] < .004) {
          dragFringe[3] = 0;
          fringeDrop = undefined;
        }
      }
      renderer.draw(points, elapsed, bridge, neckRadius, dragFringe, stretch, title, appearance.current);
      if (canvas && !canvas.dataset.ready) canvas.dataset.ready = "true";

      const settling = drops.some(drop =>
        Math.hypot(drop.x - drop.home.x, drop.y - drop.home.y) > .001 ||
        Math.hypot(drop.velocity.x, drop.velocity.y) > .002 || drop.cooldown > 0 || drop.contact
      );
      if ((!motion.matches && (blobs || title?.field)) || drag || tear || joining || settling || fringeDrop || stretchedDrop) requestFrame();
      else lastFrame = 0;
    }

    function pointerPoint(event: PointerEvent): Point {
      const bounds = canvas!.getBoundingClientRect();
      return {
        x: (event.clientX - bounds.left) / bounds.height,
        y: (event.clientY - bounds.top) / bounds.height,
      };
    }

    function pick(point: Point) {
      let hit: Drop | undefined;
      let nearest = 1.16;
      for (const drop of drops) {
        const radiusRatio = Math.hypot(drop.x - point.x, drop.y - point.y) / drop.radius;
        if (radiusRatio < nearest) {
          hit = drop;
          nearest = radiusRatio;
        }
      }
      return hit;
    }

    function start(event: PointerEvent) {
      if (drag || event.button !== 0 || !canvas || !renderer) return;
      const point = pointerPoint(event);
      const drop = pick(point);
      if (!drop) return;
      fringeDrop = drop;
      stretchedDrop = drop;
      strain = 0;
      strainVelocity = 0;
      stretch[2] = 0;
      if (joining?.piece === drop) joining = undefined;
      drop.origin = undefined;
      drop.contact = undefined;
      drop.stick = false;
      drop.sway = 0;
      drop.velocity = { x: 0, y: 0 };
      drag = {
        id: event.pointerId,
        drop,
        target: { x: drop.x, y: drop.y },
        offset: { x: drop.x - point.x, y: drop.y - point.y },
        lastPointer: point,
        lastTime: event.timeStamp,
        pointerVelocity: { x: 0, y: 0 },
        velocity: { ...drop.velocity },
        tension: 0,
        travel: 0,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.dragging = "true";
      requestFrame();
    }

    function move(event: PointerEvent) {
      if (!canvas || !renderer) return;
      const point = pointerPoint(event);
      if (!drag) {
        canvas.dataset.hover = String(Boolean(pick(point)));
        return;
      }
      if (drag.id !== event.pointerId) return;

      const dx = point.x - drag.lastPointer.x;
      const dy = point.y - drag.lastPointer.y;
      drag.travel += Math.hypot(dx, dy);
      const dt = Math.max(.008, (event.timeStamp - drag.lastTime) / 1000);
      const weight = 1 - Math.exp(-dt * 26);
      drag.pointerVelocity.x += (dx / dt - drag.pointerVelocity.x) * weight;
      drag.pointerVelocity.y += (dy / dt - drag.pointerVelocity.y) * weight;
      const radius = drag.drop.radius * .42;
      const inset = Math.min(radius, .07);
      drag.target = {
        x: Math.max(inset, Math.min(aspect - inset, point.x + drag.offset.x)),
        y: Math.max(inset, Math.min(1 - inset, point.y + drag.offset.y)),
      };
      drag.lastPointer = point;
      drag.lastTime = event.timeStamp;
      requestFrame();
    }

    function split(pull: Drag) {
      const drop = pull.drop;
      const home = {
        x: drop.x - stretch[0] * drop.radius * .54,
        y: drop.y - stretch[1] * drop.radius * .54,
      };
      const minimum = minRadius * scale;
      const radius = Math.min(Math.max(drop.radius * .41, minimum), Math.sqrt(drop.radius ** 2 - minimum ** 2));
      const piece: Drop = {
        ...home, home, radius: minimum, origin: drop,
        phase: drop.phase + 1.5, sway: 0, velocity: { x: -stretch[0] * .20, y: -stretch[1] * .20 },
        stick: false, cooldown: 0,
      };
      drops.push(piece);
      tear = {source: drop, piece, pieceRadius: radius, originalRadius: drop.radius, age: 0, progress: 0};
      pull.tension = 0;
    }

    function moveApart(piece: Drop, target: Drop) {
      const startAngle = Math.atan2(piece.home.y - target.y, piece.home.x - target.x);
      const gap = (piece.radius + target.radius) * 1.12;
      const inset = Math.min(piece.radius * .42, .07);
      let best = 0;
      for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
        const angle = startAngle + turn;
        const x = Math.max(inset, Math.min(aspect - inset, target.x + Math.cos(angle) * gap));
        const y = Math.max(inset, Math.min(1 - inset, target.y + Math.sin(angle) * gap));
        const separation = Math.hypot(x - target.x, y - target.y);
        if (separation > best) {
          piece.home = { x, y };
          best = separation;
          if (separation > gap - .003) break;
        }
      }
      piece.stick = false;
      piece.sway = 0;
    }

    function end(event: PointerEvent) {
      if (drag?.id !== event.pointerId || !canvas) return;
      drag.drop.home = { x: drag.drop.x, y: drag.drop.y };
      if (event.type === "pointerup" && !motion.matches) {
        strainVelocity -= Math.min(1.8, drag.travel * 8) * elasticity;
        drag.drop.velocity.x = Math.max(-.65, Math.min(.65, drag.velocity.x * .34));
        drag.drop.velocity.y = Math.max(-.65, Math.min(.65, drag.velocity.y * .34));
      }
      drag.drop.stick = true;
      drag = undefined;
      delete canvas.dataset.dragging;
      requestFrame();
    }

    function loseContext(event: Event) {
      event.preventDefault();
      cancelAnimationFrame(frame);
      frame = 0;
      renderer = undefined;
      flowAnimation.pause();
      if (canvas) {
        canvas.dataset.unavailable = "";
        delete canvas.dataset.ready;
      }
    }

    function restoreContext() {
      if (!canvas) return;
      renderer = createLiquidSurface(canvas, !blobs);
      if (renderer) delete canvas.dataset.unavailable;
      resize();
      syncMotion();
    }

    function syncMotion() {
      if (blobs && renderer && visible && !motion.matches) flowAnimation.resume();
      else flowAnimation.pause();
      requestFrame();
    }

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(canvas);
    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) {
        cancelAnimationFrame(frame);
        frame = 0;
        lastFrame = 0;
      }
      syncMotion();
    });
    viewObserver.observe(canvas);
    canvas.addEventListener(liquidTitleEvent, updateTitle);
    if (interactive && blobs) {
      canvas.addEventListener("pointerdown", start);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", end);
      canvas.addEventListener("pointercancel", end);
      canvas.addEventListener("lostpointercapture", end);
    }
    canvas.addEventListener("webglcontextlost", loseContext);
    canvas.addEventListener("webglcontextrestored", restoreContext);
    motion.addEventListener("change", syncMotion);
    resize();
    syncMotion();

    return () => {
      sizeObserver.disconnect();
      viewObserver.disconnect();
      redraw.current = null;
      cancelAnimationFrame(frame);
      canvas.removeEventListener(liquidTitleEvent, updateTitle);
      canvas.removeEventListener("pointerdown", start);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
      canvas.removeEventListener("webglcontextlost", loseContext);
      canvas.removeEventListener("webglcontextrestored", restoreContext);
      motion.removeEventListener("change", syncMotion);
      flowAnimation.cancel();
      delete canvas.dataset.ready;
      delete canvas.dataset.unavailable;
      delete canvas.dataset.hover;
      delete canvas.dataset.dragging;
      renderer?.dispose();
    };
  }, [blobs, dragFrequency, elasticity, interactive, seeds, surfaceTension]);

  return (
    <canvas
      key={String(blobs)}
      id={id}
      className={className ? `${styles.surface} ${className}` : styles.surface}
      data-passive={interactive && blobs ? undefined : ""}
      ref={surface}
      aria-hidden="true"
    />
  );
}
