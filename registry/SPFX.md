# The speel-shadcn skin in SPFx

How to run the speel-shadcn skin in a SharePoint Framework web part. The recipe is proven on
SPFx 1.22.2 (React 17.0.1); `packages/speel-react/docs/skins.md` covers the skin itself, and
why an SPFx host can use it at all (the Fabric singleton forbids a second Fluent runtime, not
a non-Fluent skin).

## 1. Install runtime deps

```bash
npm install radix-ui react-day-picker lucide-react clsx tailwind-merge class-variance-authority tw-animate-css
npm install -D tailwindcss @tailwindcss/cli
```

No Fluent packages are required — the shadcn skin does not use Fluent primitives.

## 2. Install the skin via `shadcn add`

An SPFx project consumes the skin the way any shadcn project does — `shadcn add` from the
speel-shadcn registry, no hand-copying. Add a `components.json` (standard layout: skin
and stock ui land under `src/components/`, `cn` under `src/lib/`):

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/styles/speel-shadcn.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components",
    "utils": "@/lib/utils",
    "ui": "@/components/ui",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

Then install (public URL, or the local artifact of a speel checkout — which avoids needing a
registry change pushed first):

```bash
npx shadcn@latest add https://raw.githubusercontent.com/backlundpf/speel/main/registry/public/r/speel-shadcn.json --overwrite
# local: npx shadcn@latest add <speel checkout>/registry/public/r/speel-shadcn.json --overwrite
```

This writes the 9 adapter files to `src/components/speel/` (incl. `compat.ts`), 16 stock
shadcn components to `src/components/ui/`, `cn` to `src/lib/utils.ts`, and injects the
speel theme tokens into `src/styles/speel-shadcn.css`. (`command` is excluded — cmdk needs
React 18; the multiselect uses a radix Popover + listbox instead.)

**React 17 patch-after-add.** Upstream shadcn ships React 19 components; three need the
React-17 adaptations kept in `registry/src/components/ui/`. Re-copy them after each `add`:

```bash
for f in badge button calendar; do curl -fsSL https://raw.githubusercontent.com/backlundpf/speel/main/registry/src/components/ui/$f.tsx -o src/components/ui/$f.tsx; done
```

`button`/`badge`: shadcn v4's plain-function `Button` can't receive a `ref` from radix
`asChild` triggers on React 17, so popovers/tooltips render unanchored and invisible —
they're wrapped in `forwardRef`. `calendar`: pinned to this react-day-picker's `classNames` API.

**The registry is the only place the skin is authored.** Don't edit a project's copy under
`src/components/speel/`: change `registry/src/speel-shadcn/` in speel, then refresh the copy
with the `shadcn add` above (and the React-17 patches).

## 3. Wire up TypeScript + webpack

```jsonc
// tsconfig.json — react-jsx matches the skin's automatic-runtime source (so shadcn add
// output needs no React-import patch); the react paths pins unify @types/react across the
// @speel/react file: symlink (else cross-package ReactElement types clash on React 17).
"compilerOptions": {
  "jsx": "react-jsx",
  "baseUrl": ".",
  "paths": {
    "@/*": ["src/*"],
    "react": ["node_modules/@types/react/index.d.ts"],
    "react/jsx-runtime": ["node_modules/@types/react/jsx-runtime.d.ts"],
    "react/jsx-dev-runtime": ["node_modules/@types/react/jsx-dev-runtime.d.ts"]
  }
}
```

tsconfig `paths` don't carry through heft's webpack stage, so alias `@` to the compiled
output in `config/spfx-customize-webpack.js`:

```js
config.resolve.alias["@"] = path.resolve(__dirname, "..", "lib");
config.module.rules.push({
  test: /\.mjs$/,
  resolve: { fullySpecified: false },
});
```

(The `.mjs` rule lets radix-ui's ESM import `react/jsx-runtime` without an extension.) If an
unanchored `lib`/`dist` `.gitignore` rule swallows `src/lib`/`src/components`, anchor those
ignores to the project root (`/lib`, `/dist`).

## 4. Tailwind sidecar CSS

The skin requires Tailwind-compiled CSS. SPFx shares a page with SharePoint, so the
sidecar's preflight is isolated behind cascade layers rather than shipped at full strength:

- Source entry: `src/styles/speel-shadcn.css` — declares the layer order
  `@layer preflight, theme, base, components, utilities` and imports
  `tailwindcss/preflight.css` into the lowest `preflight` layer, plus `theme.css`,
  `utilities.css`, and `tw-animate-css`. Because cascade layers always lose to unlayered
  rules and SharePoint's own CSS is unlayered, the global preflight is overridden across
  the SharePoint page — in practice it only takes effect on the skin's own elements. Scope the
  tokens to `.speel-shadcn` rather than `:root`, so they never reach the
  page or a Fluent-skinned web part beside it; the skin's base styling plus component-scoped
  resets live under `.speel-shadcn` in `@layer base` too. Without the resets shadcn borders disappear and the box
  model inflates.
- Compile to `lib/styles/speel-shadcn.css` — a **build artifact** under the gitignored
  `lib/`, not a committed source file:

```bash
npm run tailwind:build   # calls: tailwindcss -i src/styles/speel-shadcn.css -o lib/styles/speel-shadcn.css --minify
```

Whatever module sets up the skin imports the **source** path (`../styles/speel-shadcn.css` from a
file under `src/`);
since webpack bundles from `lib/`, that resolves to the compiled `lib/styles/speel-shadcn.css`:

```tsx
import "../styles/speel-shadcn.css";
```

Make `npm run build` run `tailwind:build` after `heft clean` and before `heft test`, so the
compiled artifact is present at bundle time. For **development**, run `tailwind:build` once,
then `tailwind:watch` alongside `heft start` (a separate terminal, or one `concurrently`
script), and start heft **without** `--clean`: a clean while the watcher runs deletes the
`lib/` it is watching, and the watcher crashes with `inotify_add_watch … ENOENT`.

## 5. Wrap the root element

The skin's CSS is scoped to `.speel-shadcn`. Every web part component root must carry
that class so the skin's base-layer rules (fonts, border colours, background) apply, and
so portaled surfaces (dialogs, popovers, sheets) self-tag correctly:

```tsx
<div className="speel-shadcn p-4">
  <SpeelProvider db={ctx} ui={shadcnAdapter}>
    {/* your content */}
  </SpeelProvider>
</div>
```

## 6. React 17 notes

Two changes distinguish the SPFx-safe skin from a plain shadcn setup:

- **`useStableId` shim** — `React.useId` is React 18+. The skin uses a
  `useStableId()` helper (`src/components/speel/compat.ts`) that falls back to a
  per-mount counter id on React 17.
- **No cmdk** — the Command palette component requires React 18 hooks. The multiselect
  Dropdown uses a radix `Popover` + native `listbox`/`option` roles instead. Arrow-key
  roving focus and toggle-by-click are implemented without cmdk.
- **`satisfies`-checked adapter cast** — the adapter object uses a compile-time
  `satisfies SpeelUIAdapter` check rather than an explicit type assertion; drop it if
  targeting strict React 17 typings that reject `satisfies`.
- **`forwardRef` on the stock ui `Button`** — shadcn's v4 `Button` is a plain function
  component (React 19 passes `ref` as a normal prop). On React 17, radix `asChild`
  triggers (`PopoverTrigger`, `TooltipTrigger`) can't pass their anchor ref to it, so
  the multiselect Dropdown, date picker, and tooltips render unanchored and zero-width —
  i.e. invisible. Wrap the vendored `Button` in `React.forwardRef`. Any other stock ui
  component you use as an `asChild` target needs the same.

## 7. Table scrolling in the SharePoint canvas

No action needed — handled in the skin, noted because the cause is non-obvious.
`ShadTable` wraps its table in `grid grid-cols-1` (= `minmax(0, 1fr)`). SharePoint
renders web parts inside a flex/grid section whose default `min-width: auto` would
otherwise let a wide table inflate its own container and defeat the table's
`overflow-x-auto`. The grid boundary caps the width so horizontal scrolling works.
