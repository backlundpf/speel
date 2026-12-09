import * as React from "react";

/** A record's status as a pill: muted fill, a border, 12/600. Text, never colour alone. */
export const StatusPill: React.FC<{ status: string | null | undefined }> = ({
  status,
}) => (status ? <span className="pt-pill">{status}</span> : null);
