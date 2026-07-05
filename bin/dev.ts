#!/usr/bin/env bun
import { loadProjects, loadProject } from "../lib/registry";
import { expandHome } from "../lib/define";
import { setupProject } from "../lib/setup";
import { runProject } from "../lib/run";

function usage(): void {
  console.log(
    [
      "dev — set up and run local dev projects",
      "",
      "usage:",
      "  dev list                      list projects and their services",
      "  dev setup <project>           run each service's setup steps",
      "  dev run <project> [service]   run services concurrently",
      "  dev help                      show this help",
    ].join("\n"),
  );
}

async function cmdList(): Promise<void> {
  const projects = await loadProjects();
  if (projects.size === 0) {
    console.log("no projects found");
    return;
  }
  for (const project of projects.values()) {
    console.log(project.name);
    for (const [name, service] of Object.entries(project.services)) {
      console.log(`  ${name}  ${expandHome(service.dir)}`);
    }
  }
}

async function main(): Promise<void> {
  const [cmd, ...rest] = Bun.argv.slice(2);

  switch (cmd) {
    case "list":
      await cmdList();
      break;

    case "setup": {
      const name = rest[0];
      if (!name) {
        console.error("usage: dev setup <project>");
        process.exit(1);
      }
      const project = await loadProject(name);
      if (!project) {
        console.error(`unknown project "${name}"`);
        process.exit(1);
      }
      await setupProject(project);
      break;
    }

    case "run": {
      const name = rest[0];
      const service = rest[1];
      if (!name) {
        console.error("usage: dev run <project> [service]");
        process.exit(1);
      }
      const project = await loadProject(name);
      if (!project) {
        console.error(`unknown project "${name}"`);
        process.exit(1);
      }
      await runProject(project, service);
      break;
    }

    case "help":
    case "--help":
    case "-h":
    case undefined:
      usage();
      break;

    default:
      usage();
      process.exit(1);
  }
}

await main();
