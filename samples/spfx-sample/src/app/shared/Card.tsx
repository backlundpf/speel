import * as React from "react";

let nextId = 0;

/** A titled surface: `--card`, a 1px border, radius 4, padding 16, no shadow. A landmark
 *  named by its own heading. */
export const Card: React.FC<{
  title: string;
  /** Beside the title, at the end — a link or a quiet button. */
  actions?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}> = ({ title, actions, className, children }) => {
  const [id] = React.useState(() => `pt-card-${++nextId}`);
  return (
    <section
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
    </section>
  );
};
