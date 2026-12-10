import * as React from "react";
import * as ReactDOM from "react-dom";

/** Renders its children into the print window's root. */
export const PrintWindow: React.FC<{
  target: HTMLElement;
  children: React.ReactNode;
}> = ({ target, children }) => ReactDOM.createPortal(children, target);

/** The window's own bar: print it, and which month this is. Hidden on paper. */
export const PrintToolbar: React.FC<{ month: string; state: string }> = ({
  month,
  state,
}) => (
  <div className="rp-toolbar" role="toolbar" aria-label="Print">
    <button
      type="button"
      onClick={(e) => e.currentTarget.ownerDocument.defaultView?.print()}
    >
      Print / Save as PDF
    </button>
    <span>
      {month} · {state}
    </span>
  </div>
);
