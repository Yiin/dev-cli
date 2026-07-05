import { homedir } from "os";
import { join } from "path";
import { password, text, isCancel, cancel, log, note } from "@clack/prompts";

export type EnvVar = {
  key: string;
  prompt?: string;
  default?: string;
  secret?: boolean;
};

export type StepContext = {
  serviceName: string;
  dir: string;
};

export type Step = {
  label: string;
  run: (ctx: StepContext) => Promise<void>;
};

export type Service = {
  dir: string;
  run: string;
  setup?: Step[];
};

export type Project = {
  name: string;
  services: Record<string, Service>;
};

/** Expand a leading "~/" (or bare "~") to the user's home directory. */
export function expandHome(path: string): string {
  if (path === "~") return homedir();
  if (path.startsWith("~/")) return join(homedir(), path.slice(2));
  return path;
}

/** Identity function that types a project definition. */
export function defineProject(p: Project): Project {
  return p;
}

/** Step that runs `bun install` in the service directory. */
export function install(): Step {
  return {
    label: "install deps",
    async run(ctx: StepContext): Promise<void> {
      const cwd = expandHome(ctx.dir);
      const proc = Bun.spawn(["bun", "install"], {
        cwd,
        stdout: "inherit",
        stderr: "inherit",
      });
      const code = await proc.exited;
      if (code !== 0) {
        throw new Error(`bun install failed in ${cwd} (exit ${code})`);
      }
    },
  };
}

/** Parse the set of keys already declared in an env file's content. */
function presentKeys(content: string): Set<string> {
  const keys = new Set<string>();
  for (const rawLine of content.split("\n")) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    keys.add(line.slice(0, eq).trim());
  }
  return keys;
}

/** Quote a value only when it contains spaces. */
function formatValue(value: string): string {
  return value.includes(" ") ? `"${value}"` : value;
}

/**
 * Step that ensures every declared env var exists in `file`, prompting for
 * any that are missing and appending the answers.
 */
export function ensureEnv(file: string, vars: EnvVar[]): Step {
  return {
    label: `ensure ${file}`,
    async run(ctx: StepContext): Promise<void> {
      const path = join(expandHome(ctx.dir), file);
      const handle = Bun.file(path);
      const exists = await handle.exists();
      const content = exists ? await handle.text() : "";
      const present = presentKeys(content);

      const skipped: string[] = [];
      const added: string[] = [];
      const newLines: string[] = [];

      for (const v of vars) {
        if (present.has(v.key)) {
          skipped.push(v.key);
          continue;
        }

        let value: string;
        if (v.secret) {
          const answer = await password({ message: v.prompt || v.key });
          if (isCancel(answer)) {
            cancel("Setup aborted");
            process.exit(1);
          }
          value = answer;
        } else {
          const answer = await text({
            message: v.prompt || v.key,
            placeholder: v.default,
            defaultValue: v.default,
          });
          if (isCancel(answer)) {
            cancel("Setup aborted");
            process.exit(1);
          }
          value = answer === "" && v.default !== undefined ? v.default : answer;
        }

        newLines.push(`${v.key}=${formatValue(value)}`);
        added.push(v.key);
      }

      if (newLines.length > 0) {
        let out = content;
        if (out.length > 0 && !out.endsWith("\n")) out += "\n";
        out += newLines.join("\n") + "\n";
        await Bun.write(path, out);
      }

      if (added.length === 0) {
        log.info(`${file}: all keys present`);
      } else {
        const lines = [`added:   ${added.join(", ")}`];
        if (skipped.length > 0) lines.push(`present: ${skipped.join(", ")}`);
        note(lines.join("\n"), file);
      }
    },
  };
}
