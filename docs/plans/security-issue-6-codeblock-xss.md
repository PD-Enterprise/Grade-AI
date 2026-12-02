# Plan: CodeBlock XSS

## Issue

GitHub: `PD-Enterprise/Grade-AI#6`
`CodeBlock.svelte` sanitizes highlight.js HTML with a regex that allows arbitrary attributes on `<span class="hljs-*">`, enabling event-handler XSS.

## Evidence

- `src/routes/components/CodeBlock.svelte`:
  - Allows any `<span class="hljs-...">` tag via regex, including attributes.
  - Renders with `{@html sanitized}`.
- Reported payload: `<span class="hljs-keyword" onmouseover=alert(1)>hover</span>` executes on hover.
- `dompurify` is already installed (`package.json`).

## Goal

Render syntax-highlighted code safely; never execute injected markup/attributes.

## Plan

1. **Replace custom sanitizer with DOMPurify**
   - In `CodeBlock.svelte`, sanitize highlighted HTML before rendering.
   - Strict config:
     - `ALLOWED_TAGS: ['span']`
     - `ALLOWED_ATTR: ['class']`
     - `ALLOW_DATA_ATTR: false`
     - `ALLOW_ARIA_ATTR: false`
     - `KEEP_CONTENT: true`
   - Render only sanitized HTML.

2. **Defense in depth: class allowlist**
   - Add DOMPurify hook `uponSanitizeAttribute` or post-process to allow only classes matching `hljs`/`hljs-[a-z0-9_-]+` tokens.
   - Drop unknown tags/attrs/events/styles.

3. **SSR compatibility check**
   - SvelteKit may SSR components. DOMPurify needs a DOM in Node/SSR contexts.
   - If needed, use `isomorphic-dompurify` or sanitize only client-side after mount; prefer isomorphic sanitizer for consistent output.
   - Verify no hydration mismatch.

4. **Regression coverage**
   - Add test case with payload from issue; assert no `onmouseover`, `onclick`, `style`, `href`, `src`, script tags.
   - Add tests for normal hljs output (`<span class="hljs-keyword">const</span>`).

5. **Audit similar sinks**
   - Search for other `{@html ...}` usages in Grade-AI and verify inputs are sanitized/trusted.
   - `message.svelte` uses SvelteMarkdown/Katex renderers; confirm their sanitization model.

## Validation

- Manual: paste issue payload into assistant code block; no alert on hover; DOM has no event handler attribute.
- Normal code highlighting unaffected.
- `npm run lint`, `npm run check`, tests/build as configured.

## Risks

- Over-sanitizing may strip legitimate hljs classes; constrain allowlist to observed hljs tokens.
- SSR sanitizer dependency changes bundle/runtime; pick smallest compatible option.
