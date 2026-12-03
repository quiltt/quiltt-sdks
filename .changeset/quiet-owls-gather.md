---
"@quiltt/core": patch
---

Fix `apiBase`, `authBase` and `cdnBase` arriving as client-reference functions in React Server Components. The config, session and storage modules were emitted inside a `'use client'` chunk, so a server component importing them received functions that throw when called instead of the expected strings
