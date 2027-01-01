---
"@quiltt/core": patch
"@quiltt/react": patch
"@quiltt/react-native": patch
"@quiltt/vue": patch
"@quiltt/capacitor": patch
---

A session token the SDK cannot read is refused instead of being sent, a token with no readable `exp` no longer signs the app out, and requests stop leaking the token or retrying cancelled work

- **Fixed** — a session token shaped like a JWT whose payload could not be decoded was sent as-is, so an unreadable token stayed live past its `exp`, and a `null` payload threw. The source is cleared and the request fails with `UNAUTHENTICATED` / `TOKEN_INVALID`. A payload written in base64url without padding now decodes.
- **Fixed** — a token was still accepted at the instant its `exp` named. It now expires at that instant, the boundary `@quiltt/react` and `@quiltt/vue` already use. A token with no numeric `exp` no longer expires on mount: the SDK has no deadline to enforce and leaves the session to the server.
- **Fixed** — `isTrustedQuilttUrl` read a few hosts differently than a URL parser: a bracketed host that is not an IPv6 address, a loopback address written in full (`[0:0:0:0:0:0:0:1]`), a port with leading zeros (`:0443`), and a port above 65535.
- **Security** — the session token is no longer written to the console when a token fails to parse.
- **Fixed** — a subscription's session token is URL-encoded in the WebSocket address, `connectionParams` can no longer replace the channel or subscription ID, and the socket closes when its last channel closes rather than being kept for a session that may have signed out.
- **Fixed** — a REST request cancelled with an `AbortSignal` is no longer retried; a 2xx response whose body is present but not JSON, or that fails to read, is a failed request rather than a successful empty one and is not retried either, while a bodyless response (a `204`, or the `202` that accepts an identify challenge) still reads as empty.
- **Fixed** — a `401` whose `authorization` header carries extra whitespace, or a credential containing a space, still clears the session it rejected.
- **Fixed** — `Timeoutable` holds one timer per callback instead of one in total: setting a callback no longer cancels earlier ones, `clear(observer)` cancels the timer it names, and a delay that is not a finite number is never scheduled.
