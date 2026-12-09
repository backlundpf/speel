import * as React from "react";
// Speel gap "Avatar / Persona": the adapter has none; Fluent's Persona in both skins.
import { Persona, PersonaSize } from "@fluentui/react";

export interface PersonLike {
  Title?: string | null;
  Email?: string | null;
}

const SIZES = { 24: PersonaSize.size24, 32: PersonaSize.size32 } as const;

/**
 * A person as a coin and a name. `coinOnly` keeps the name as the coin's accessible name
 * and hover title, so the initials and their colour are never all there is. No person:
 * `empty`, muted (nothing when unset).
 */
export const PersonaName: React.FC<{
  person: PersonLike | null | undefined;
  size?: 24 | 32;
  coinOnly?: boolean;
  /** A second line beside a 32px coin (a role, a timestamp). */
  secondaryText?: string;
  empty?: string;
}> = ({ person, size = 24, coinOnly, secondaryText, empty }) => {
  const name = person?.Title?.trim();
  if (!name) return empty ? <span className="pt-meta">{empty}</span> : null;
  if (coinOnly)
    return (
      <span role="img" aria-label={name} title={name} className="pt-coin">
        <Persona text={name} size={SIZES[size]} hidePersonaDetails />
      </span>
    );
  return (
    <Persona
      text={name}
      size={SIZES[size]}
      {...(secondaryText !== undefined ? { secondaryText } : {})}
      styles={{ root: { height: "auto" } }}
    />
  );
};
