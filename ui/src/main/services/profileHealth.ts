import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { ProfileIssue, ProfileStatus } from "../../shared/types";
import { findManagedBlock } from "./profileBlockCore";
import { resolveProfilePath } from "./profilePath";

const execFileAsync = promisify(execFile);

const RESTRICTED_EXECUTION_POLICIES = new Set(["Restricted", "AllSigned"]);

export async function readProfileContent(profilePath: string): Promise<string> {
  try {
    return await fs.promises.readFile(profilePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }
    throw error;
  }
}

async function readCurrentUserExecutionPolicy(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "powershell",
      ["-NoProfile", "-Command", "(Get-ExecutionPolicy -Scope CurrentUser).ToString()"],
      { encoding: "utf8", windowsHide: true },
    );
    const executionPolicy = stdout.trim();

    return executionPolicy.length > 0 ? executionPolicy : null;
  } catch {
    return null;
  }
}

/** The folder itself, or its closest parent that exists (null when none does). */
export function findNearestExistingDirectory(directoryPath: string): string | null {
  let current = path.resolve(directoryPath);
  for (;;) {
    try {
      if (fs.statSync(current).isDirectory()) {
        return current;
      }
    } catch {
      // Missing: try the parent.
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

/**
 * A missing profile folder (e.g. no Documents\WindowsPowerShell yet) is fine: regenerating creates
 * it. What matters is that the closest existing folder can be written.
 */
function canWriteDirectory(directoryPath: string): boolean {
  const existingDirectory = findNearestExistingDirectory(directoryPath);
  if (!existingDirectory) {
    return false;
  }
  try {
    fs.accessSync(existingDirectory, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function canWriteProfileFile(profilePath: string, profileDirectoryPath: string): boolean {
  if (!fs.existsSync(profileDirectoryPath)) {
    // Created together with its folder; the folder check above covers it.
    return true;
  }

  if (fs.existsSync(profilePath)) {
    try {
      fs.accessSync(profilePath, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  const probeFilePath = path.join(profileDirectoryPath, ".shellforge-profile-write-probe");
  try {
    fs.writeFileSync(probeFilePath, "", "utf8");
    fs.rmSync(probeFilePath, { force: true });
    return true;
  } catch {
    return false;
  }
}

function isExecutionPolicyRestricted(executionPolicy: string | null): boolean {
  if (!executionPolicy) {
    return false;
  }

  return RESTRICTED_EXECUTION_POLICIES.has(executionPolicy);
}

export function buildProfileHealthStatus(
  profilePath: string,
  profileContent: string,
  currentUserExecutionPolicy: string | null,
): ProfileStatus {
  const issues: ProfileIssue[] = [];
  const profileDirectoryPath = path.dirname(profilePath);
  const blockPresent = Boolean(findManagedBlock(profileContent));

  if (!canWriteDirectory(profileDirectoryPath)) {
    issues.push({
      code: "profileDirectoryNotWritable",
      message: `ShellForge cannot write to the profile folder: ${profileDirectoryPath}`,
      remediation:
        "Fix folder permissions, disable read-only on the folder, or resolve OneDrive/sync restrictions on your Documents folder.",
    });
  }

  if (!canWriteProfileFile(profilePath, profileDirectoryPath)) {
    issues.push({
      code: "profileFileNotWritable",
      message: `ShellForge cannot update your PowerShell profile file: ${profilePath}`,
      remediation:
        "Remove the read-only flag on the profile file or adjust file permissions so your user account can edit it.",
    });
  }

  if (isExecutionPolicyRestricted(currentUserExecutionPolicy)) {
    issues.push({
      code: "executionPolicyRestricted",
      message: `PowerShell execution policy for CurrentUser is "${currentUserExecutionPolicy}", which can block profile scripts.`,
      remediation:
        'Run in PowerShell: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned. This allows local profile scripts (including ShellForge aliases) to load.',
    });
  }

  if (!blockPresent) {
    issues.push({
      code: "managedBlockMissing",
      message: "The ShellForge managed block is missing from your PowerShell profile.",
      remediation:
        "Click Regenerate profile block below to write the ShellForge block to your profile.",
    });
  }

  return {
    profilePath,
    blockPresent,
    currentUserExecutionPolicy,
    issues,
    isHealthy: issues.length === 0,
  };
}

export async function getProfileHealthStatus(): Promise<ProfileStatus> {
  try {
    const [profilePath, currentUserExecutionPolicy] = await Promise.all([
      resolveProfilePath(),
      readCurrentUserExecutionPolicy(),
    ]);
    const profileContent = await readProfileContent(profilePath);

    return buildProfileHealthStatus(profilePath, profileContent, currentUserExecutionPolicy);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to resolve PowerShell profile path.";

    return {
      profilePath: "",
      blockPresent: false,
      currentUserExecutionPolicy: null,
      issues: [
        {
          code: "profilePathUnresolved",
          message,
          remediation:
            "Restart ShellForge. If the issue persists, open PowerShell once manually and confirm that $PROFILE.CurrentUserCurrentHost resolves to a valid path.",
        },
      ],
      isHealthy: false,
    };
  }
}

export function assertProfileWritableForRegeneration(profileStatus: ProfileStatus): void {
  const blockingIssue = profileStatus.issues.find((issue) =>
    issue.code === "profileDirectoryNotWritable" ||
    issue.code === "profileFileNotWritable" ||
    issue.code === "profilePathUnresolved",
  );

  if (blockingIssue) {
    throw new Error(blockingIssue.message);
  }
}
