import fs from "node:fs";
import path from "node:path";
import type { AppConfig, ProfileStatus } from "../../shared/types";
import { writeFileAtomically } from "./atomicFileWrite";
import {
  assertProfileWritableForRegeneration,
  buildProfileHealthStatus,
  getProfileHealthStatus,
  readProfileContent,
} from "./profileHealth";
import {
  buildProfileBlock,
  isManagedBlockInSync,
  mergeManagedBlock,
} from "./profileBlockCore";
import { resolveProfilePath } from "./profilePath";
import { resolvePredefinedCommandExecutablePaths } from "./repoPaths";

let hasBackedUpProfileInSession = false;

function pathExists(targetPath: string): Promise<boolean> {
  return fs.promises.access(targetPath).then(
    () => true,
    () => false,
  );
}

async function backupProfileIfNeeded(profilePath: string): Promise<void> {
  if (hasBackedUpProfileInSession || !(await pathExists(profilePath))) {
    return;
  }

  const directoryName = path.dirname(profilePath);
  const fileName = path.basename(profilePath);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(directoryName, `${fileName}.bak-${timestamp}`);
  await fs.promises.copyFile(profilePath, backupPath);
  hasBackedUpProfileInSession = true;
}

function buildManagedBlockForConfig(config: AppConfig): string {
  return buildProfileBlock(config, resolvePredefinedCommandExecutablePaths());
}

export function getProfileStatus(): Promise<ProfileStatus> {
  return getProfileHealthStatus();
}

/** True when the managed block in $PROFILE matches what this config would generate. */
export async function checkProfileInSync(config: AppConfig): Promise<boolean> {
  const profilePath = await resolveProfilePath();
  const profileContent = await readProfileContent(profilePath);
  return isManagedBlockInSync(profileContent, buildManagedBlockForConfig(config));
}

export async function regenerateProfileManagedBlock(config: AppConfig): Promise<void> {
  const profilePath = await resolveProfilePath();
  const profileDirectory = path.dirname(profilePath);
  const profileContent = await readProfileContent(profilePath);
  // Only path and writability matter here; skipping the execution policy avoids a PowerShell spawn.
  assertProfileWritableForRegeneration(buildProfileHealthStatus(profilePath, profileContent, null));
  const managedBlock = buildManagedBlockForConfig(config);

  await fs.promises.mkdir(profileDirectory, { recursive: true });
  await backupProfileIfNeeded(profilePath);

  try {
    const updatedProfile = mergeManagedBlock(profileContent, managedBlock);
    await writeFileAtomically(profilePath, updatedProfile);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to write PowerShell profile.";
    throw new Error(message);
  }
}
