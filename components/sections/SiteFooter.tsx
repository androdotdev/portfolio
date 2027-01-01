import { FaGithub, FaLinkedinIn, FaXTwitter } from "react-icons/fa6";
import { LuArrowUp, LuMail } from "react-icons/lu";
import ContactCard from "@/components/ContactCard";
import DotMatrixText from "@/components/DotMatrixText";
import PointerPopover from "@/components/PointerPopover";
import { github } from "@/app/portfolio";

const contactLinks = [
  { label: "Email", href: "mailto:rishabhmadhwaldev@gmail.com", icon: <LuMail /> },
  { label: "GitHub", href: github, icon: <FaGithub />, external: true },
  { label: "X", href: "https://x.com/androdotdev", icon: <FaXTwitter />, external: true },
  { label: "LinkedIn", href: "https://linkedin.com/in/rishabhmadhwal", icon: <FaLinkedinIn />, external: true },
];

export default function SiteFooter() {
  return (
    <footer className="site-footer" id="contact" aria-labelledby="contact-title">
      <div className="footer-inner">
        <div className="footer-bar">
          <h2 className="eyebrow" id="contact-title">Contact</h2>
          <a href="#top">Back to top <LuArrowUp aria-hidden="true" /></a>
        </div>
        <PointerPopover
          className="footer-contact"
          triggerClassName="footer-name"
          label="Rishabh contact links"
          width="19.25rem"
          hoverTarget="[data-dot-matrix-ink]"
          keyboardColumns={2}
          trigger={<DotMatrixText className="footer-matrix" text="RISHABH" aria-hidden="true" />}
        >
          <ContactCard links={contactLinks} />
        </PointerPopover>
      </div>
    </footer>
  );
}
