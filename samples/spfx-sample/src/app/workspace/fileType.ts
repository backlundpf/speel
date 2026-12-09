// Plain data, no speel imports.

const BY_EXTENSION: Record<string, string> = {
  doc: "WordDocument",
  docx: "WordDocument",
  xls: "ExcelDocument",
  xlsx: "ExcelDocument",
  csv: "ExcelDocument",
  ppt: "PowerPointDocument",
  pptx: "PowerPointDocument",
  pdf: "PDF",
  png: "FileImage",
  jpg: "FileImage",
  jpeg: "FileImage",
  gif: "FileImage",
  svg: "FileImage",
  txt: "TextDocument",
  md: "TextDocument",
};

/** The Fluent icon for a file, by its extension; a generic page for anything else. */
export function fileIconName(fileName: string | null | undefined): string {
  const dot = fileName?.lastIndexOf(".") ?? -1;
  if (!fileName || dot < 0) return "Page";
  return BY_EXTENSION[fileName.slice(dot + 1).toLowerCase()] ?? "Page";
}
