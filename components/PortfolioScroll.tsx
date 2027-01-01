"use client";

import { useLayoutEffect, type RefObject } from "react";
import gsap from "gsap";
import { ScrollSmoother } from "gsap/dist/ScrollSmoother";
import { ScrollTrigger } from "gsap/dist/ScrollTrigger";

type Props = {
  wrapperRef: RefObject<HTMLDivElement | null>;
  contentRef: RefObject<HTMLDivElement | null>;
};

function fragmentTarget(hash: string) {
  try {
    return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null;
  }
}

export default function PortfolioScroll({ wrapperRef, contentRef }: Props) {
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const content = contentRef.current;
    if (!wrapper || !content) return;

    gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
    const media = gsap.matchMedia();
    media.add("(pointer: fine) and (prefers-reduced-motion: no-preference)", () => {
      let focusingAnchor = false;
      const root = document.documentElement;
      const previousScrollBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      ScrollTrigger.config({ ignoreMobileResize: true });

      const smoother = ScrollSmoother.create({
        wrapper,
        content,
        smooth: .45,
        ignoreMobileResize: true,
        onFocusIn: () => !focusingAnchor,
      });

      const refresh = () => ScrollTrigger.refresh();
      void document.fonts.ready.then(refresh);
      window.addEventListener("load", refresh, { once: true });

      function trackFragment() {
        const target = fragmentTarget(location.hash);
        if (target && content!.contains(target)) smoother.scrollTo(target, false, "top top");
      }

      function navigate(event: MouseEvent) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null;
        if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;

        const hash = link.hash;
        const target = fragmentTarget(hash);
        if (!target || !content!.contains(target)) return;

        event.preventDefault();
        if (location.hash !== hash) history.pushState(null, "", hash);
        if (!target.hasAttribute("tabindex")) {
          target.tabIndex = -1;
          target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
        }
        focusingAnchor = true;
        target.focus({ preventScroll: true });
        focusingAnchor = false;
        smoother.scrollTo(target, target.id !== "main", "top top");
      }

      trackFragment();
      content.addEventListener("click", navigate);
      window.addEventListener("hashchange", trackFragment);
      return () => {
        content.removeEventListener("click", navigate);
        window.removeEventListener("hashchange", trackFragment);
        window.removeEventListener("load", refresh);
        root.style.scrollBehavior = previousScrollBehavior;
        smoother.kill();
      };
    });
    return () => media.revert();
  }, [wrapperRef, contentRef]);

  return null;
}
