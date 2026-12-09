import type { SpeelUIAdapter } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";
import { shadcnAdapter } from "@/components/speel/adapter";
// The speel-shadcn skin's stylesheet. Every rule in it is scoped under `.speel-shadcn`, so
// loading it on the Fluent path changes nothing there. The source is the Tailwind input
// src/styles/speel-shadcn.css; `npm run tailwind:build` compiles it into lib/, which is what
// webpack bundles and what this path resolves to.
import "../styles/speel-shadcn.css";

export type Skin = "fluent" | "shadcn";

/** The skins speel renders in. shadcn's scoped Tailwind CSS needs its `.speel-shadcn` root;
 *  Fluent renders against the theme SharePoint already injects. */
export const SKINS: Record<
  Skin,
  { label: string; adapter: SpeelUIAdapter; className?: string }
> = {
  fluent: { label: "Fluent UI v8", adapter: fluentV8Adapter },
  shadcn: {
    label: "shadcn/ui",
    adapter: shadcnAdapter,
    className: "speel-shadcn",
  },
};

export const isSkin = (s: string | null | undefined): s is Skin =>
  s === "fluent" || s === "shadcn";
