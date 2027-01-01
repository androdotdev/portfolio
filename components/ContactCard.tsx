import type { ReactNode } from "react";
import { LuArrowUpRight } from "react-icons/lu";
import styles from "./ContactCard.module.css";

type ContactLink = {
  label: string;
  href: string;
  icon: ReactNode;
  external?: boolean;
};

export default function ContactCard({ links }: { links: readonly ContactLink[] }) {
  return (
    <div className={styles.card}>
      {links.map(({ label, href, icon, external }) => (
        <a key={href} className={styles.action} href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined}>
          <span className={styles.icon} aria-hidden="true">{icon}</span>
          <span className={styles.label}>{label}</span>
          <LuArrowUpRight className={styles.arrow} aria-hidden="true" />
        </a>
      ))}
    </div>
  );
}
