import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import exifr from "exifr";

const DEFAULT_SOURCE_DIR = "/run/media/spinelli/9506367e-e9ef-4125-af5b-e95889d7aee6/home/spinelli/condiviso/Immagini";
const DEFAULT_TARGET_DIR = "/discone/condiviso/Immagini";

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function isJpgFile(fileName: string): boolean {
  return /\.(jpe?g)$/i.test(fileName);
}

async function walkDirectory(dir: string, onFile: (filePath: string) => Promise<void>): Promise<void> {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      await walkDirectory(fullPath, onFile);
      continue;
    }

    if (entry.isFile() && isJpgFile(entry.name)) {
      await onFile(fullPath);
    }
  }
}

async function sha256File(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);

    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

async function collectJpgFiles(rootDir: string): Promise<string[]> {
  const files: string[] = [];

  if (!fs.existsSync(rootDir)) {
    return files;
  }

  await walkDirectory(rootDir, async (filePath) => {
    files.push(filePath);
  });

  return files;
}

async function collectJpgHashes(
  rootDir: string,
  onProgress?: (processed: number, total: number, filePath: string) => void,
): Promise<Map<string, string[]>> {
  return collectJpgHashesFromRoots([rootDir], onProgress);
}

async function collectJpgHashesFromRoots(
  rootDirs: string[],
  onProgress?: (processed: number, total: number, filePath: string) => void,
): Promise<Map<string, string[]>> {
  const hashes = new Map<string, string[]>();
  const allFiles: string[] = [];

  for (const rootDir of rootDirs) {
    const files = await collectJpgFiles(rootDir);
    allFiles.push(...files);
  }

  const total = allFiles.length;

  for (let index = 0; index < allFiles.length; index += 1) {
    const filePath = allFiles[index];
    const digest = await sha256File(filePath);
    const fileList = hashes.get(digest) ?? [];
    fileList.push(filePath);
    hashes.set(digest, fileList);

    onProgress?.(index + 1, total, filePath);
  }

  return hashes;
}

function renderProgressBar(processed: number, total: number): string {
  const percent = total === 0 ? 100 : Math.min(100, Math.max(0, Math.round((processed / total) * 100)));
  const width = 20;
  const filled = total === 0 ? width : Math.round((processed / total) * width);
  const bar = "#".repeat(Math.max(0, filled)).padEnd(width, "-");
  return `[${bar}] ${percent}%`;
}

function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }

  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }

  return `${seconds}s`;
}

function formatEta(startTime: number, processed: number, total: number): string {
  if (processed <= 0 || total <= 0) {
    return "--:--";
  }

  const elapsedMs = Date.now() - startTime;
  const averageMsPerItem = elapsedMs / processed;
  const remainingItems = total - processed;
  const etaMs = remainingItems * averageMsPerItem;
  return formatDuration(etaMs);
}

function printUsage(): void {
  console.error(
    "Usage: node dist/find-jpg-copy-commands.js [--source SOURCE_DIR] [--target TARGET_DIR] [--output OUTPUT_SH] [--use-exif-dirs] [--alt-exif-dir ALT_DIR]",
  );
}

function parseArgs(argv: string[]): {
  sourceDirs: string[];
  targetDir: string;
  outputScriptPath?: string;
  useExifDirs: boolean;
  altExifDir?: string;
} {
  const positional: string[] = [];
  const sourceDirs: string[] = [];
  let targetDir = DEFAULT_TARGET_DIR;
  let useExifDirs = false;
  let altExifDir: string | undefined;
  let outputScriptPath: string | undefined;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    switch (arg) {
      case "--source":
      case "-s": {
        const value = argv[index + 1];
        if (value) {
          sourceDirs.push(value);
        }
        index += 1;
        break;
      }
      case "--target":
      case "-t": {
        const value = argv[index + 1];
        if (value) {
          targetDir = value;
        }
        index += 1;
        break;
      }
      case "--output":
      case "-o":
        outputScriptPath = argv[index + 1];
        index += 1;
        break;
      case "--use-exif-dirs":
      case "--exif-dirs":
        useExifDirs = true;
        break;
      case "--alt-exif-dir":
        altExifDir = argv[index + 1];
        index += 1;
        break;
      case "--help":
      case "-h":
        printUsage();
        process.exit(0);
        break;
      default:
        positional.push(arg);
        break;
    }
  }

  if (positional.length > 0) {
    sourceDirs.push(positional[0]);
  }

  if (positional.length > 1) {
    targetDir = positional[1];
  }

  if (positional.length > 2) {
    sourceDirs.push(...positional.slice(2));
  }

  const finalSourceDirs = sourceDirs.length > 0 ? sourceDirs : [DEFAULT_SOURCE_DIR];

  return {
    sourceDirs: finalSourceDirs,
    targetDir,
    outputScriptPath,
    useExifDirs: useExifDirs || altExifDir !== undefined,
    altExifDir,
  };
}

function parseExifDateString(value: string): Date | null {
  const match = value.match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);

  if (match) {
    const [, year, month, day, hour, minute, second] = match;
    const date = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    );

    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function getExifDate(filePath: string): Promise<Date | null> {
  try {
    const metadata = await exifr.parse(filePath);
    const value = metadata?.[36867] ?? metadata?.[36868] ?? metadata?.[306] ?? metadata?.DateTimeOriginal ?? metadata?.CreateDate ?? metadata?.ModifyDate;

    if (!value) {
      return null;
    }

    if (typeof value === "string") {
      return parseExifDateString(value);
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  } catch {
    return null;
  }
}

function formatExifDate(date: Date): string {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatExifMonth(date: Date): string {
  return String(date.getMonth() + 1).padStart(2, "0");
}

function findSourceRootForFile(sourceDirs: string[], sourceFile: string): string {
  const absoluteFile = path.resolve(sourceFile);

  for (const sourceDir of sourceDirs) {
    const absoluteRoot = path.resolve(sourceDir);
    const relative = path.relative(absoluteRoot, absoluteFile);

    if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
      return sourceDir;
    }
  }

  return sourceDirs[0] ?? "";
}

async function resolveDestinationDirectory(
  sourceDirs: string[],
  sourceFile: string,
  targetDir: string,
  useExifDirs: boolean,
  altExifDir?: string,
): Promise<string> {
  const sourceDir = findSourceRootForFile(sourceDirs, sourceFile);

  if (!useExifDirs) {
    const relativePath = path.relative(sourceDir, sourceFile);
    return path.join(targetDir, path.dirname(relativePath));
  }

  const exifDate = await getExifDate(sourceFile);

  if (!exifDate) {
    if (altExifDir) {
      return altExifDir;
    }

    const relativePath = path.relative(sourceDir, sourceFile);
    return path.join(targetDir, path.dirname(relativePath));
  }

  return path.join(
    targetDir,
    String(exifDate.getFullYear()),
    formatExifMonth(exifDate),
    formatExifDate(exifDate),
  );
}

async function resolveUniqueTargetPath(
  sourceDigest: string,
  sourceFile: string,
  sourceDirs: string[],
  targetDir: string,
  useExifDirs: boolean,
  altExifDir: string | undefined,
  targetHashes: Map<string, string[]>,
): Promise<string> {
  const destinationDir = await resolveDestinationDirectory(sourceDirs, sourceFile, targetDir, useExifDirs, altExifDir);
  const ext = path.extname(sourceFile);
  const baseName = path.basename(sourceFile, ext);
  const existingTargets = targetHashes.get(sourceDigest) ?? [];

  let candidate = path.join(destinationDir, `${baseName}${ext}`);
  let suffix = 1;

  while (fs.existsSync(candidate) || existingTargets.some((targetPath) => path.resolve(targetPath) === path.resolve(candidate))) {
    candidate = path.join(destinationDir, `${baseName}_${suffix}${ext}`);
    suffix += 1;
  }

  return candidate;
}

function writeShellScript(outputPath: string, commands: string[]): void {
  const header = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    "# Generated by find-jpg-copy-commands.ts",
    "# This script does not execute automatically unless you run it manually.",
    "",
    ...commands,
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${header}\n`, "utf8");
  fs.chmodSync(outputPath, 0o755);
}

async function main(): Promise<void> {
  const { sourceDirs, targetDir, outputScriptPath, useExifDirs, altExifDir } = parseArgs(process.argv.slice(2));

  const missingSources = sourceDirs.filter((sourceDir) => !fs.existsSync(sourceDir));

  if (missingSources.length > 0) {
    console.error(`Source folder(s) do not exist: ${missingSources.join(", ")}`);
    printUsage();
    process.exit(1);
  }

  const sourceStartedAt = Date.now();
  process.stderr.write(`Scanning source: ${sourceDirs.join(", ")}\n`);
  const sourceHashes = await collectJpgHashesFromRoots(sourceDirs, (processed, total, filePath) => {
    const elapsed = formatDuration(Date.now() - sourceStartedAt);
    const eta = formatEta(sourceStartedAt, processed, total);
    process.stderr.write(
      `\rSource: ${renderProgressBar(processed, total)} | ${processed}/${total} files | elapsed ${elapsed} | ETA ${eta} | ${path.basename(filePath)}`,
    );
  });
  process.stderr.write("\nSource scan complete.\n");

  const targetStartedAt = Date.now();
  process.stderr.write(`Scanning target: ${targetDir}\n`);
  const targetHashes = await collectJpgHashes(targetDir, (processed, total, filePath) => {
    const elapsed = formatDuration(Date.now() - targetStartedAt);
    const eta = formatEta(targetStartedAt, processed, total);
    process.stderr.write(
      `\rTarget: ${renderProgressBar(processed, total)} | ${processed}/${total} files | elapsed ${elapsed} | ETA ${eta} | ${path.basename(filePath)}`,
    );
  });
  process.stderr.write("\nTarget scan complete.\n");

  const sourceFileCount = Array.from(sourceHashes.values()).reduce((count, files) => count + files.length, 0);
  const targetFileCount = Array.from(targetHashes.values()).reduce((count, files) => count + files.length, 0);
  const targetDigests = new Set(targetHashes.keys());
  const alreadyPresent = new Set<string>();
  const copyCommands: string[] = [];

  for (const [digest, sourceFiles] of sourceHashes) {
    if (targetDigests.has(digest)) {
      alreadyPresent.add(digest);
      continue;
    }

    const sourceFile = sourceFiles[0];
    const destinationPath = await resolveUniqueTargetPath(digest, sourceFile, sourceDirs, targetDir, useExifDirs, altExifDir, targetHashes);
    const destinationDir = path.dirname(destinationPath);

    copyCommands.push(
      `mkdir -p ${shellQuote(destinationDir)} && cp -v ${shellQuote(sourceFile)} ${shellQuote(destinationPath)}`,
    );
  }

  const alreadyPresentCount = alreadyPresent.size;
  const missingCount = copyCommands.length;
  const identicalCount = alreadyPresentCount;

  if (copyCommands.length === 0) {
    const message = "No missing JPG files found. Every JPG in the source already exists in the target by SHA-256.";

    if (outputScriptPath) {
      writeShellScript(outputScriptPath, ["#!/usr/bin/env bash", "echo \"No missing JPG files found.\"", "exit 0"]);
      console.log(`No missing JPG files found. Created empty shell script at ${outputScriptPath}`);
      console.log(`# Scanned in source: ${sourceFileCount} JPG file(s)`);
      console.log(`# Scanned in target: ${targetFileCount} JPG file(s)`);
      console.log(`# Identical: ${identicalCount} file(s)`);
      console.log(`# Missing: ${missingCount} file(s)`);
      return;
    }

    console.log(message);
    console.log(`# Scanned in source: ${sourceFileCount} JPG file(s)`);
    console.log(`# Scanned in target: ${targetFileCount} JPG file(s)`);
    console.log(`# Identical: ${identicalCount} file(s)`);
    console.log(`# Missing: ${missingCount} file(s)`);
    return;
  }

  if (outputScriptPath) {
    writeShellScript(outputScriptPath, copyCommands);
    console.log(`# Shell script written to ${outputScriptPath}`);
    console.log(`# Scanned in source: ${sourceFileCount} JPG file(s)`);
    console.log(`# Scanned in target: ${targetFileCount} JPG file(s)`);
    console.log(`# Identical: ${identicalCount} file(s)`);
    console.log(`# Missing: ${missingCount} file(s)`);
    console.log(`# The script has not been executed.`);
    return;
  }

  console.log(`# Copy commands generated from ${sourceDirs.join(", ")} to ${targetDir}`);
  console.log(`# Scanned in source: ${sourceFileCount} JPG file(s)`);
  console.log(`# Scanned in target: ${targetFileCount} JPG file(s)`);
  console.log(`# Identical: ${identicalCount} file(s)`);
  console.log(`# Missing: ${missingCount} file(s)`);
  console.log(`# The command list is intentionally not executed.`);
  console.log(copyCommands.join("\n"));
}

main().catch((error: unknown) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
