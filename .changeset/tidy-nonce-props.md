---
"@quiltt/react": minor
"@quiltt/vue": minor
---

`QuilttButton` and `QuilttContainer` accept a `nonce` prop in React and Vue. It sets the nonce on the script tag that loads the Connector SDK, so pages with a nonce-based Content Security Policy can use the components instead of the hook or composable:

```tsx
<QuilttButton connectorId="<CONNECTOR_ID>" nonce={nonce}>Add account</QuilttButton>
```

React components already forwarded an undeclared `nonce` to the hook; the prop is now typed and is no longer rendered as an attribute on the button or container element. Vue components previously ignored it.
