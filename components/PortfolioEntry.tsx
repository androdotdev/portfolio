"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import dynamic from "next/dynamic";
import PortfolioMotion from "./PortfolioMotion";
import styles from "./PortfolioEntry.module.css";

const PortfolioScroll = dynamic(() => import("./PortfolioScroll"), { ssr: false });
const exitDuration = 680;
type Stage = "checking" | "loading" | "revealing" | "open";

export default function PortfolioEntry({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>("checking");
  const wrapper = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function isDeepLink() {
      return !!location.hash && location.hash !== "#top";
    }

    if (isDeepLink()) {
      setStage("open");
      // Wait for the intro's scroll lock to clear before resolving the fragment.
      const frame = requestAnimationFrame(() => {
        document.querySelector(":target")?.scrollIntoView({ behavior: "instant" });
      });
      return () => cancelAnimationFrame(frame);
    }

    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === "reload") window.scrollTo({ top: 0, behavior: "instant" });

    setStage("loading");
    const root = content.current;
    const surface = root?.querySelector<HTMLCanvasElement>("#hero-liquid");
    const morph = root?.querySelector<HTMLButtonElement>("[data-entry-morph]");
    const heading = root?.querySelector<HTMLElement>("#hero-title");
    const layout = heading?.offsetParent;

    function centerName() {
      if (!heading || !(layout instanceof HTMLElement)) return;
      const restingCenter = layout.getBoundingClientRect().top + heading.offsetTop + heading.offsetHeight / 2;
      heading.style.setProperty("--entry-name-shift", `${window.innerHeight / 2 - restingCenter}px`);
    }

    centerName();
    const sizeObserver = new ResizeObserver(centerName);
    if (heading) sizeObserver.observe(heading);
    if (layout instanceof HTMLElement) sizeObserver.observe(layout);
    window.addEventListener("resize", centerName);
    let active = true;
    let fontsReady = false;

    function reveal() {
      if (!active) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setStage(current => current === "loading" ? (reduced ? "open" : "revealing") : current);
      observer.disconnect();
      sizeObserver.disconnect();
      window.removeEventListener("resize", centerName);
      window.clearTimeout(deadline);
    }

    function checkReadiness() {
      if (!active || !fontsReady) return;
      const surfaceReady = !surface || surface.hasAttribute("data-ready") || surface.hasAttribute("data-unavailable");
      const morphReady = !morph || morph.hasAttribute("data-morph-ready");
      if (surfaceReady && morphReady) {
        reveal();
      }
    }

    const observer = new MutationObserver(checkReadiness);
    if (surface) observer.observe(surface, { attributes: true, attributeFilter: ["data-ready", "data-unavailable"] });
    if (morph) observer.observe(morph, { attributes: true, attributeFilter: ["data-morph-ready"] });
    const deadline = window.setTimeout(reveal, 4500);

    void document.fonts.ready.then(() => {
      fontsReady = true;
      checkReadiness();
    });

    function followDeepLink() {
      if (isDeepLink()) {
        active = false;
        observer.disconnect();
        sizeObserver.disconnect();
        window.removeEventListener("resize", centerName);
        window.clearTimeout(deadline);
        setStage("open");
      }
    }
    window.addEventListener("hashchange", followDeepLink);
    return () => {
      active = false;
      observer.disconnect();
      sizeObserver.disconnect();
      window.removeEventListener("resize", centerName);
      window.clearTimeout(deadline);
      window.removeEventListener("hashchange", followDeepLink);
    };
  }, []);

  useEffect(() => {
    if (stage === "revealing") {
      const timer = window.setTimeout(() => setStage("open"), exitDuration);
      return () => window.clearTimeout(timer);
    }
  }, [stage]);

  const open = stage === "open";
  const showHero = open || stage === "revealing";
  return (
    <div ref={wrapper}>
      <div
        className={styles.entry}
        ref={content}
        inert={!open && stage !== "checking"}
        data-entry-stage={stage}
        data-portfolio-entered={showHero}
        style={{ "--entry-duration": `${exitDuration}ms` } as CSSProperties}
      >
        {showHero && <PortfolioMotion />}
        {open && <PortfolioScroll wrapperRef={wrapper} contentRef={content} />}
        {children}
      </div>
    </div>
  );
}
