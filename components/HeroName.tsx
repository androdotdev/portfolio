import LiquidTextMorph from "./LiquidTextMorph";
import styles from "./HeroName.module.css";

type HeroNameProps = {
  firstName: string;
  lastName: string;
  role: string;
  canvasId?: string;
};

export default function HeroName({ firstName, lastName, role, canvasId }: HeroNameProps) {
  return (
    <h1 id="hero-title" aria-label={`${firstName} ${lastName}`} className={styles.heading}>
      <LiquidTextMorph
        canvasId={canvasId}
        prepareOnEntry
        duration={850}
        label={`Reveal role: ${role}`}
        fromClassName={styles.name}
        toClassName={styles.role}
        from={[firstName, lastName].map((word, index) => (
          <span className={styles.word} key={index}>
            <span data-liquid-word>{word}</span>
          </span>
        ))}
        to={role}
      />
    </h1>
  );
}
