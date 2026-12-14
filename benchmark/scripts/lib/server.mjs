import { spawn } from "node:child_process";
import path from "node:path";

/** Starts `vite preview` (which gzips responses through its compression middleware). */
export async function startPreview({ benchDir, port, mode }) {
  const viteBin = path.join(benchDir, "node_modules/vite/bin/vite.js");
  const args = [viteBin, "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"];
  if (mode) args.push("--mode", mode);
  const child = spawn(process.execPath, args, { cwd: benchDir, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const url = `http://127.0.0.1:${port}/`;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`vite preview on ${port} exited:\n${log}`);
    try {
      const res = await fetch(url);
      if (res.ok) return { url, stop: () => stop(child) };
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  stop(child);
  throw new Error(`vite preview on ${port} did not start:\n${log}`);
}

function stop(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
    setTimeout(() => child.exitCode === null && child.kill("SIGKILL"), 3000);
  });
}
