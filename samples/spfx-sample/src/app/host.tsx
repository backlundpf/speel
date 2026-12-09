import * as React from "react";
import type { SpeelUIAdapter } from "@speel/react";
import { fluentV8Adapter } from "@speel/react/fluent-v8";

/**
 * What the page hosting the app decides about how it renders: the UI adapter (skin) and an
 * optional class for the app's root. The default is Fluent v8 with no wrapper. This is the
 * app's one extension point — a host provides a different value; the app never asks who.
 */
export interface AppHostValue {
  ui: SpeelUIAdapter;
  className?: string;
}

export const AppHost = React.createContext<AppHostValue>({
  ui: fluentV8Adapter,
});

export const useAppHost = (): AppHostValue => React.useContext(AppHost);
