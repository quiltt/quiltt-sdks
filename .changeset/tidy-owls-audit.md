---
"@quiltt/capacitor": patch
"@quiltt/core": patch
"@quiltt/react": patch
"@quiltt/react-native": patch
"@quiltt/vue": patch
---

Tidy the declared dependencies across the JS SDKs. `@quiltt/core` drops the unused `braces` dependency and `@types/react` devDependency, and `@quiltt/vue` drops the unused `@vueuse/core` dependency and `@wry/equality` peer. `@quiltt/react` drops its unused `react-dom` peer and declares Apollo's required `graphql` and `rxjs` peers to match `@quiltt/vue`, and `@quiltt/capacitor` drops its unused optional `react-dom` peer. In `@quiltt/react-native`, error reporting now loads Honeybadger lazily and only when `HONEYBADGER_API_KEY_REACT_NATIVE` is configured, so apps that do not report errors no longer initialize it.
