import * as React from "react";
import type { SpeelIdentity } from "@speel/identity";
import { useIdentity } from "@speel/react";
import { reportManagerState, type ManagerState } from "./reportManagers";

// Asked once per session for each identity: membership does not change under a screen.
const asked = new WeakMap<SpeelIdentity, Promise<ManagerState>>();

/** Whether the current user may finalise and reopen: "checking" until known, "unavailable"
 *  without identity or when the question fails. */
export function useReportManager(): ManagerState | "checking" | "unavailable" {
  const identity = useIdentity();
  const [state, setState] = React.useState<
    ManagerState | "checking" | "unavailable"
  >(identity ? "checking" : "unavailable");
  React.useEffect(() => {
    if (!identity) {
      setState("unavailable");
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
