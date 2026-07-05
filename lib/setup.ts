import { intro, outro, log } from "@clack/prompts";
import type { Project } from "./define";

const CYAN = "\x1b[36m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

/** Run every service's setup steps, in order, for the given project. */
export async function setupProject(project: Project): Promise<void> {
  intro(`setup ${project.name}`);

  for (const [serviceName, service] of Object.entries(project.services)) {
    log.step(`${CYAN}${BOLD}• ${project.name}:${serviceName}${RESET}`);
    const steps = service.setup ?? [];
    for (const step of steps) {
      log.info(step.label);
      await step.run({ serviceName, dir: service.dir });
    }
  }

  outro(`${project.name} ready`);
}
