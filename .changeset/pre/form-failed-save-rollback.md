---
"@speel/react": patch
---

A form whose save fails no longer leaves its changes staged on the shared context. A
draft the form added is dropped, and edits it wrote onto a tracked row (columns and
navigations) are put back, so the next unrelated save does not send them. A row the form
attached is untracked again. The form keeps the typed values, so saving again retries. A
draft the caller added itself stays Added.
