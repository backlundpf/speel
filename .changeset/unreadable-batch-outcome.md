---
"@speel/core": patch
"@speel/pnpjs": patch
---

Report a `$batch` reply PnPjs cannot parse as an unknown outcome (`DbBatchOutcomeUnknownException`, carrying the affected entries) instead of a failed save, so callers do not blindly retry writes SharePoint may already have applied. A failed POST with an HTTP status stays an ordinary failure.
