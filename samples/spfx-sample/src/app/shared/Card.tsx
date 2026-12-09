import * as React from "react";

let nextId = 0;

/** A titled surface: `--card`, a 1px border, radius 4, padding 16, no shadow. A group named
 *  by its own heading — not a region: a page of cards would otherwise be a page of landmarks. */
export const Card: React.FC<{
  title: string;
  /** Beside the title, at the end — a link or a quiet button. */
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}> = ({ title, actions, className, children }) => {
  const [id] = React.useState(() => `pt-card-${++nextId}`);
  return (
    <div
      role="group"
      className={className ? `pt-card ${className}` : "pt-card"}
      aria-labelledby={id}
    >
      <div className="pt-card-head">
        <h3 id={id} className="pt-card-title">
          {title}
        </h3>
        {actions}
      </div>
      {children}
    </div>
  );
};
