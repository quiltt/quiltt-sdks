---
description: 'TSDoc comment conventions for TypeScript files: standard tags, link syntax, and required docs on exported functions and classes.'
applyTo: '**/*.ts, **/*.tsx'
paths:
  - '**/*.ts'
  - '**/*.tsx'
---

# TSDoc

Use TSDoc for doc comments in TypeScript files. TSDoc is a comment syntax only; no package is required to write it. Plain JavaScript files may use JSDoc with `{type}` annotations, since their types are not in the code. Follow [comments.instructions.md](comments.instructions.md) for when prose comments are warranted.

## Required coverage

- Every exported function and class gets a TSDoc block directly above its declaration, with no blank lines, imports, or other code between the comment and the declaration. This includes exported React and Vue components.
- Exported classes document their public methods too.
- Mark non-public exports and internal constructor options with `@internal`.
- Non-obvious internal helpers may keep a TSDoc block, using the same syntax.

## Syntax

- Start with a summary sentence before any tag. Use `@remarks` for detail beyond the summary.
- Document parameters as `@param name - description`. Never add JSDoc type annotations such as `@param {string} name`.
- Use `@returns`, `@throws`, `@deprecated`, `@see`, and `@example`. Put examples in a fenced code block; an optional title may follow `@example` on the same line.
- Use `@defaultValue`, not `@default`.
- Use modifier tags from the TSDoc standard set: `@internal`, `@public`, `@alpha`, `@beta`, `@experimental`, `@sealed`, `@readonly`, `@override`, and `@virtual`.
- Reference other symbols inline with `{@link Target}` and `{@inheritDoc Target}`. Do not put `@see` in the middle of a sentence; use `@see {@link https://example.com | label}` for a block-level reference.
- Do not use JSDoc-only structural tags such as `@module`, `@exports`, `@namespace`, `@memberof`, `@typedef`, `@callback`, `@lends`, `@mixes`, `@classdesc`, `@desc`, `@func`, `@const`, `@extends`, or `@augments`. TypeScript declarations and TSDoc tags cover their meaning.
- Non-standard tags such as `@since`, `@note`, and `@todo` are not TSDoc. Release history belongs in the changeset or changelog; move other prose to `@remarks` or a code `// TODO`.
- Tag names are camelCase and come from the TSDoc standard set unless a tool explicitly registers a custom tag.

## Example

````ts
/**
 * Returns the average of two numbers.
 *
 * @remarks
 * Part of the {@link Statistics} subsystem.
 *
 * @example
 * ```ts
 * getAverage(1, 3) // 2
 * ```
 *
 * @param x - The first input number.
 * @param y - The second input number.
 * @returns The arithmetic mean of `x` and `y`.
 */
export function getAverage(x: number, y: number): number {
  return (x + y) / 2
}
````
