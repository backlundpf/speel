---
"@speel/core": patch
---

Drop a flushed delete from tracked inverse-fk collections and their original membership so later saves do not refetch the deleted child.
