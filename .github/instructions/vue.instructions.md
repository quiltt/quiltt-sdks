---
description: 'Vue 3 single-file component conventions for the Vue SDK and Vue examples.'
applyTo: '**/*.vue'
paths:
  - '**/*.vue'
---

# Vue SFCs

## Component Style

- Use Vue 3 with `<script setup lang="ts">` and the Composition API. Do not use the Options API or `this`.
- Type props and emits with `defineProps` and `defineEmits`; use `withDefaults` when defaults are needed.
- Keep the existing block order: `<script setup>`, then `<template>`, then `<style scoped>` when styles are needed.
- Use multi-word component names. In templates, pass props in kebab-case and listen with `@event`.
- Keep component logic in the component or a composable. Extract reusable state into `use*` composables.

## SDK Usage

- Import from the package entry points (`@quiltt/vue`, `@quiltt/capacitor/vue`), not from internal paths.
- Reuse the existing composables (`useQuilttConnector`, `useQuilttSession`, `useQuilttInstitutions`, `useQuilttSettings`) instead of calling core APIs directly.
- The connector lifecycle contract is shared with the React and native SDKs; keep event names and callback behavior aligned.

## Styling

- Scope component styles with `<style scoped>` unless the example intentionally styles a global surface.
- Do not hardcode design tokens that already exist in the example stylesheets.
- Keep template markup accessible: real buttons, labels, and `aria-*` attributes where the control needs them.

## Validation

- Format and lint with `pnpm exec biome check <paths> --fix`.
- Type-check with `pnpm typecheck`; `examples/capacitor-vue` uses `vue-tsc`, and `examples/vue-nuxt` uses `nuxt typecheck`.
- Unit tests use the Vitest `vue` project and `@vue/test-utils`.
- Web E2E: `(cd examples/vue-nuxt && pnpm test:e2e)` or the same script in `examples/capacitor-vue`.
