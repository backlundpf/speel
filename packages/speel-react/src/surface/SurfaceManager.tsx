import {
  createContext,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { IEntity, FormMode, SpeelDocument } from "@speel/core";
import { SpeelModal } from "./SpeelModal.js";
import { SpeelPanel } from "./SpeelPanel.js";
import type {
  ModalChromeProps,
  PanelChromeProps,
  SurfaceFormVariantProps,
} from "./surfaceProps.js";

export type SurfaceKind = "modal" | "panel";

/**
 * What `showForm` takes: the surface's own chrome, plus the form variant's inputs.
 * `open`/`onOpenChange` are the manager's to own, and the returned promise replaces
 * `onSaved`/`onError`/`closeOnSave`, so both are dropped from the composition.
 */
export type FormRequest<T extends IEntity = IEntity> = {
  /** 'modal' (centered) or 'panel' (side drawer). Default 'panel'. */
  surface?: SurfaceKind;
} & Omit<PanelChromeProps & ModalChromeProps, "open" | "onOpenChange"> &
  Pick<
    SurfaceFormVariantProps<T>,
    | "entity"
    | "mode"
    | "sections"
    | "fields"
    | "exclude"
    | "allowEdit"
    | "beforeSubmit"
    | "folder"
    | "onSubmit"
  >;

export interface DocumentFormRequest<
  T extends SpeelDocument = SpeelDocument,
> extends FormRequest<T> {
  /** Native accept filter for the file input. */
  accept?: string;
}

export interface SurfaceResult<T extends IEntity = IEntity> {
  action: "submit" | "cancel";
  entity: T;
}
/** What `confirm` takes: a yes/no question, named by its title, described by its message. */
export interface ConfirmRequest {
  title: string;
  message: ReactNode;
  /** The confirm button's text. Default 'OK'. */
  confirmText?: string;
  /** The cancel button's text. Default 'Cancel'. */
  cancelText?: string;
  /** Renders the confirm button as destructive (the skin's `danger` appearance), and opens
   *  on Cancel instead of the confirm button. */
  destructive?: boolean;
}

export interface SurfaceApi {
  showForm<T extends IEntity>(opts: FormRequest<T>): Promise<SurfaceResult<T>>;
  showDocumentForm<T extends SpeelDocument>(
    opts: DocumentFormRequest<T>,
  ): Promise<SurfaceResult<T>>;
  /**
   * A yes/no question as a regular `SpeelModal` (small, auto height, two actions): `true`
   * when the user confirms, `false` on Cancel, Escape, the close button or a click
   * outside. Opens on Cancel when `destructive`, else on the confirm button.
   */
  confirm(opts: ConfirmRequest): Promise<boolean>;
}

interface LiveConfirm {
  id: string;
  opts: ConfirmRequest;
  resolve: (confirmed: boolean) => void;
}

/**
 * One open confirm, as a regular modal: small, auto height, no resize, drag or fullscreen
 * chrome, and two actions. Focus opens on Cancel when the confirm is destructive, else on
 * the confirm button; the message describes the modal.
 */
function confirmModal(
  c: LiveConfirm,
  settle: (id: string, confirmed: boolean) => void,
): JSX.Element {
  const { opts } = c;
  const destructive = opts.destructive === true;
  const messageId = `${c.id}-message`;
  return (
    <SpeelModal
      key={c.id}
      open
      onOpenChange={(open) => {
        if (!open) settle(c.id, false);
      }}
      title={opts.title}
      size="small"
      style={{ height: "auto" }}
      resizable={false}
      draggable={false}
      fullscreenToggle={false}
      ariaDescribedBy={messageId}
      actions={[
        {
          key: "confirm",
          text: opts.confirmText ?? "OK",
          appearance: destructive ? "danger" : "primary",
          autoFocus: !destructive,
          onClick: () => settle(c.id, true),
        },
        {
          key: "cancel",
          text: opts.cancelText ?? "Cancel",
          autoFocus: destructive,
          onClick: () => settle(c.id, false),
        },
      ]}
    >
      <div id={messageId}>{opts.message}</div>
    </SpeelModal>
  );
}

interface LiveRequest {
  id: string;
  kind: SurfaceKind;
  variant: "entity" | "document";
  opts: FormRequest;
  resolve: (r: SurfaceResult) => void;
}

export const SurfaceCtx = createContext<SurfaceApi | null>(null);

let counter = 0;

/** Owns the imperative surface stack. Mounted inside SpeelProvider; renders each open request
 *  as a SpeelModal/SpeelPanel and resolves its promise when the surface closes. */
export function SurfaceManager({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const [requests, setRequests] = useState<LiveRequest[]>([]);
  const [confirms, setConfirms] = useState<LiveConfirm[]>([]);
  const savedEntities = useRef(new Map<string, IEntity>());

  const settle = useCallback((id: string) => {
    setRequests((rs) => {
      const req = rs.find((r) => r.id === id);
      if (!req) return rs; // already settled — idempotent
      const saved = savedEntities.current.get(id);
      savedEntities.current.delete(id);
      req.resolve({
        action: saved ? "submit" : "cancel",
        entity: saved ?? req.opts.entity,
      });
      return rs.filter((r) => r.id !== id);
    });
  }, []);

  const open = useCallback(
    <T extends IEntity>(
      opts: FormRequest<T>,
      variant: "entity" | "document",
    ): Promise<SurfaceResult<T>> => {
      const id = `surface-${++counter}`;
      const kind: SurfaceKind = opts.surface ?? "panel";
      return new Promise<SurfaceResult<T>>((resolve) => {
        setRequests((rs) => [
          ...rs,
          {
            id,
            kind,
            variant,
            opts: opts as FormRequest,
            resolve: resolve as (r: SurfaceResult) => void,
          },
        ]);
      });
    },
    [],
  );
  const showForm = useCallback(
    <T extends IEntity>(opts: FormRequest<T>) => open(opts, "entity"),
    [open],
  );
  const showDocumentForm = useCallback(
    <T extends SpeelDocument>(opts: DocumentFormRequest<T>) =>
      open(opts, "document"),
    [open],
  );

  const confirm = useCallback(
    (opts: ConfirmRequest): Promise<boolean> =>
      new Promise<boolean>((resolve) => {
        const id = `confirm-${++counter}`;
        setConfirms((cs) => [...cs, { id, opts, resolve }]);
      }),
    [],
  );
  const settleConfirm = useCallback((id: string, confirmed: boolean) => {
    setConfirms((cs) => {
      const c = cs.find((x) => x.id === id);
      if (!c) return cs; // already settled — idempotent
      c.resolve(confirmed);
      return cs.filter((x) => x.id !== id);
    });
  }, []);

  const api = useMemo<SurfaceApi>(
    () => ({ showForm, showDocumentForm, confirm }),
    [showForm, showDocumentForm, confirm],
  );

  return (
    <SurfaceCtx.Provider value={api}>
      {children}
      {requests.map((r) => {
        const o = r.opts;
        const common = {
          open: true,
          onOpenChange: (open: boolean) => {
            if (!open) settle(r.id);
          },
          onSaved: (e: IEntity) => {
            savedEntities.current.set(r.id, e);
          },
          entity: o.entity,
          ...(o.mode ? { mode: o.mode } : {}),
          ...(o.title !== undefined ? { title: o.title } : {}),
          ...(o.ariaLabel !== undefined ? { ariaLabel: o.ariaLabel } : {}),
          ...(o.sections ? { sections: o.sections } : {}),
          ...(o.fields ? { fields: o.fields } : {}),
          ...(o.exclude ? { exclude: o.exclude } : {}),
          ...(o.allowEdit !== undefined ? { allowEdit: o.allowEdit } : {}),
          ...(o.beforeSubmit ? { beforeSubmit: o.beforeSubmit } : {}),
          ...(o.folder !== undefined ? { folder: o.folder } : {}),
          ...(o.onSubmit ? { onSubmit: o.onSubmit } : {}),
          ...(r.variant === "document" ? { variant: "document" as const } : {}),
          ...((o as DocumentFormRequest).accept !== undefined
            ? { accept: (o as DocumentFormRequest).accept }
            : {}),
          ...(o.blocking !== undefined ? { blocking: o.blocking } : {}),
          ...(o.size ? { size: o.size } : {}),
          ...(o.resizable !== undefined ? { resizable: o.resizable } : {}),
          ...(o.draggable !== undefined ? { draggable: o.draggable } : {}),
          ...(o.fullscreenToggle !== undefined
            ? { fullscreenToggle: o.fullscreenToggle }
            : {}),
          ...(o.defaultFullscreen !== undefined
            ? { defaultFullscreen: o.defaultFullscreen }
            : {}),
          ...(o.returnFocus !== undefined
            ? { returnFocus: o.returnFocus }
            : {}),
          ...(o.style !== undefined ? { style: o.style } : {}),
          ...(o.ariaDescribedBy !== undefined
            ? { ariaDescribedBy: o.ariaDescribedBy }
            : {}),
        };
        return r.kind === "modal" ? (
          <SpeelModal key={r.id} {...common} />
        ) : (
          <SpeelPanel
            key={r.id}
            {...common}
            {...(o.position ? { position: o.position } : {})}
          />
        );
      })}
      {confirms.map((c) => confirmModal(c, settleConfirm))}
    </SurfaceCtx.Provider>
  );
}
