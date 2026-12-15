---
"@speel/react": minor
---

Create forms can place the new item in a folder: `folder` on `useEntityForm` options, `SpeelForm`, `SpeelDocumentForm`, `showForm` and `showDocumentForm` takes a list-relative path or a function of the entity, resolved at submit after the draft is applied (so the folder can follow what was entered). A surfaced Folder (`FileDirRef`) input nests below it, and a `..` segment there is a field error rather than a way out. Edit mode ignores it. `EntityForm.hasBaseFolder` tells field renderers the Folder input has a base.
