import styles from "./ProjectArtwork.module.css";

function RelayDiagram() {
  return (
    <span className={styles.relayDiagram}>
      <span className={styles.file}>index.html</span>
      <span className={styles.arrow} />
      <span className={styles.browser}>
        <span className={styles.url}>example.com</span>
        <span className={styles.browserPage}><i /><i /><i /></span>
      </span>
    </span>
  );
}

function LyceumDiagram() {
  return (
    <span className={styles.lyceumDiagram}>
      <span className={styles.codeCard}>
        <span>function total(items) {"{"}</span>
        <span className={styles.highlighted}>return items.length;</span>
        <span>{"}"}</span>
      </span>
      <span className={styles.question}>?</span>
    </span>
  );
}

function GitArchaeologyDiagram() {
  return (
    <img
      className={styles.archaeologyImage}
      src="/images/git-archaeology.webp"
      alt=""
      loading="lazy"
      decoding="async"
    />
  );
}

const diagrams = {
  relay: RelayDiagram,
  lyceum: LyceumDiagram,
  "git-archaeology": GitArchaeologyDiagram,
};

export default function ProjectArtwork({ project }: { project: keyof typeof diagrams }) {
  const Diagram = diagrams[project];
  return (
    <span className={`${styles.artwork} ${styles[project]}`} data-project-art={project}>
      <Diagram />
    </span>
  );
}
