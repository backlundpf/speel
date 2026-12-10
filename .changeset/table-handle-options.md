---
"@speel/react": minor
---

`SpeelTable` and `SpeelEntityTable` handles take the same options as their props:
`exportCsv({ fileNamePrefix })`, `exportXlsx({ fileNamePrefix, sheetName })` and
`print({ title })`, winning over the prop's. An export button of your own can now name its
file without the prop's toolbar row. The option shapes are exported as `ExportCsvOptions`,
`ExportXlsxOptions` and `PrintOptions`.
