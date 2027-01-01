"use client";

import { animate, stagger } from "animejs";
import { useEffect } from "react";

export default function PortfolioMotion() {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    const animations: ReturnType<typeof animate>[] = [];
    const opening = window.scrollY === 0 && (!window.location.hash || window.location.hash === "#top");
    const titles = document.querySelectorAll("[data-opening-title]");

    if (opening && titles.length) {
      animations.push(
        animate(titles, {
          translateY: ["28%", "0%"],
          opacity: [.15, 1],
          delay: stagger(60, { start: 70 }),
          duration: 750,
          ease: "out(4)",
        }),
      );
    }

    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        animations.push(animate(target, {
          scale: [1.065, 1],
          opacity: [.65, 1],
          duration: 720,
          ease: "out(3)",
        }));
      }
    }, { threshold: .15 });

    document.querySelectorAll("[data-poster-motion]").forEach((poster) => observer.observe(poster));

    function stopMotion() {
      observer.disconnect();
      animations.forEach((animation) => animation.revert());
    }

    reducedMotion.addEventListener("change", stopMotion);
    return () => {
      reducedMotion.removeEventListener("change", stopMotion);
      stopMotion();
    };
  }, []);

  return null;
}
