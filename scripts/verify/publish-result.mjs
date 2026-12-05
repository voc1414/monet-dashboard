/** Publish only the newest result, without rebasing across another verifier. */
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const path = "client/public/verify/latest.json";
const git = (args, options = {}) => execFileSync("git", args, {
  encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], ...options,
}).trim();
const checkedAt = (contents) => {
  const parsed = JSON.parse(contents);
  const time = Date.parse(parsed.checkedAt);
  if (typeof parsed.checkedAt !== "string" || !Number.isFinite(time) || !Array.isArray(parsed.items)) {
    throw new Error("invalid verification timestamp or payload");
  }
  return time;
};

const candidate = readFileSync(path, "utf8");
const time = checkedAt(candidate);
const folder = mkdtempSync(join(tmpdir(), "verify-publish-"));
const env = { ...process.env, GIT_INDEX_FILE: join(folder, "index") };
let pushed = "";
let settled = false;
let rejectedBase = "";
try {
  for (let attempt = 0; attempt < 4; attempt++) {
    git(["fetch", "--no-tags", "origin", "refs/heads/main"]);
    const base = git(["rev-parse", "FETCH_HEAD"]);
    const published = git(["show", `${base}:${path}`]);
    if (checkedAt(published) >= time) {
      console.log("A result from the same or a later check is already available.");
      settled = true;
      break;
    }
    if (rejectedBase === base) throw new Error("push rejected without a concurrent change; check repository access");
    git(["read-tree", base], { env });
    const blob = git(["hash-object", "-w", "--stdin"], { input: candidate });
    git(["update-index", "--add", "--cacheinfo", `100644,${blob},${path}`], { env });
    const tree = git(["write-tree"], { env });
    const sha = git(["commit-tree", tree, "-p", base, "-m", "Publish latest verified dashboard result"]);
    try {
      git(["push", "origin", `${sha}:refs/heads/main`]);
      pushed = sha;
      settled = true;
      break;
    } catch {
      rejectedBase = base;
      console.log("Publish collided or was rejected; checking the current main again.");
    }
  }
  if (!settled) throw new Error("too many concurrent updates");
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `pushed=${Boolean(pushed)}\n${pushed ? `sha=${pushed}\n` : ""}`);
  }
  console.log(pushed ? "Published new verification result." : "No verification update was needed.");
} finally {
  rmSync(folder, { recursive: true, force: true });
}
