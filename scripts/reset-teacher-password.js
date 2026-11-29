import { randomBytes, webcrypto } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const wrangler = join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const input = createInterface({ input: process.stdin, output: process.stdout });

function ask(prompt) {
  return new Promise((resolve) => input.question(prompt, resolve));
}

async function askSecret(prompt) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    return ask(prompt);
  }
  input.close();
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve) => {
    let value = "";
    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.removeListener("data", onData);
          process.exit(130);
        }
        if (character === "\r" || character === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.removeListener("data", onData);
          process.stdout.write("\n");
          resolve(value);
        } else if (character === "\b" || character === "\u007f") {
          value = Array.from(value).slice(0, -1).join("");
        } else {
          value += character;
        }
      }
    };
    process.stdin.on("data", onData);
  });
}

function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

try {
  const email = (await ask("Teacher email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  const password = await askSecret("New password (minimum 12 characters): ");
  if (password.length < 12) throw new Error("Password must contain at least 12 characters.");

  const salt = randomBytes(16);
  const key = await webcrypto.subtle.importKey("raw", Buffer.from(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await webcrypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    key,
    256,
  );
  const encoded = (bytes) => Buffer.from(bytes).toString("base64");
  const passwordHash = `pbkdf2$100000$${encoded(salt)}$${encoded(derived)}`;
  const timestamp = new Date().toISOString();
  const command = `
    UPDATE teachers
    SET password_hash = ${sqlString(passwordHash)}, updated_at = ${sqlString(timestamp)}
    WHERE email = ${sqlString(email)};
    UPDATE teacher_sessions
    SET revoked_at = ${sqlString(timestamp)}
    WHERE teacher_id = (SELECT id FROM teachers WHERE email = ${sqlString(email)})
      AND revoked_at IS NULL;
  `;
  const result = spawnSync(process.execPath, [
    wrangler,
    "d1",
    "execute",
    "itqan_db",
    "--remote",
    "--command",
    command,
  ], { cwd: root, encoding: "utf8", stdio: ["inherit", "pipe", "pipe"] });

  if (result.status !== 0) {
    throw new Error(result.stderr || result.stdout || "Wrangler password reset failed.");
  }
  process.stdout.write(result.stdout);
  console.log("If the account exists, its password has been updated and all teacher sessions revoked.");
} catch (error) {
  console.error(error.message || "Teacher password reset failed.");
  process.exitCode = 1;
} finally {
  input.close();
}
