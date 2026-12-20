#!/usr/bin/env node
// Builds bitwig-extension/ into build/BitwigMcpTs.bwextension against the installed Bitwig API jar.
// Env: JAVA_HOME (JDK 21+), BITWIG_API_JAR (default: C:\Program Files\Bitwig Studio\bin\bitwig.jar)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "bitwig-extension", "src", "main", "java");
const resources = join(root, "bitwig-extension", "src", "main", "resources");
const build = join(root, "build");
const classes = join(build, "classes");
const output = join(build, "BitwigMcpTs.bwextension");
const exe = process.platform === "win32" ? ".exe" : "";

function findJdkTool(name) {
  const candidates = [];
  if (process.env.JAVA_HOME) candidates.push(join(process.env.JAVA_HOME, "bin", name + exe));
  const jdks = join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".jdks");
  if (existsSync(jdks)) for (const dir of readdirSync(jdks)) candidates.push(join(jdks, dir, "bin", name + exe));
  for (const candidate of candidates) if (existsSync(candidate)) return candidate;
  return name; // fall back to PATH
}

const apiJar = process.env.BITWIG_API_JAR ?? "C:\\Program Files\\Bitwig Studio\\bin\\bitwig.jar";
if (!existsSync(apiJar)) {
  console.error(`Bitwig API jar not found: ${apiJar}. Set BITWIG_API_JAR.`);
  process.exit(1);
}

function javaFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? javaFiles(path) : name.endsWith(".java") ? [path] : [];
  });
}

rmSync(build, { recursive: true, force: true });
mkdirSync(classes, { recursive: true });
const sources = javaFiles(src);
const argfile = join(build, "sources.txt");
writeFileSync(argfile, sources.map((s) => `"${s.replaceAll("\\", "/")}"`).join("\n"));

const javac = findJdkTool("javac");
const jar = findJdkTool("jar");
execFileSync(javac, ["--release", "21", "-encoding", "UTF-8", "-Xlint:deprecation", "-cp", apiJar, "-d", classes, `@${argfile}`], { stdio: "inherit" });
execFileSync(jar, ["--create", "--file", output, "-C", classes, ".", "-C", resources, "."], { stdio: "inherit" });

const listing = execFileSync(jar, ["--list", "--file", output], { encoding: "utf8" });
const required = [
  "META-INF/services/com.bitwig.extension.ExtensionDefinition",
  "de/jextcy/bitwigmcpts/BitwigMcpTsExtensionDefinition.class",
  "de/jextcy/bitwigmcpts/BitwigMcpTsExtension.class",
];
const missing = required.filter((entry) => !listing.split(/\r?\n/).includes(entry));
if (missing.length > 0) {
  console.error("Extension archive is missing:", missing);
  process.exit(1);
}
console.log(`Built ${output} (${statSync(output).size} bytes) against ${apiJar}`);
