import { defineProject, install, ensureEnv } from "../lib/define";

export default defineProject({
  name: "proga",
  services: {
    api: {
      dir: "~/Projects/proga-api",
      run: "bun run dev",
      setup: [
        install(),
        ensureEnv(".env", [
          { key: "DATABASE_URL", prompt: "Neon Postgres URL", secret: true },
          { key: "PORT", default: "3005" },
        ]),
      ],
    },
    web: {
      dir: "~/Projects/proga-webapp",
      run: "bun run dev",
      setup: [
        install(),
        ensureEnv(".env", [
          { key: "VITE_API_BASE_URL", default: "http://localhost:3005/api" },
        ]),
      ],
    },
  },
});
