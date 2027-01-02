import type { ActionStep } from "../../../../../shared/types";
import type { StepFieldDefinition } from "../../types";
import { isWindowsRenderer } from "../../../../hooks/appPlatform";
import { mayUseWslPath } from "../../utils/wslPathRules";

// Mirrors the "wsl", "wslDistro" and "timeout" options of commands/action-runner/wslStepOptionsValidator.js.
// Windows only: elsewhere the runner ignores them, so the fields are hidden (saved values are kept).
// Run in WSL is always offered; the distro and timeout show once the step uses WSL (or they are set).
// `visibleWhen` limits all of them (apiRequest shows them with its save fields). `withTimeout` is
// false where the step already has its own "timeout" field (apiRequest).
export function wslFields(
  { visibleWhen, withTimeout = true }: { visibleWhen?: (step: ActionStep) => boolean; withTimeout?: boolean } = {},
): StepFieldDefinition[] {
  const isAllowed = (step: ActionStep) => isWindowsRenderer() && (visibleWhen ? visibleWhen(step) : true);
  const showsWslDetails = (step: ActionStep) => isAllowed(step) && mayUseWslPath(step);

  const fields: StepFieldDefinition[] = [
    {
      key: "wsl",
      label: "Run in WSL",
      type: "boolean",
      hint: "Treat /... paths as WSL paths (e.g. /home/me/projects) and run the step inside WSL. Off: /x is C:\\x, as on Windows. \\\\wsl.localhost\\<distro>\\... paths always run in WSL",
      visibleWhen: isAllowed,
    },
    {
      key: "wslDistro",
      label: "WSL distro",
      type: "string",
      supportsInterpolation: true,
      removeWhenEmpty: true,
      hint: "The distro to run in; empty = your default distro. Setting it also turns on Run in WSL. A \\\\wsl.localhost\\<distro>\\ path already names its distro",
      example: "Ubuntu",
      visibleWhen: showsWslDetails,
    },
  ];

  if (withTimeout) {
    fields.push({
      key: "timeout",
      label: "Timeout (ms)",
      type: "number",
      hint: "WSL paths only: stop the step (and retry, if set) when WSL takes longer than this, e.g. when wsl.exe is stuck starting",
      example: "60000",
      visibleWhen: (step: ActionStep) =>
        isWindowsRenderer() && (showsWslDetails(step) || step.timeout !== undefined),
    });
  }
  return fields;
}
