# dev

A small global CLI that sets up and runs local dev projects. Config-driven: each
project is a TypeScript file under `projects/`, auto-discovered at runtime. Built
with Bun; Bun runs the TypeScript directly, so there is no build step.

## Install

```bash
cd ~/.config/dev
bun install
chmod +x bin/dev.ts
mkdir -p ~/.local/bin
ln -sf ~/.config/dev/bin/dev.ts ~/.local/bin/dev   # ~/.local/bin is on PATH
```

## Commands

```bash
dev list                      # list projects and their services + dirs
dev setup <project>           # run each service's setup steps (install, env)
dev run <project> [service]   # run services concurrently (optionally just one)
dev help                      # usage
```

`dev run` streams each service's output with a colored `[service]` prefix. It
launches every service in its own process group (`setsid sh -c "exec …"`), so
Ctrl+C — or a crashing sibling — tears down the whole tree, including the dev
server / vite grandchild. A plain `kill` on the shell would strand that
grandchild. This relies on `setsid` (util-linux) — present on Linux, not on a
stock macOS PATH.

## Adding a project

Drop a file at `projects/<name>.ts` that default-exports a `defineProject({…})`.
For example:

```ts
import { defineProject, install, ensureEnv } from "../lib/define";

export default defineProject({
  name: "myapp",
  services: {
    api: {
      dir: "~/Projects/myapp-api",
      run: "bun run dev",
      setup: [
        install(),
        ensureEnv(".env", [
          { key: "DATABASE_URL", prompt: "Postgres URL", secret: true },
          { key: "PORT", default: "3000" },
        ]),
      ],
    },
  },
});
```

`setup` steps run in order. `install()` runs `bun install` in the service dir.
`ensureEnv(file, vars)` prompts only for keys missing from the file and appends
the answers; existing keys are left untouched.
