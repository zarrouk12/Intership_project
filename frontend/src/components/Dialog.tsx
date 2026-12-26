/**
 * Boîte de dialogue modale.
 *
 * L'élément `dialog` natif garde le focus à l'intérieur, ferme avec Échap et rend le
 * focus au bouton d'origine : rien de cela n'est à réécrire.
 */
import { useId, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

import { IconClose } from "./Icons";

export function Dialog({
  title,
  onClose,
  children,
  footer,
  placement = "center",
  wide = false,
  dirty = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Peut recevoir la fermeture gardée, pour un bouton « Annuler ». */
  footer?: ReactNode | ((close: () => void) => ReactNode);
  placement?: "center" | "right" | "left";
  wide?: boolean;
  /** Une saisie est en cours : fermer demande confirmation. */
  dirty?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function close() {
    if (!dirty || window.confirm("Fermer sans enregistrer vos modifications ?")) onClose();
  }

  return (
    <dialog
      ref={ref}
      className={`dialog dialog-${placement}${wide ? " dialog-wide" : ""}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onMouseDown={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div className="dialog-panel">
        <header className="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" onClick={close} aria-label="Fermer">
            <IconClose />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-foot">{typeof footer === "function" ? footer(close) : footer}</footer>}
      </div>
    </dialog>
  );
}
