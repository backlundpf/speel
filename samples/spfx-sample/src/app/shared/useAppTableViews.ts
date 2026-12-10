import * as React from "react";
import {
  createEntitySharedViewStore,
  useIdentity,
  useSpeelContext,
  useTableViews,
  type AppDefaultView,
} from "@speel/react";
import { SHARED_VIEWS_LIST } from "@speel/core";
import { list } from "@speel/identity";

/**
 * A table's saved views, the app's way: each user's own, plus views shared with everyone in
 * the site's shared-views list — publishable by whoever can add items to that list.
 */
export function useAppTableViews(
  tableId: string,
  defaultViews: readonly AppDefaultView[],
): ReturnType<typeof useTableViews> {
  const db = useSpeelContext();
  const identity = useIdentity();
  const sharedViewStore = React.useMemo(
    () =>
      createEntitySharedViewStore(db, {
        canPublish: async () =>
          identity
            ? identity.authorization.hasPermission(
                "addListItems",
                list(SHARED_VIEWS_LIST),
              )
            : false,
      }),
    [db, identity],
  );
  return useTableViews({ tableId, defaultViews, sharedViewStore });
}
