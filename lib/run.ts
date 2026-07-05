import { expandHome, type Project, type Service } from "./define";

const COLORS = [
  "\x1b[36m", // cyan
  "\x1b[35m", // magenta
  "\x1b[32m", // green
  "\x1b[33m", // yellow
  "\x1b[34m", // blue
];
const RESET = "\x1b[0m";

type Child = {
  name: string;
  proc: Bun.Subprocess<"ignore", "pipe", "pipe">;
  pgid: number;
};

/**
 * Stream a subprocess pipe line-by-line to `out`, prefixing each line with the
 * colored service tag. Partial lines are buffered until the next newline and
 * the remainder is flushed on close.
 */
async function pump(
  stream: ReadableStream<Uint8Array>,
  prefix: string,
  out: NodeJS.WriteStream,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      out.write(`${prefix} ${line}\n`);
    }
  }

  buffer += decoder.decode();
  if (buffer.length > 0) out.write(`${prefix} ${buffer}\n`);
}

/** Kill a process group: SIGINT, then SIGKILL after a grace window. */
function killGroup(pgid: number, grace = 2000): void {
  try {
    process.kill(-pgid, "SIGINT");
  } catch {
    // already gone
  }
  setTimeout(() => {
    try {
      process.kill(-pgid, "SIGKILL");
    } catch {
      // already gone
    }
  }, grace).unref();
}

/**
 * Run a project's services concurrently.
 *
 * Each service is launched via `setsid sh -c "exec <run>"` so it becomes a new
 * session/process-group leader. Killing the group (`process.kill(-pgid, …)`)
 * reaches the whole tree — the dev server / vite grandchild included. A plain
 * `proc.kill()` would only hit the direct child and strand the grandchild.
 */
export async function runProject(
  project: Project,
  only?: string,
): Promise<void> {
  const entries = Object.entries(project.services);
  let selected: [string, Service][];

  if (only) {
    const match = entries.find(([name]) => name === only);
    if (!match) {
      console.error(
        `unknown service "${only}" in project "${project.name}". ` +
          `available: ${entries.map(([n]) => n).join(", ")}`,
      );
      process.exit(1);
    }
    selected = [match];
  } else {
    selected = entries;
  }

  const children: Child[] = [];
  let tearingDown = false;

  function teardown(): void {
    if (tearingDown) return;
    tearingDown = true;
    for (const child of children) killGroup(child.pgid);
  }

  process.on("SIGINT", () => {
    teardown();
    setTimeout(() => process.exit(0), 2500).unref();
  });
  process.on("SIGTERM", () => {
    teardown();
    setTimeout(() => process.exit(0), 2500).unref();
  });

  selected.forEach(([name, service], i) => {
    const color = COLORS[i % COLORS.length];
    const prefix = `${color}[${name}]${RESET}`;

    const proc = Bun.spawn(
      ["setsid", "sh", "-c", `exec ${service.run}`],
      {
        cwd: expandHome(service.dir),
        env: { ...process.env, FORCE_COLOR: "1" },
        stdout: "pipe",
        stderr: "pipe",
      },
    ) as Bun.Subprocess<"ignore", "pipe", "pipe">;

    // With setsid, the child is its own process-group leader: pgid === pid.
    const child: Child = { name, proc, pgid: proc.pid };
    children.push(child);

    void pump(proc.stdout, prefix, process.stdout);
    void pump(proc.stderr, prefix, process.stderr);
  });

  let exitCode = 0;

  // Handle each child's exit the moment it happens. If one crashes while a
  // sibling is still running, tear the sibling down immediately instead of
  // waiting for every child to exit first (which would hang forever, since a
  // dev server never exits on its own).
  await Promise.all(
    children.map(async (child) => {
      const code = await child.proc.exited;
      if (code !== 0 && !tearingDown) {
        console.error(`${child.name} exited with code ${code}; stopping others`);
        exitCode = code;
        teardown();
      }
    }),
  );

  process.exit(exitCode);
}
