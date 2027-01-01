import { LuArrowDown } from "react-icons/lu";
import HeroName from "@/components/HeroName";
import LiquidBackground from "@/components/LiquidBackground";

const canvasId = "hero-liquid";

export default function HeroSection() {
  return (
    <section className="hero" id="top" aria-labelledby="hero-title">
      <LiquidBackground id={canvasId} />
      <p className="hero-liquid-hint">Drag the liquid</p>
      <div className="hero-inner">
        <HeroName canvasId={canvasId} firstName="Rishabh" lastName="Madhwal" role="Software engineer" />
        <div className="hero-caption" data-opening-title>
          <p className="hero-copy">
            <span className="sr-only">I build backend systems, AI agent tooling and products for developers.</span>
            <span className="rotating-copy" aria-hidden="true">
              <span>I build backend systems.</span>
              <span>I build AI agent tooling.</span>
              <span>I build for developers.</span>
            </span>
          </p>
          <a className="hero-link" href="#work">
            View work <LuArrowDown aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
