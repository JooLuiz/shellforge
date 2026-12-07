import ReactFlow, {
  Background,
  Controls,
} from "reactflow";
import { useRef } from "react";
import { ModalCloseButton } from "../../../components/ModalCloseButton";
import { useModalDismiss } from "../../../hooks/useModalDismiss";
import { useActionEditorContext } from "../context/ActionEditorContext";
import { useActionSettingsView } from "../hooks/useActionSettingsView";
import { useFlowEditorViewport } from "../hooks/useFlowEditorViewport";
import { getActionSettingsState, readBrowserProfileValue } from "../utils/actionSettingsUtils";
import { readSecretEnv } from "../utils/secretEnvUtils";
import { getActionSteps } from "../utils/stepUtils";
import { customActionFlowNodeTypes } from "./flow/CustomActionFlowNodes";
import { FlowScopeBreadcrumb } from "./flow/FlowScopeBreadcrumb";
import { FlowValidationBanner } from "./flow/FlowValidationBanner";
import { ActionEditorToolbar } from "./editor/ActionEditorToolbar";
import { ActionSettingsView } from "./editor/ActionSettingsView";
import { StepDetailsPanel } from "./editor/StepDetailsPanel";

const FLOW_MIN_ZOOM = 0.2;
const FLOW_MAX_ZOOM = 2;

export function ActionEditorModal(): JSX.Element {
  const { editor } = useActionEditorContext();
  const {
    addStepAtInsertionPoint,
    closeEditorModal,
    draftFieldValidationState,
    editorDraft,
    editorMode,
    editorSaveButtonLabel,
    editorSaveStatus,
    edges,
    enterBlockScope,
    flowBreadcrumbSegments,
    flowContainerPath,
    flowValidationBannerItems,
    hasBrowserSteps,
    isSavingEditor,
    nodes,
    persistEditorDraft,
    selectedStepPath,
    setFlowContainerPath,
    setSelectedStepPath,
    updateActionName,
    usedEnvNames,
  } = editor;

  if (!editorDraft || !editorMode) {
    throw new Error("ActionEditorModal requires an active editor draft and mode");
  }

  const flowCanvasRef = useRef<HTMLDivElement>(null);
  const rootSteps = getActionSteps(editorDraft.actionConfig);

  const { backdropProps, panelProps } = useModalDismiss(closeEditorModal);

  const { isSettingsOpen, toggleSettings } = useActionSettingsView({
    selectedStepPath,
    setSelectedStepPath,
  });
  const settingsState = getActionSettingsState({
    browserProfile: readBrowserProfileValue(editorDraft),
    draftFieldValidationState,
    hasBrowserSteps,
    secretEnv: readSecretEnv(editorDraft.actionConfig),
    usedEnvNames,
  });

  const {
    defaultViewport,
    handleNodeClick,
    handleNodeDoubleClick,
    handleReactFlowInit,
  } = useFlowEditorViewport({
    addStepAtInsertionPoint,
    enterBlockScope,
    flowCanvasRef,
    flowContainerPath,
    nodes,
    rootSteps,
    setSelectedStepPath,
  });

  return (
    <div className="modal-backdrop" {...backdropProps}>
      <div className="modal" {...panelProps}>
        <header className="modal-header">
          <h3>{editorMode === "edit" ? "Edit Custom Action" : "New Custom Action"}</h3>
          <ModalCloseButton onClick={closeEditorModal} />
        </header>
        <div className="modal-body">
          <ActionEditorToolbar
            actionName={editorDraft.actionName}
            draftFieldValidationState={draftFieldValidationState}
            editorMode={editorMode}
            isSettingsOpen={isSettingsOpen}
            settingsHasError={settingsState.hasError}
            settingsSummary={settingsState.summary}
            onToggleSettings={toggleSettings}
            updateActionName={updateActionName}
          />

          <div className="canvas-and-details">
            <div className="flow-canvas" ref={flowCanvasRef}>
              <FlowScopeBreadcrumb
                segments={flowBreadcrumbSegments}
                onNavigate={setFlowContainerPath}
              />
              <FlowValidationBanner items={flowValidationBannerItems} />
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={customActionFlowNodeTypes}
                defaultViewport={defaultViewport}
                minZoom={FLOW_MIN_ZOOM}
                maxZoom={FLOW_MAX_ZOOM}
                zoomOnDoubleClick={false}
                selectionKeyCode="Control"
                onInit={handleReactFlowInit}
                onNodeClick={handleNodeClick}
                onNodeDoubleClick={handleNodeDoubleClick}
                onPaneClick={() => setSelectedStepPath(null)}
              >
                <Background />
                <Controls />
              </ReactFlow>
              <p className="flow-canvas-hint">Shift + scroll to pan vertically.</p>
            </div>

            {isSettingsOpen ? (
              <ActionSettingsView settingsState={settingsState} onClose={toggleSettings} />
            ) : (
              <StepDetailsPanel />
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="button button-red" onClick={closeEditorModal}>
              Cancel
            </button>
            <button
              type="button"
              className="button button-teal"
              onClick={() => void persistEditorDraft()}
              disabled={isSavingEditor || (editorMode === "edit" && editorSaveStatus === "saved")}
            >
              {editorSaveButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
