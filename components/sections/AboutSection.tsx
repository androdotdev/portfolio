import type { CSSProperties } from "react";
import { TbBrandOpenai } from "react-icons/tb";
import {
  SiBetterauth,
  SiBun,
  SiClaude,
  SiCplusplus,
  SiDeepseek,
  SiDocker,
  SiDrizzle,
  SiLinux,
  SiModelcontextprotocol,
  SiNextdotjs,
  SiPostgresql,
  SiPython,
  SiTypescript,
} from "react-icons/si";
import DotMatrixImage from "@/components/DotMatrixImage";
import styles from "./AboutSection.module.css";

const groups = [
  {
    label: "Languages",
    items: [
      { name: "TypeScript", icon: SiTypescript, color: "#3178C6" },
      { name: "Python", icon: SiPython, color: "#3776AB" },
      { name: "C++", icon: SiCplusplus, color: "#00599C" },
    ],
  },
  {
    label: "Backend",
    items: [
      { name: "Next.js", icon: SiNextdotjs, color: "#FFFFFF" },
      { name: "Bun", icon: SiBun, color: "#FBF0DF" },
      { name: "PostgreSQL", icon: SiPostgresql, color: "#4169E1" },
      { name: "Drizzle", icon: SiDrizzle, color: "#C5F74F" },
      { name: "Better Auth", icon: SiBetterauth, color: "#E1E0DC" },
    ],
  },
  {
    label: "AI",
    items: [
      { name: "OpenAI", icon: TbBrandOpenai, color: "#FFFFFF" },
      { name: "Claude", icon: SiClaude, color: "#D97757" },
      { name: "DeepSeek", icon: SiDeepseek, color: "#4D6BFE" },
      { name: "MCP", icon: SiModelcontextprotocol, color: "#E1E0DC" },
    ],
  },
  {
    label: "Infra",
    items: [
      { name: "Docker", icon: SiDocker, color: "#2496ED" },
      { name: "Linux", icon: SiLinux, color: "#FCC624" },
    ],
  },
];

export default function AboutSection() {
  return (
    <section className={styles.about} id="about" aria-labelledby="about-title">
      <div className="section">
        <div className={styles.layout}>
          <div className={styles.intro}>
            <h2 className={styles.headline} id="about-title">
              I build systems and test <em>how they hold up.</em>
            </h2>
            <p className={styles.bio}>
              I&apos;m a software engineer working mainly in TypeScript, across backend services, LLM agents and developer tools. I&apos;ve built and shipped my projects end to end, from data model to deployment.
            </p>
          </div>

          <div className={styles.visual}>
            <DotMatrixImage src="/images/meirl.jpeg" aria-hidden="true" />
          </div>
        </div>

        <div className={styles.toolsBlock}>
          <h3 className="eyebrow">Tools</h3>
          <div className={styles.groups}>
            {groups.map(group => (
              <div className={styles.group} key={group.label}>
                <span className={styles.groupLabel}>{group.label}</span>
                <ul className={styles.items}>
                  {group.items.map(({ name, icon: Icon, color }) => (
                    <li key={name} style={{ "--brand": color } as CSSProperties}>
                      <Icon aria-hidden="true" />
                      <span>{name}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
