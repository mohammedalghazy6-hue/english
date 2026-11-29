import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const directories = ["js", "src"];
const errors = [];

function collect(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) collect(path);
    else if (entry.endsWith(".js")) {
      const result = spawnSync(process.execPath, ["--check", path], {
        cwd: root,
        encoding: "utf8",
      });
      if (result.status !== 0) {
        errors.push(`${relative(root, path)}\n${result.stderr || result.stdout}`);
      }
    }
  }
}

for (const directory of directories) collect(join(root, directory));
if (errors.length) {
  console.error(errors.join("\n\n"));
  process.exit(1);
}
console.log("JavaScript syntax check: OK");
