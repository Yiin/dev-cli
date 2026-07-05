import { join } from "path";
import { readdir } from "fs/promises";
import type { Project } from "./define";

const projectsDir = join(import.meta.dir, "..", "projects");

/** Load and auto-discover every project defined under projects/. */
export async function loadProjects(): Promise<Map<string, Project>> {
  const map = new Map<string, Project>();
  const entries = await readdir(projectsDir);

  for (const entry of entries) {
    if (!entry.endsWith(".ts")) continue;
    const mod = await import(join(projectsDir, entry));
    const project = mod.default as Project | undefined;
    if (!project) continue;
    const key = project.name || entry.replace(/\.ts$/, "");
    map.set(key, project);
  }

  return map;
}

/** Load a single project by name. */
export async function loadProject(name: string): Promise<Project | undefined> {
  const projects = await loadProjects();
  return projects.get(name);
}
