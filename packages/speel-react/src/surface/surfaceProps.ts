import type { ReactNode } from "react";
import type { IEntity, FormMode } from "@speel/core";
import type { SpeelActions } from "../actions.js";
import type { FormSection } from "../form/EntityFormBody.js";
import type { EntityFormOptions } from "../form/useEntityForm.js";
import type {
  ModalStyle,
  PanelStyle,
  ReturnFocusTarget,
} from "../adapter/SpeelUIAdapter.js";

/**
 * The one declaration of what a surface takes. `SpeelModal`, `SpeelPanel`,
 * `SurfaceForm` and `useSurfaces`' `FormRequest` all compose these rather than
 * restating them — four copies is how `defaultFullscreen` came to be accepted by
 * the modal and silently dropped on the way to its form.
 */

/** Chrome every surface shares: how it opens, what it is called, how big it is. */
export interface SurfaceChromeProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  /** Accessible name when there is no `title` — see DialogProps.ariaLabel. */
  ariaLabel?: string;
  blocking?: boolean;
  size?: "small" | "medium" | "large";
  /** User can resize the surface (the skin applies the default when undefined). */
  resizable?: boolean;
  /**
   * Where focus goes when the surface closes. Unset: back to what had focus when it
   * opened. An element, or a function called at close: there instead. `false`: speel
   * leaves focus alone. Never scrolls the page.
   */
  returnFocus?: ReturnFocusTarget;
  /** Size in CSS lengths; a modal adds height and placement — see ModalStyle. */
  style?: PanelStyle;
}

/** Chrome only a panel has. */
export interface PanelChromeProps extends SurfaceChromeProps {
  /** Which edge the drawer flies in from. Default 'end'. */
  position?: "start" | "end";
}

/** Chrome only a modal has. */
export interface ModalChromeProps extends SurfaceChromeProps {
  /** Drag by the title bar. */
  draggable?: boolean;
  /** Show a fullscreen toggle in the title bar. */
  fullscreenToggle?: boolean;
  /** Open maximized. Seeds the initial state — the toggle still works. */
  defaultFullscreen?: boolean;
  /** Id of the element that describes the modal (`aria-describedby`) — a confirm's message. */
  ariaDescribedBy?: string;
  /** Size and placement in CSS lengths; `height: "auto"` fits the content — see ModalStyle. */
  style?: ModalStyle;
}

/** The form variant: the surface hosts one entity form. */
export interface SurfaceFormVariantProps<T extends IEntity = IEntity> {
  entity: T;
  mode?: FormMode;
  fields?: string[];
  exclude?: string[];
  sections?: FormSection[];
  /** Whether view mode offers Edit — see SpeelFormProps.allowEdit. Default true. */
  allowEdit?: boolean | ((entity: T) => boolean);
  beforeSubmit?: () => void | Promise<void>;
  /** Create mode: the folder the new item goes in — see EntityFormOptions.folder. */
  folder?: string | ((entity: T) => string | undefined);
  /** Caller-owned persistence — see EntityFormOptions.onSubmit. */
  onSubmit?: EntityFormOptions["onSubmit"];
  onSaved?: (entity: T) => void;
  onError?: (err: unknown) => void;
  closeOnSave?: boolean;
  /** 'document' renders the file block + required-file gate (showDocumentForm). */
  variant?: "entity" | "document";
  accept?: string;
}

/** The content variant: the surface hosts whatever you put in it. */
export interface SurfaceContentVariantProps {
  children: ReactNode;
  /** The footer: an action array rendered as skin buttons, or any node rendered as-is. */
  actions?: SpeelActions;
}
