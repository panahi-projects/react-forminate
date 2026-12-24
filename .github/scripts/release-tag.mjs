// Usage: node release-tag.mjs <git tag>
// Prints "tag=latest" or "tag=beta" for npm publish, or fails when the release is not safe.
import console from "node:console";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const fail = (message) => {
  console.error(`Not publishing: ${message}`);
  process.exit(1);
};

const gitTag = process.argv[2];
const { name, version } = JSON.parse(readFileSync("package.json", "utf8"));

if (gitTag !== version) {
  fail(`the git tag is ${gitTag}, but package.json says ${version}.`);
}

if (version.includes("-")) {
  console.log("tag=beta");
  process.exit(0);
}

try {
  execFileSync("git", ["merge-base", "--is-ancestor", "HEAD", "origin/main"]);
} catch {
  fail(`${version} is a stable version, but its commit is not on main.`);
}

const latest = execFileSync("npm", ["view", name, "dist-tags.latest"], {
  encoding: "utf8",
}).trim();
const numbers = (value) => value.split("-")[0].split(".").map(Number);
const [next, current] = [numbers(version), numbers(latest)];
const firstDifference = next.findIndex((part, i) => part !== current[i]);

if (firstDifference === -1 || next[firstDifference] < current[firstDifference]) {
  fail(`${version} is not newer than ${latest}, the latest on npm.`);
}

console.log("tag=latest");
