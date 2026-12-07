# Verification — December 7, 2026

Verified on this Windows workstation using the actual local engines and Microsoft Edge.

- Backend: **41 passed** (`python -m pytest -q`). Covers x86/x64 arithmetic, signed division, 64-bit precision, flags and undefined flag persistence, memory and overlapping-write restoration, stack/calls, Step Over/Out/Back, first-line and conditional breakpoints, run-to-cursor, stdin/stdout reversal, instruction budgets, invalid code/memory, source maps, includes, session isolation and HTTP boundaries.
- Browser: **5 passed** (`npm run test:e2e`). Exercises actual assemble/step/reverse/run, exact RAX=150, IndexedDB/settings persistence, x86 imports, gutter breakpoints, memory editing, invalid instructions, every runnable example, 375px layout with reduced motion, project switching and SVG CFG edges.
- Production build: **passed**, including strict TypeScript. Monaco loads as a local asynchronous editor chunk. Vite reports its size (about 3.55 MB uncompressed / 916 KB gzip) as an advisory warning. No remote editor CDN is used.
- Runtime dependency audit: **0 vulnerabilities**, with DOMPurify overridden to 3.5.1.
- Launcher: actual start, HTTP health checks and shutdown passed using `scripts/launch.py --check --no-browser`. The application was subsequently restarted on loopback.
- UI probe: 375px and 1440px, **0 issues classified Hỏng** in `.runtime/ui-probe-final/report.json`. Manual review included dark/light, mobile and CFG screenshots. Dense IDE chrome deliberately uses smaller text than document-style app layouts.

## Evidence

- `.runtime/backend-tests.txt`
- `.runtime/e2e.txt`
- `.runtime/build.txt`
- `.runtime/ui-probe-final/report.json`
- `frontend/test-results/results.json`
- `frontend/test-results/workspace-dark.png`
- `frontend/test-results/workspace-light.png`
- `frontend/test-results/workspace-375.png`
- `frontend/test-results/control-flow.png`

## Non-failing notices

Starlette emits a test-client deprecation warning about httpx. This affects the test adapter, not runtime HTTP operation. Vite's Monaco size advisory remains visible. See README for functional limits: the tests do not certify an entire ISA or a production security sandbox.

The environment rejected a final combined report-writing/browser-opening command with “blocked by policy”. Reports were subsequently written through the dedicated file-editing tool; no further attempt was made to launch a browser automatically.
