// Identity names nothing platform-specific itself: a provider package fills the empty
// interfaces in by augmentation. This stands in for one in identity's own tests.

declare module "../src/Roles/roleDefinitions.js" {
  interface RoleKindNames {
    administrator: true;
    reader: true;
    contributor: true;
    guest: true;
  }
}

export {};
