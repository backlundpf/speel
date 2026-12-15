---
"@speel/react": patch
---

A view-mode form (`SpeelForm`, `showForm`) loads only the navigations it shows. It used to
load every navigation of the entity, so a read-only form over, say, a task also read its
comments' list — which fails for a user who cannot read that list. Edit and create forms,
and document forms, still load every navigation, so a save never clears one they did not
show. `EntityFormOptions.shown` carries what a form shows, for custom forms built on
`useEntityForm`.

If a view form's field `render`, `isVisible` or `isEnabled` reads another navigation through
`ctx.values`, show that navigation in the form (or load it yourself): a view form no longer
loads navigations it does not show. A custom form on `useEntityForm` that switches from view
to edit must remount, as `SpeelForm` and `showForm` do.
