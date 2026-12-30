// SharePoint's names for the parts of @speel/identity each provider fills in. Types only: the
// emitted module imports nothing, so identity stays an optional peer.

declare module "@speel/identity" {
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
