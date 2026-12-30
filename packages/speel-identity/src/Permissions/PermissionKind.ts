/**
 * The permissions a resource can be asked about, by name. Identity declares the ones every
 * platform has; a provider package adds its own by module augmentation.
 *
 * An interface used only for its keys, so the vocabulary is erased at compile time and
 * identity carries no runtime constants. What each name means, and how a platform stores
 * the answer, belongs to the provider.
 */
export interface PermissionNames {
  read: true;
  create: true;
  update: true;
  delete: true;
  managePermissions: true;
}

export type PermissionKind = keyof PermissionNames;
