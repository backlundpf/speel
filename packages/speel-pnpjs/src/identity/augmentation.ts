// SharePoint's names for the parts of @speel/identity each provider fills in. Types only: the
// emitted module imports nothing, so identity stays an optional peer.

declare module "@speel/identity" {
  // identity already declares managePermissions.
  interface PermissionNames {
    viewListItems: true;
    addListItems: true;
    editListItems: true;
    deleteListItems: true;
    approveItems: true;
    openItems: true;
    viewVersions: true;
    deleteVersions: true;
    cancelCheckout: true;
    managePersonalViews: true;
    manageLists: true;
    viewFormPages: true;
    anonymousSearchAccessList: true;
    open: true;
    viewPages: true;
    addAndCustomizePages: true;
    applyThemeAndBorder: true;
    applyStyleSheets: true;
    viewUsageData: true;
    createSSCSite: true;
    manageSubwebs: true;
    createGroups: true;
    browseDirectories: true;
    browseUserInfo: true;
    addDelPrivateWebParts: true;
    updatePersonalWebParts: true;
    manageWeb: true;
    anonymousSearchAccessWebLists: true;
    useClientIntegration: true;
    useRemoteAPIs: true;
    manageAlerts: true;
    createAlerts: true;
    editMyUserInfo: true;
    enumeratePermissions: true;
  }

  interface AssociatedGroupNames {
    owners: true;
    members: true;
    visitors: true;
  }

  interface RoleKindNames {
    guest: true;
    reader: true;
    contributor: true;
    webDesigner: true;
    administrator: true;
    editor: true;
    reviewer: true;
    restrictedReader: true;
    restrictedGuest: true;
    system: true;
    other: true;
  }
}

export {};
