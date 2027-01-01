import { LuArrowUpRight } from "react-icons/lu";
import ProjectArtwork from "@/components/ProjectArtwork";
import ProjectFolder from "@/components/ProjectFolder";
import { archive, featured, github } from "@/app/portfolio";

export default function WorkSection() {
  return (
    <section className="work" id="work" aria-labelledby="work-title">
      <div className="section">
        <div className="section-heading">
          <h2 id="work-title">Selected <em>work.</em></h2>
          <a className="text-link" href={github} target="_blank" rel="noreferrer">
            GitHub <LuArrowUpRight aria-hidden="true" />
          </a>
        </div>

        <ul className="project-grid">
          {featured.map((project) => (
            <li key={project.name}>
              <ProjectFolder
                id={project.poster}
                name={project.name}
                category={project.type}
                description={project.description}
                href={project.href}
                source={"source" in project ? project.source : undefined}
                group="featured-projects"
                theme={project.theme}
                art={<ProjectArtwork project={project.poster} />}
              />
            </li>
          ))}
        </ul>

        <div className="archive">
          <h3 className="eyebrow">More projects</h3>
          <ul>
            {archive.map((project) => (
              <li key={project.name}>
                <a href={project.href} target="_blank" rel="noreferrer">
                  <span className="archive-name">{project.name}</span>
                  <span className="archive-description">{project.description}</span>
                  <LuArrowUpRight aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="archive" id="open-source">
          <h3 className="eyebrow">Open source</h3>
          <ul>
            <li>
              <a href="https://github.com/shaongitbd/doory" target="_blank" rel="noreferrer">
                <span className="archive-name">Doory</span>
                <span className="archive-description">Merged pull request.</span>
                <LuArrowUpRight aria-hidden="true" />
              </a>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
