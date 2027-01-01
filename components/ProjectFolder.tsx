import type { ReactNode } from "react";
import { LuArrowUpRight } from "react-icons/lu";
import styles from "./ProjectFolder.module.css";

type ProjectFolderProps = {
  id: string;
  name: string;
  category: string;
  description: string;
  href: string;
  source?: string;
  art: ReactNode;
  group?: string;
  theme?: "coral" | "jade" | "violet" | "sunset";
};

export default function ProjectFolder({
  id, name, category, description, href, source, art, group, theme = "violet",
}: ProjectFolderProps) {
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;

  return (
    <details className={styles.folder} name={group}>
      <summary className={styles.summary} aria-labelledby={titleId} aria-describedby={descriptionId}>
        <span className={`${styles.art} ${styles[theme]}`} data-poster-motion>
          <span className={styles.back} aria-hidden="true" />
          <span className={`${styles.sheet} ${styles.left}`} aria-hidden="true" />
          <span className={`${styles.sheet} ${styles.right}`} aria-hidden="true" />
          <span className={styles.sleeve} aria-hidden="true">{art}</span>
          <span className={styles.front} aria-hidden="true" />
          <span className={styles.label}>
            <span className={styles.title} id={titleId}>{name}</span>
            <span className={styles.category} aria-hidden="true"><span>{category}</span></span>
            <span className={styles.description} id={descriptionId}><span>{description}</span></span>
          </span>
        </span>
      </summary>
      <div className={styles.preview}>
        <a className="text-link" href={href} target="_blank" rel="noreferrer">
          Visit {name} <LuArrowUpRight aria-hidden="true" />
        </a>
        {source && (
          <a className="text-link" href={source} target="_blank" rel="noreferrer">
            Source <LuArrowUpRight aria-hidden="true" />
          </a>
        )}
      </div>
    </details>
  );
}
