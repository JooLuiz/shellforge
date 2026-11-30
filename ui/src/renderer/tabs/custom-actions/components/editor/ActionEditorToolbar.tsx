import type { EditorMode } from "../../types";
import type {
  DraftFieldValidationKey,
  FlowValidationSeverity,
} from "../../utils/flowValidationUtils";
import { ActionNameEditor } from "./ActionNameEditor";

interface ActionEditorToolbarProps {
  actionName: string;
  draftFieldValidationState: Partial<Record<DraftFieldValidationKey, FlowValidationSeverity>>;
  editorMode: Exclude<EditorMode, null>;
  updateActionName: (nextActionName: string) => void;
}

export function ActionEditorToolbar({
  actionName,
  draftFieldValidationState,
  editorMode,
  updateActionName,
}: ActionEditorToolbarProps): JSX.Element {
  return (
    <div className="action-editor-toolbar">
      <ActionNameEditor
        editorMode={editorMode}
        validationSeverity={draftFieldValidationState.actionName}
        value={actionName}
        updateActionName={updateActionName}
      />
    </div>
  );
}
