---
"@speel/react": patch
---

A view-mode form (`SpeelForm`, `showForm`) loads only the navigations it shows. It used to
load every navigation of the entity, so a read-only form over, say, a task also read its
comments' list — which fails for a user who cannot read that list. Edit and create forms,
and document forms, still load every navigation, so a save never clears one they did not
show. `EntityFormOptions.shown` carries what a form shows, for custom forms built on
`useEntityForm`.
