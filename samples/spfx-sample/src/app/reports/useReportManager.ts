import * as React from "react";
import type { SpeelIdentity } from "@speel/identity";
import { useIdentity } from "@speel/react";
import { reportManagerState, type ManagerState } from "./reportManagers";

// Asked once per session for each identity: membership does not change under a screen.
const asked = new WeakMap<SpeelIdentity, Promise<ManagerState>>();

/** Whether the current user may finalise and reopen: "checking" until known,
 *  "unavailable" when the question fails, "no-identity" on a page without identity. */
export type ManagerAnswer =
  ManagerState | "checking" | "unavailable" | "no-identity";

export function useReportManager(): ManagerAnswer {
  const identity = useIdentity();
  const [state, setState] = React.useState<ManagerAnswer>(
    identity ? "checking" : "no-identity",
  );
  React.useEffect(() => {
    if (!identity) {
      setState("no-identity");
      return;
    }
    let live = true;
    let question = asked.get(identity);
    if (!question) {
      question = reportManagerState(identity);
      // A failed question is asked again next time rather than remembered.
      question.catch(() => asked.delete(identity));
      asked.set(identity, question);
    }
    question.then(
      (s) => {
        if (live) setState(s);
      },
      () => {
        if (live) setState("unavailable");
      },
    );
    return () => {
      live = false;
    };
  }, [identity]);
  return state;
}
