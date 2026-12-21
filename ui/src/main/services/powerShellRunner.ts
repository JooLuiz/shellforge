import { execFile } from "node:child_process";

export interface PowerShellRunOptions {
  /** Extra environment variables (merged over process.env). Use them to pass values without quoting. */
  env?: Record<string, string>;
  timeoutMs?: number;
  maxBuffer?: number;
}

export interface PowerShellRunResult {
  stdout: string;
  stderr: string;
}

export class PowerShellRunError extends Error {
  readonly stdout: string;
  readonly stderr: string;

  constructor(message: string, stdout: string, stderr: string) {
    super(message);
    this.name = "PowerShellRunError";
    this.stdout = stdout;
    this.stderr = stderr;
  }
}

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_BUFFER = 1024 * 1024;

/** Runs `powershell` with the given arguments; rejects with PowerShellRunError (stdout/stderr kept). */
export function runPowerShellCommandAsync(
  commandArgs: string[],
  options: PowerShellRunOptions = {},
): Promise<PowerShellRunResult> {
  return new Promise((resolve, reject) => {
    execFile(
      "powershell",
      commandArgs,
      {
        encoding: "utf8",
        windowsHide: true,
        timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        maxBuffer: options.maxBuffer ?? DEFAULT_MAX_BUFFER,
        ...(options.env ? { env: { ...process.env, ...options.env } } : {}),
      },
      (error, stdout, stderr) => {
        const output = { stdout: String(stdout ?? ""), stderr: String(stderr ?? "") };
        if (error) {
          reject(new PowerShellRunError(error.message, output.stdout, output.stderr));
          return;
        }
        resolve(output);
      },
    );
  });
}

/** Runs an inline script with UTF-8 output, so non-ASCII task names come back intact. */
export function runPowerShellScriptAsync(
  scriptLines: string[],
  options: PowerShellRunOptions = {},
): Promise<PowerShellRunResult> {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false",
    ...scriptLines,
  ].join("\n");
  return runPowerShellCommandAsync(["-NoProfile", "-NonInteractive", "-Command", script], options);
}

export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return "Unknown command execution error";
}

export function extractExecOutput(error: unknown): { stdout: string; stderr: string } {
  if (error && typeof error === "object") {
    const execError = error as { stdout?: string | Buffer; stderr?: string | Buffer };
    return {
      stdout: String(execError.stdout ?? ""),
      stderr: String(execError.stderr ?? ""),
    };
  }

  return { stdout: "", stderr: "" };
}

/** True when PowerShell output reports an access-denied error (e.g. not running as administrator). */
export function outputReportsAccessDenied(stdout: string, stderr: string): boolean {
  const combinedOutput = `${stdout}\n${stderr}`;
  return /access is denied|acesso negado|0x80070005|E_ACCESSDENIED/i.test(combinedOutput);
}

const CLIXML_HEADER = "#< CLIXML";
const CLIXML_ERROR_PATTERN = /<S S="Error">([\s\S]*?)<\/S>/g;
const XML_ENTITIES: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&apos;": "'",
};

function decodeClixmlText(text: string): string {
  return text
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_match, code: string) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&(lt|gt|amp|quot|apos);/g, (entity) => XML_ENTITIES[entity]);
}

/**
 * Windows PowerShell can write errors and progress to a redirected stderr as CLIXML.
 * Keeps only the error text from such output; other output is returned as it is (trimmed).
 */
export function cleanPowerShellErrorOutput(stderr: string): string {
  const trimmed = stderr.trim();
  if (!trimmed.startsWith(CLIXML_HEADER)) {
    return trimmed;
  }

  const errorLines = Array.from(trimmed.matchAll(CLIXML_ERROR_PATTERN), (match) =>
    decodeClixmlText(match[1]),
  );
  return errorLines.join("").trim();
}

/** Short failure text: PowerShell's own error output when there is any, otherwise the error message. */
export function describePowerShellFailure(error: unknown): string {
  const { stderr } = extractExecOutput(error);
  const errorText = cleanPowerShellErrorOutput(stderr);
  return errorText.length > 0 ? errorText : toErrorMessage(error);
}
