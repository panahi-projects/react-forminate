import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

function sh(cmd, args, cwd) {
  try {
    return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

function readFirst(...files) {
  for (const f of files) {
    try {
      return readFileSync(f, "utf8").trim();
    } catch {
      // try next
    }
  }
  return null;
}

function pkgVersion(benchDir, name) {
  try {
    return JSON.parse(readFileSync(path.join(benchDir, "node_modules", name, "package.json"), "utf8")).version;
  } catch {
    return null;
  }
}

function fileInfo(file) {
  if (!existsSync(file)) return null;
  const buf = readFileSync(file);
  return {
    mtime: statSync(file).mtime.toISOString(),
    sha256: createHash("sha256").update(buf).digest("hex").slice(0, 16),
  };
}

export function collectEnv({ benchDir, chromeVersion, chromePath }) {
  const libRoot = path.resolve(benchDir, "..");
  const cpus = os.cpus();
  const libPkg = JSON.parse(readFileSync(path.join(libRoot, "package.json"), "utf8"));
  const porcelain = sh("git", ["status", "--porcelain"], benchDir);
  return {
    date: new Date().toISOString(),
    machine: {
      cpuModel: cpus[0]?.model ?? null,
      logicalCores: cpus.length,
      totalMemGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
      freeMemGBAtStart: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
      loadAvgAtStart: os.loadavg().map((x) => Math.round(x * 100) / 100),
      os: `${os.type()} ${os.release()} (${os.platform()}/${os.arch()})`,
      osPretty: readFirst("/etc/os-release")?.match(/PRETTY_NAME="([^"]+)"/)?.[1] ?? null,
      cpuGovernor: readFirst("/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor"),
      onAcPower: readFirst("/sys/class/power_supply/AC/online", "/sys/class/power_supply/ACAD/online"),
    },
    chrome: { version: chromeVersion, path: chromePath, headless: true },
    node: process.version,
    git: {
      sha: sh("git", ["rev-parse", "HEAD"], benchDir),
      branch: sh("git", ["rev-parse", "--abbrev-ref", "HEAD"], benchDir),
      dirtyPaths: porcelain === null ? null : porcelain.split("\n").filter(Boolean).length,
    },
    versions: {
      "react-forminate (local)": `${libPkg.version} + working tree at the git sha above (../dist)`,
      "react-forminate (npm)": pkgVersion(benchDir, "react-forminate-npm"),
      react: pkgVersion(benchDir, "react"),
      "react-dom": pkgVersion(benchDir, "react-dom"),
      "react-hook-form": pkgVersion(benchDir, "react-hook-form"),
      "@hookform/resolvers": pkgVersion(benchDir, "@hookform/resolvers"),
      zod: pkgVersion(benchDir, "zod"),
      formik: pkgVersion(benchDir, "formik"),
      yup: pkgVersion(benchDir, "yup"),
      vite: pkgVersion(benchDir, "vite"),
      "playwright-core": pkgVersion(benchDir, "playwright-core"),
    },
    builds: {
      libraryDist: fileInfo(path.join(libRoot, "dist/index.es.js")),
      benchDist: fileInfo(path.join(benchDir, "dist/index.html")),
      benchDistNpm: fileInfo(path.join(benchDir, "dist-npm/index.html")),
    },
  };
}

export function endEnv() {
  return {
    loadAvgAtEnd: os.loadavg().map((x) => Math.round(x * 100) / 100),
    freeMemGBAtEnd: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
  };
}
