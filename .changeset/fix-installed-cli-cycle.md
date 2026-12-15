---
"@speel/migrations-cli": patch
---

Move the CLI implementation out of the bin entry so a config that imports `@speel/migrations-cli` from a physical `node_modules` install no longer fails with an ESM cycle error.
