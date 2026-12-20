import type { StepFieldDefinition } from "../types";
import { browserAutomationStepFields } from "./fields/browserAutomationFields";
import { browserInteractionStepFields } from "./fields/browserInteractionFields";
import { controlFlowStepFields } from "./fields/controlFlowFields";
import { dataStepFields } from "./fields/dataFields";
import { fileStepFields } from "./fields/fileFields";
import { integrationStepFields } from "./fields/integrationFields";
import { pathStepFields } from "./fields/pathFields";

export const STEP_FIELD_DEFINITIONS: Record<string, StepFieldDefinition[]> = {
  ...browserInteractionStepFields,
  ...browserAutomationStepFields,
  ...controlFlowStepFields,
  ...integrationStepFields,
  ...fileStepFields,
  ...pathStepFields,
  ...dataStepFields,
};
