import type { ReactNode } from "react";
import { formatMessage } from "../../shared/i18n";
import type { DeleteConfirmVariant } from "../../shared/i18n/types";
import { useTranslation } from "../i18n";
import { useModalDismiss } from "../hooks/useModalDismiss";
import { ModalCloseButton } from "./ModalCloseButton";

interface DeleteConfirmModalProps {
  /** Extra content shown under the description (e.g. options or details). */
  children?: ReactNode;
  closeDeleteModal: () => void;
  confirmDelete: () => Promise<void>;
  errorMessage?: string | null;
  isDeleting: boolean;
  itemName: string;
  variant: DeleteConfirmVariant;
}

export function DeleteConfirmModal({
  children,
  closeDeleteModal,
  confirmDelete,
  errorMessage,
  isDeleting,
  itemName,
  variant,
}: DeleteConfirmModalProps): JSX.Element {
  const { t } = useTranslation();
  const { backdropProps, panelProps } = useModalDismiss(closeDeleteModal);
  const copy = t.deleteConfirm[variant];
  const confirmLabel = "confirm" in copy ? copy.confirm : t.deleteConfirm.confirm;
  const deletingLabel = "deleting" in copy ? copy.deleting : t.deleteConfirm.deleting;

  return (
    <div className="modal-backdrop" {...backdropProps}>
      <div className="modal" style={{ width: "min(520px, 95vw)" }} {...panelProps}>
        <header className="modal-header">
          <h3>{formatMessage(copy.title, { itemName })}</h3>
          <ModalCloseButton onClick={closeDeleteModal} />
        </header>
        <div className="modal-body">
          <p className="status-text">{copy.description}</p>
          {children}

          {errorMessage ? <div className="error-banner">{errorMessage}</div> : null}

          <div className="modal-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={closeDeleteModal}
              disabled={isDeleting}
            >
              {t.deleteConfirm.cancel}
            </button>
            <button
              type="button"
              className="button button-red"
              onClick={() => void confirmDelete()}
              disabled={isDeleting}
            >
              {isDeleting ? deletingLabel : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
