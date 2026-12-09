/**
 * A file's folder as people read it: the path below the library (`Specs/2026`), or `""` at
 * the library's top level. A path that is not inside the library is returned unchanged.
 */
export function relativeFolder(
  fileDirRef: string | null | undefined,
  library = "ProjectArtifacts",
): string {
  if (!fileDirRef) return "";
  const segments = fileDirRef.split("/");
  const at = segments.indexOf(library);
  return at === -1 ? fileDirRef : segments.slice(at + 1).join("/");
}
