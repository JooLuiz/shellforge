import fs from "node:fs";
import path from "node:path";

const TEMP_FILE_SUFFIX = ".shellforge-tmp";

async function resolveWriteTarget(targetPath: string): Promise<string> {
  try {
    // Follow a symlinked profile (e.g. into a dotfiles repo) so the link itself is kept.
    return await fs.promises.realpath(targetPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return targetPath;
    }
    throw error;
  }
}

/**
 * Writes the whole content to a temp file next to the target, then renames it into place.
 * If the process dies mid-write, the original file is left untouched. The temp name is
 * fixed, so a leftover from a killed process is overwritten on the next write.
 */
export async function writeFileAtomically(targetPath: string, content: string): Promise<void> {
  const realTargetPath = await resolveWriteTarget(targetPath);
  const tempPath = path.join(
    path.dirname(realTargetPath),
    `${path.basename(realTargetPath)}${TEMP_FILE_SUFFIX}`,
  );

  try {
    await fs.promises.writeFile(tempPath, content, "utf8");
    await fs.promises.rename(tempPath, realTargetPath);
  } catch (error) {
    await fs.promises.rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
}
