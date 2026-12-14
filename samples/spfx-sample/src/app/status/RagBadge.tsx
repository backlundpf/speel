import * as React from "react";
// Speel gap "Icon": the adapter has no icon primitive; Fluent's icon font in both skins.
import { FontIcon } from "@fluentui/react";
import { isRag, type Rag } from "../../entities/statusValues";

const ICON: Record<Rag, string> = {
  Green: "Completed",
  Yellow: "Warning",
  Red: "ErrorBadge",
};

/** A reported RAG as an icon and a word — Green in the success token, Red in danger — so
 *  colour is never the only signal. `suffix` follows it ("Yellow · Nov"). No RAG reads "—". */
export const RagBadge: React.FC<{ rag: string | null; suffix?: string }> = ({
  rag,
  suffix,
}) =>
  isRag(rag) ? (
    <span className="pt-rag" data-rag={rag}>
      <FontIcon iconName={ICON[rag]} className="pt-rag-icon" aria-hidden />
      <span>{suffix ? `${rag} · ${suffix}` : rag}</span>
    </span>
  ) : (
    <span className="pt-rag" data-rag="none">
      —
    </span>
  );
