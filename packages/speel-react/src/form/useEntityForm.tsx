import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useForm, useStore, type AnyFormApi } from "@tanstack/react-form";
import type {
  IEntity,
  EntityType,
  EntityCtor,
  FormMode,
  IAddOptions,
  DbContext,
} from "@speel/core";
import { EntityState, SaveAbortedException } from "@speel/core";
import { useSpeelContext } from "../context.js";
import {
  projectEntityToValues,
  applyValuesToEntity,
  consumeFolderValue,
} from "./projection.js";
import { buildFormErrors } from "./validators.js";

/** Every column and navigation value of `entity`, as the form found it. */
function captureValues(
  et: EntityType,
  entity: object,
): Map<string, { present: boolean; value: unknown }> {
  const e = entity as Record<string, unknown>;
  const out = new Map<string, { present: boolean; value: unknown }>();
  const keep = (name: string) => {
    const v = e[name];
    out.set(name, {
      present: name in e,
      value: Array.isArray(v) ? [...(v as unknown[])] : v,
    });
  };
  for (const p of et.properties) keep(p.propertyName);
  for (const n of et.navigations()) keep(n.name);
  return out;
}

/** Puts back what captureValues recorded, removing members that were not there. */
function restoreValues(
  entity: object,
  saved: Map<string, { present: boolean; value: unknown }>,
): void {
  const e = entity as Record<string, unknown>;
  for (const [name, { present, value }] of saved) {
    if (present) e[name] = value;
    else delete e[name];
  }
}

/**
 * Replace bare stubs — untracked targets carrying nothing but an Id — in a
 * navigation value with the tracked row for that id, loading it if needed.
 * Anything else (a tracked row, a target with its own data) is left alone, and
 * a stub whose row cannot be found stays as it is. Answers the same value when
 * nothing changed.
 */
async function hydrateStubs(
  ctx: DbContext,
  ctor: EntityCtor,
  value: unknown,
): Promise<unknown> {
  const one = async (t: unknown): Promise<unknown> => {
    if (t === null || typeof t !== "object") return t;
    const id = (t as { Id?: number }).Id;
    if (id == null || id === 0) return t;
    const bare = Object.entries(t).every(([k, v]) => k === "Id" || v == null);
    if (!bare || ctx.changeTracker.findEntry(ctor, id)?.entity === t) return t;
    try {
      return (await ctx.set(ctor).findAsync(id)) ?? t;
    } catch {
      return t;
    }
  };
  if (Array.isArray(value)) {
    const next = await Promise.all(value.map(one));
    return next.every((x, i) => x === value[i]) ? value : next;
  }
  return one(value);
}

export interface EntityFormOptions {
  onSaved?: (entity: IEntity) => void;
  onError?: (err: unknown) => void;
  /** The save was aborted (Cancel during submit): neutral outcome, not an error. */
  onAborted?: () => void;
  /** Runs after validation, before add/apply/save. Throw to abort and keep the form open. */
  beforeSubmit?: () => void | Promise<void>;
  /**
   * Create mode only: extra options for DbSet.add (e.g. the file to upload).
   * NOTE: the result is STAGED on the tracked entry at the first submit and
   * reused on retries — never put per-submit state (like an AbortSignal) in it.
   * The save-level signal is forwarded to uploads automatically.
   */
  getAddOptions?: () => IAddOptions | undefined;
  /**
   * Create mode only: the list-relative folder the new item goes in. A function is
   * resolved at submit, AFTER the form's values are applied to the entity, so the
   * folder can depend on what was entered; `undefined` (or "") means the list root.
   * A surfaced Folder (`FileDirRef`) input nests below it (`base/input`), and an
   * input with `..` segments is a field error rather than a way out of the base.
   * When set, it replaces any folder `getAddOptions` returns. Ignored in edit mode.
   */
  folder?: string | ((entity: IEntity) => string | undefined);
  /**
   * View mode only: what the form shows (`fields` — every field when absent — less
   * `exclude`). A view form loads only the navigations it shows, so it never reads a
   * relationship nothing on screen needs (one in a list the user may not be allowed to
   * read). Create and edit forms load every navigation regardless, so a save never clears
   * one the form did not show. Navigations load once, on mount: a form that switches from
   * view to edit must remount (key it by mode, as SpeelForm and showForm do), and a field's
   * `render` or predicate reading a navigation the view does not show sees it unloaded.
   */
  shown?: { fields?: readonly string[]; exclude?: readonly string[] };
  /**
   * Replace the default persistence (create-mode add + saveChangesAsync). Runs
   * AFTER validation, beforeSubmit, the FileDirRef folder consume, and applying
   * the draft values onto the entity — the form does NOT track or save the
   * entity itself. ctx.addOptions is what the default path would have used
   * (file from getAddOptions, folder from the FileDirRef convention), so an
   * override can call set(...).add(entity, ctx.addOptions) itself if it wants
   * context tracking. Outcomes route as usual (onSaved / SaveAborted notice /
   * submitError).
   */
  onSubmit?:
    | ((
        entity: IEntity,
        ctx: { mode: FormMode; signal: AbortSignal; addOptions: IAddOptions },
      ) => void | Promise<void>)
    | undefined;
}

export interface EntityForm<T extends IEntity = IEntity> {
  readonly form: AnyFormApi;
  readonly et: EntityType;
  readonly entity: T;
  readonly mode: FormMode;
  /** UI-only touched state, managed here (decoupled from field registration). */
  readonly touched: Record<string, boolean>;
  /**
   * Is the draft currently valid and idle? The default footer no longer gates Save on
   * this (an invalid click reveals the errors instead); a custom footer that prefers a
   * disabled Save reads it from here.
   */
  readonly canSubmit: boolean;
  /**
   * Create mode with a `folder` option: a surfaced Folder (`FileDirRef`) input is a path
   * below that base, so a `..` segment in it is that field's error.
   */
  readonly hasBaseFolder?: boolean;
  readonly submitError: string | undefined;
  /** Neutral outcome notice (e.g. 'Save canceled.'), cleared on the next submit. */
  readonly submitNotice: string | undefined;
  markTouched(name: string): void;
  markAllTouched(): void;
  submit(): Promise<void>;
  /** Abort the in-flight save (no-op when not submitting). */
  abort(): void;
  reset(): void;
}

const FormCtx = createContext<EntityForm | null>(null);

export function EntityFormProvider({
  value,
  children,
}: {
  value: EntityForm;
  children: ReactNode;
}): JSX.Element {
  return <FormCtx.Provider value={value}>{children}</FormCtx.Provider>;
}

export function useEntityFormContext(): EntityForm {
  const f = useContext(FormCtx);
  if (!f)
    throw new Error(
      "useField must be used within an <EntityFormProvider> (created by useEntityForm).",
    );
  return f;
}

/** Whether a form showing `shown` displays the field `name` (no `shown`: everything). */
function isShown(shown: EntityFormOptions["shown"], name: string): boolean {
  if (!shown) return true;
  if (shown.exclude?.includes(name)) return false;
  return shown.fields === undefined || shown.fields.includes(name);
}

/** What a form body with these props shows, for `EntityFormOptions.shown`. */
export function shownBy(props: {
  fields?: readonly string[] | undefined;
  exclude?: readonly string[] | undefined;
  sections?: readonly { fields: readonly string[] }[] | undefined;
}): NonNullable<EntityFormOptions["shown"]> {
  // A body with sections shows exactly their fields; it ignores `fields` and `exclude`.
  if (props.sections)
    return { fields: props.sections.flatMap((s) => s.fields) };
  return {
    ...(props.fields !== undefined ? { fields: props.fields } : {}),
    ...(props.exclude !== undefined ? { exclude: props.exclude } : {}),
  };
}

/**
 * Wraps @tanstack/react-form for a @speel/core entity (draft model). On submit it
 * applies the draft onto the tracked entity and saves; in create mode it first adds
 * the entity to its DbSet. Save failures are captured as `submitError`.
 */
export function useEntityForm<T extends IEntity>(
  entity: T,
  mode: FormMode = "edit",
  options?: EntityFormOptions,
): EntityForm<T> {
  const ctx = useSpeelContext();
  const et = ctx.model.findEntityType(entity.constructor as never);
  if (!et)
    throw new Error(
      `useEntityForm: ${entity.constructor.name} is not a registered entity.`,
    );

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitError, setSubmitError] = useState<string | undefined>(undefined);
  const [submitNotice, setSubmitNotice] = useState<string | undefined>(
    undefined,
  );
  const abortRef = useRef<AbortController | null>(null);

  const markTouched = useCallback((name: string) => {
    setTouched((t) => (t[name] ? t : { ...t, [name]: true }));
  }, []);
  const markAllTouched = useCallback(() => {
    const all: Record<string, boolean> = {};
    for (const p of et.properties) all[p.propertyName] = true;
    for (const n of et.navigations()) all[n.name] = true;
    setTouched(all);
  }, [et]);

  // A create form with a base folder: the Folder input must stay inside it.
  const inBase = mode === "create" && options?.folder !== undefined;
  const form = useForm({
    defaultValues: projectEntityToValues(et, entity),
    validators: {
      onChange: ({ value }: { value: Record<string, unknown> }) =>
        toGlobalError(
          withFolderError(et, value, buildFormErrors(et, value, mode), inBase),
        ),
      onSubmit: ({ value }: { value: Record<string, unknown> }) =>
        toGlobalError(
          withFolderError(et, value, buildFormErrors(et, value, mode), inBase),
        ),
    },
    onSubmit: async ({ value }: { value: Record<string, unknown> }) => {
      // What this submit staged on the shared context, undone if its save fails: a draft
      // left Added, or edits left on a tracked row, would otherwise ride along with the
      // next, unrelated save.
      let undoStaged: (() => void) | undefined;
      const controller = new AbortController();
      abortRef.current = controller;
      setSubmitError(undefined);
      setSubmitNotice(undefined);
      try {
        await options?.beforeSubmit?.();
        // FileDirRef folder convention: a surfaced FileDirRef field's value is a
        // list-relative folder placement (an add option), never a column write.
        const { values, folder } = consumeFolderValue(et, value);
        const base = options?.folder;
        // A function base reads the entity, so it is resolved only once the values
        // are applied; `withBase: false` is the placement before that point.
        const composeAddOptions = (withBase = true): IAddOptions => {
          const o: IAddOptions = { ...(options?.getAddOptions?.() ?? {}) };
          if (mode === "create" && base !== undefined && withBase) {
            const b = typeof base === "function" ? base(entity) : base;
            const placed =
              b !== undefined && b.trim() !== ""
                ? folder !== undefined
                  ? `${b}/${folder}`
                  : b
                : folder;
            if (placed !== undefined) o.folder = placed;
            else delete o.folder;
          } else if (folder !== undefined) o.folder = folder;
          return o;
        };
        const lateBase = typeof base === "function";
        if (options?.onSubmit) {
          // Caller-owned persistence: the entity is fully applied first so the
          // override receives its final shape.
          applyValuesToEntity(et, entity, values);
          await options.onSubmit(entity, {
            mode,
            signal: controller.signal,
            addOptions: composeAddOptions(),
          });
        } else {
          const ctor = entity.constructor as EntityCtor<T>;
          const set = ctx.set(ctor);
          const id = (entity as { Id?: number }).Id;
          const unsaved = id === undefined || id === null || id === 0;
          if (mode === "create" && unsaved) {
            const prior = ctx.changeTracker.entryFor(entity);
            const callerAdded =
              prior !== undefined && prior.state !== EntityState.Detached;
            // add() validates options before tracking (a bad folder/file throws
            // without tracking) and is idempotent for an already-tracked Added
            // instance: each retry RE-STAGES the current options, so a file or
            // folder changed after an aborted/failed attempt is what uploads.
            set.add(entity, composeAddOptions(!lateBase));
            applyValuesToEntity(et, entity, values);
            // A draft the caller added is the caller's to drop; one this form added
            // goes, and a retry adds it again.
            if (!callerAdded)
              undoStaged = () => {
                const e = ctx.changeTracker.entryFor(entity);
                if (e?.state === EntityState.Added)
                  ctx.changeTracker.untrack(e);
              };
            // Re-adding a tracked Added entity re-stages its placement: the folder
            // function now sees the values the user entered.
            if (lateBase) set.add(entity, composeAddOptions());
          } else if (unsaved) {
            // An id-less entity in a non-create form: the caller tracks it.
            applyValuesToEntity(et, entity, values);
          } else {
            const tracked = ctx.changeTracker.findEntry(ctor, id);
            const row = (tracked?.entity as T | undefined) ?? entity;
            const before = captureValues(et, row);
            undoStaged = () => {
              const e = ctx.changeTracker.entryFor(row);
              // Unchanged: this row saved and something else failed. Nothing to undo.
              if (
                !e ||
                (e.state !== EntityState.Modified &&
                  e.state !== EntityState.Added)
              )
                return;
              restoreValues(row, before);
              if (tracked === undefined) ctx.changeTracker.untrack(e);
              else ctx.changeTracker.detectChanges();
            };
            // A loaded row nothing tracks (asNoTracking, a hand-built or
            // deserialized instance) would save nothing. The draft has not
            // touched it yet, so attaching now snapshots the loaded values and
            // the save sends only the user's edits, not every column.
            if (tracked === undefined) set.attach(entity);
            applyValuesToEntity(et, entity, values);
            // A different instance for a tracked row (a clone): copy the edits
            // onto the tracked one, or the save would diff it against itself.
            if (tracked !== undefined && tracked.entity !== entity)
              set.update(entity);
          }
          await ctx.saveChangesAsync({ signal: controller.signal });
        }
        options?.onSaved?.(entity);
      } catch (e) {
        undoStaged?.();
        if (e instanceof SaveAbortedException) {
          // A user cancellation, not a failure: neutral notice, draft intact.
          setSubmitNotice("Save canceled.");
          options?.onAborted?.();
        } else {
          setSubmitError(e instanceof Error ? e.message : String(e));
          options?.onError?.(e);
        }
      } finally {
        abortRef.current = null;
      }
    },
  });

  // Load every navigation the form doesn't already have, so view/edit forms can display and
  // traverse all of them. Loading goes through the entry handles, so the same mechanics serve
  // application code calling ctx.entry(x).collection(...).loadAsync() directly.
  useEffect(() => {
    let live = true;
    void (async () => {
      const entry = ctx.entry(entity);
      for (const nav of et.navigations()) {
        if (mode === "view" && !isShown(options?.shown, nav.name)) continue;
        // Form-level skip: the user already chose a value in this session. Distinct from the
        // entry's isLoaded, which answers whether stored data was fetched.
        const current = form.store.state.values[nav.name];
        if (current != null) {
          // A bare stub (from deserialize(), say) has nothing to display: swap it
          // for the tracked row by id. Membership is the draft's and is kept —
          // reloading the navigation would replace it with server state.
          const hydrated = await hydrateStubs(ctx, nav.target.ctor, current);
          if (!live) return;
          if (hydrated !== current)
            form.setFieldValue(nav.name, hydrated as never);
          continue;
        }
        const handle =
          nav.kind === "collection"
            ? entry.collection(nav.name)
            : entry.reference(nav.name);
        await handle.loadAsync();
        // NOTE: `live` guards the form-store write and nothing else. loadAsync() has
        // already assigned the loaded value onto the entity and rewritten that nav's
        // change-tracking baseline by the time we get here, so unmounting mid-load does
        // NOT undo those — the entity and its entry are context-scoped and outlive this
        // component. All this early return prevents is a setState on an unmounted form.
        if (!live) return;
        form.setFieldValue(nav.name, handle.currentValue as never);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [et]);

  const canSubmit = useStore(form.store, (s) => s.canSubmit as boolean);

  const submit = useCallback(async () => {
    markAllTouched();
    await form.handleSubmit();
  }, [form, markAllTouched]);
  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);
  const reset = useCallback(() => {
    form.reset();
    setTouched({});
    setSubmitError(undefined);
    setSubmitNotice(undefined);
  }, [form]);

  return useMemo<EntityForm<T>>(
    () => ({
      form,
      et,
      entity,
      mode,
      touched,
      canSubmit,
      hasBaseFolder: inBase,
      submitError,
      submitNotice,
      markTouched,
      markAllTouched,
      submit,
      abort,
      reset,
    }),
    [
      form,
      et,
      entity,
      mode,
      touched,
      canSubmit,
      inBase,
      submitError,
      submitNotice,
      markTouched,
      markAllTouched,
      submit,
      abort,
      reset,
    ],
  );
}

/**
 * With a base folder, a Folder (`FileDirRef`) input is a path BELOW it: a `..` segment
 * would climb out, so it is that field's error instead of a placement. (Leading and
 * trailing slashes are harmless — the input is nested under the base either way.)
 */
function withFolderError(
  et: EntityType,
  value: Record<string, unknown>,
  errs: {
    fields: Record<string, string | undefined>;
    form: string | undefined;
  },
  inBase: boolean,
): { fields: Record<string, string | undefined>; form: string | undefined } {
  if (!inBase) return errs;
  const prop = et.properties.find((p) => p.columnName === "FileDirRef");
  if (!prop || prop.visible === false) return errs;
  const message = folderClimbError(value[prop.propertyName]);
  if (message === undefined || errs.fields[prop.propertyName] !== undefined)
    return errs;
  return { ...errs, fields: { ...errs.fields, [prop.propertyName]: message } };
}

/** The Folder input's error under a base folder: a `..` segment would climb out of it. */
export function folderClimbError(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  return raw.split(/[\\/]/).some((seg) => seg.trim() === "..")
    ? "Choose a folder inside this one: '..' is not allowed."
    : undefined;
}

/**
 * Shape core's { fields, form } as TanStack's GlobalFormValidationError — but return
 * `undefined` when there are no actual errors. TanStack treats any returned object as a
 * validation failure (blocking submit), so an all-`undefined` map must collapse to nothing.
 */
function toGlobalError(errs: {
  fields: Record<string, string | undefined>;
  form: string | undefined;
}) {
  const hasError =
    errs.form !== undefined ||
    Object.values(errs.fields).some((v) => v !== undefined);
  return hasError ? { form: errs.form, fields: errs.fields } : undefined;
}
