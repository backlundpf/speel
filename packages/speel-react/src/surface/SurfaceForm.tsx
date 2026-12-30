import { useState, type ComponentType } from "react";
import { useStore } from "@tanstack/react-form";
import type { IEntity, FormMode, SpeelDocument } from "@speel/core";
import type { DrawerProps, ModalStyle } from "../adapter/SpeelUIAdapter.js";
import {
  useEntityForm,
  shownBy,
  type EntityFormOptions,
} from "../form/useEntityForm.js";
import { EntityFormBody } from "../form/EntityFormBody.js";
import type {
  ModalChromeProps,
  PanelChromeProps,
  SurfaceFormVariantProps,
} from "./surfaceProps.js";
import { FormFooter } from "../form/formFooter.js";
import { resolveAllowEdit } from "../form/SpeelForm.js";
import {
  useDocumentFormParts,
  DocumentFileBlock,
} from "../form/documentFormParts.js";

export type SurfaceFormProps<T extends IEntity> = {
  /** The adapter surface chrome (Dialog or Drawer); Dialog ignores `position`, Drawer
   *  ignores the modal-only `style` keys. */
  Surface: ComponentType<Omit<DrawerProps, "style"> & { style?: ModalStyle }>;
} & PanelChromeProps &
  ModalChromeProps &
  SurfaceFormVariantProps<T>;

/** A form hosted in a surface: one useEntityForm feeds the surface body + footer slots. */
export function SurfaceForm<T extends IEntity>(
  props: SurfaceFormProps<T>,
): JSX.Element {
  const [mode, setRawMode] = useState<FormMode>(props.mode ?? "edit");
  const [openedInEdit] = useState(() => (props.mode ?? "edit") === "edit");
  const canEdit = resolveAllowEdit(props.allowEdit, props.entity);
  const setMode = (m: FormMode): void => {
    if (m === "edit" && !canEdit) return;
    setRawMode(m);
  };
  // Fresh form per open AND per mode.
  return (
    <Inner
      key={`${props.open ? "o" : "c"}-${mode}`}
      {...props}
      mode={mode}
      setMode={setMode}
      canEdit={canEdit}
      cancelToClose={openedInEdit}
    />
  );
}

function Inner<T extends IEntity>(
  p: SurfaceFormProps<T> & {
    mode: FormMode;
    setMode: (m: FormMode) => void;
    canEdit: boolean;
    cancelToClose: boolean;
  },
): JSX.Element {
  const {
    Surface,
    open,
    onOpenChange,
    title,
    blocking,
    size,
    position,
    entity,
    mode,
    setMode,
    fields,
    exclude,
    sections,
    onSaved,
    onError,
  } = p;
  const closeOnSave = p.closeOnSave ?? true;
  const isDocument = p.variant === "document";
  const parts = useDocumentFormParts(mode); // unconditional (hooks rule); inert for the entity variant
  const ef = useEntityForm(entity, mode, {
    onSaved: (e) => {
      parts.clearProgress();
      onSaved?.(e as T);
      if (closeOnSave) onOpenChange(false);
    },
    onError: (err) => {
      parts.clearProgress();
      onError?.(err);
    },
    ...(isDocument ? parts.formOptions : {}),
    // A document form's body adds its own fields (the file, its folder): it loads them all.
    ...(isDocument ? {} : { shown: shownBy({ fields, exclude, sections }) }),
    ...(p.beforeSubmit ? { beforeSubmit: p.beforeSubmit } : {}),
    ...(p.folder !== undefined
      ? { folder: p.folder as NonNullable<EntityFormOptions["folder"]> }
      : {}),
    ...(p.onSubmit ? { onSubmit: p.onSubmit } : {}),
  });
  const isSubmitting = useStore(
    ef.form.store,
    (s) => s.isSubmitting as boolean,
  );
  const efForFooter = isDocument
    ? { ...ef, submit: parts.guardSubmit(ef) }
    : ef;
  return (
    <Surface
      open={open}
      onOpenChange={onOpenChange}
      {...(title !== undefined ? { title } : {})}
      {...(p.ariaLabel !== undefined ? { ariaLabel: p.ariaLabel } : {})}
      {...(blocking !== undefined ? { blocking } : {})}
      {...(size !== undefined ? { size } : {})}
      {...(position !== undefined ? { position } : {})}
      {...(p.resizable !== undefined ? { resizable: p.resizable } : {})}
      {...(p.draggable !== undefined ? { draggable: p.draggable } : {})}
      {...(p.style !== undefined ? { style: p.style } : {})}
      {...(p.ariaDescribedBy !== undefined
        ? { ariaDescribedBy: p.ariaDescribedBy }
        : {})}
      {...(p.fullscreenToggle !== undefined
        ? { fullscreenToggle: p.fullscreenToggle }
        : {})}
      {...(p.defaultFullscreen !== undefined
        ? { defaultFullscreen: p.defaultFullscreen }
        : {})}
      {...(p.returnFocus !== undefined ? { returnFocus: p.returnFocus } : {})}
      footer={
        <FormFooter
          ef={efForFooter}
          mode={mode}
          setMode={setMode}
          canEdit={p.canEdit}
          cancelToClose={p.cancelToClose}
          onClose={() => onOpenChange(false)}
        />
      }
    >
      <EntityFormBody
        ef={ef}
        {...(sections ? { sections } : {})}
        {...(fields ? { fields } : {})}
        {...(exclude ? { exclude } : {})}
      />
      {isDocument ? (
        <DocumentFileBlock
          mode={mode}
          entity={entity as unknown as SpeelDocument}
          parts={parts}
          {...(p.accept ? { accept: p.accept } : {})}
          isSubmitting={isSubmitting}
        />
      ) : null}
    </Surface>
  );
}
