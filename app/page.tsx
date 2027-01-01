import PortfolioEntry from "@/components/PortfolioEntry";
import AboutSection from "@/components/sections/AboutSection";
import HeroSection from "@/components/sections/HeroSection";
import SiteFooter from "@/components/sections/SiteFooter";
import WorkSection from "@/components/sections/WorkSection";

export default function Page() {
  return (
    <PortfolioEntry>
      <a className="skip-link" href="#main">Skip to content</a>

      <main id="main">
        <HeroSection />
        <WorkSection />
        <AboutSection />
      </main>

      <SiteFooter />
    </PortfolioEntry>
  );
}
