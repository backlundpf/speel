import * as React from "react";
// Speel gap "Icon": the adapter has no icon primitive; Fluent's icon font in both skins.
import { FontIcon } from "@fluentui/react";
import type { Rating, RiskBand } from "./rating";

const ICON: Record<RiskBand, string> = {
  High: "ErrorBadge",
  Medium: "Warning",
  Low: "Info",
};

/** A risk's rating band as an icon and a word — High in the danger token — so colour is
 *  never the only signal. No rating (a level missing) reads "—". */
export const RatingBadge: React.FC<{ rating: Rating | null }> = ({ rating }) =>
  rating ? (
    <span className="pt-rating" data-band={rating.band}>
      <FontIcon
        iconName={ICON[rating.band]}
        className="pt-rating-icon"
        aria-hidden
      />
      <span>{rating.band}</span>
    </span>
  ) : (
    <span className="pt-rating" data-band="none">
      —
    </span>
  );
