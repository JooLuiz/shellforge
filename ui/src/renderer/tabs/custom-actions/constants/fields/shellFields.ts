import { getDefaultShell } from "../../../../../shared/platform";
import type { ActionStep } from "../../../../../shared/types";
import { getRendererPlatform, isWindowsRenderer } from "../../../../hooks/appPlatform";
import type { StepFieldDefinition } from "../../types";

// Mirrors commands/action-runner/handlers/shellInvocation.js (default shell, shellArgs and -c).
export const shellStepFields: StepFieldDefinition[] = [
  {
    key: "command",
    label: "Command",
    type: "string",
    supportsInterpolation: true,
    hint: "Shell command to run",
    example: "git status",
    visibleWhen: (step: ActionStep) => step.commands === undefined,
  },
  {
    key: "commands",
    label: "Commands",
    type: "stringArray",
    supportsInterpolation: true,
    hint: "List of shell commands run in sequence",
    example: "git fetch",
    visibleWhen: (step: ActionStep) => step.commands !== undefined,
  },
  {
    // Plain input (no supportsInterpolation): only that input shows the placeholder.
    key: "shell",
    label: "Shell",
    type: "string",
    removeWhenEmpty: true,
    hint: "Program that runs the command; empty = platform default",
    example: "/bin/zsh",
    // A getter, so the platform is read when the field renders.
    get placeholder(): string {
      return getDefaultShell(getRendererPlatform());
    },
  },
  {
    key: "shellArgs",
    label: "Shell args",
    type: "stringArray",
    hint: "Extra arguments passed to the shell binary (PowerShell flags; other shells get them before -c)",
    example: "-ExecutionPolicy Bypass",
  },
  {
    key: "cwd",
    label: "Working directory",
    type: "string",
    supportsInterpolation: true,
    hint: "Directory from which the command is run",
    example: "C:\\my-project",
  },
  {
    key: "env",
    label: "Environment variables",
    type: "object",
    hint: "Environment variables for this command — supports interpolation; masking of {{env.*}} values follows the action's env-masking setting",
    example: "JIRA_TOKEN: {{env.JIRA_TOKEN}}",
  },
  {
    key: "forwardEnvToWsl",
    label: "Forward env to WSL",
    type: "boolean",
    hint: "Also forward the env keys above to WSL commands (adds them to WSLENV); requires Environment variables",
    // WSLENV only matters on Windows; a saved value is kept because hidden fields are not removed.
    visibleWhen: () => isWindowsRenderer(),
  },
  {
    key: "storeAs",
    label: "Store as",
    type: "string",
    hint: "Variable name to store the result — shape: { stdout, stderr, exitCode }, plus parsed when an output format is set",
    example: "shellResult",
  },
  {
    key: "outputFormat",
    label: "Output format",
    type: "select",
    options: ["json", "lines", "text"],
    emptyOptionLabel: "(none)",
    hint: "Parse stdout into the stored result's parsed field — json value, list of non-empty lines, or raw text",
    example: "json → {{context.shellResult.parsed}}",
  },
  {
    key: "secret",
    label: "Mask stored value",
    type: "boolean",
    hint: "Hide this command's stdout in later logs",
  },
  {
    key: "liveOutput",
    label: "Live output",
    type: "boolean",
    hint: "Print each output line while the command runs (shown even without -v); not with Mask stored value",
  },
  {
    key: "timeout",
    label: "Timeout (ms)",
    type: "number",
    hint: "Max time allowed for the command to finish, in milliseconds",
    example: "30000",
  },
];
