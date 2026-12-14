# Test Report

Tests run in headless Chrome (SwiftShader software rendering, so FPS numbers are not
representative of a real GPU) against the Vite dev server. Scenarios live in `tools/`.

## 2026-12-14: interiors and interaction

| Test | Command | Result |
|---|---|---|
| Production build | `npx vite build` | Pass |
| Layout check | `node tools/layoutcheck.mjs` | Pass (`layout OK`) |
| Enter and leave every building type | `ROOMS=inn,store,library,bakery,potion,flowers,barn,c1,c4 node tools/shot.mjs '<url>?autostart' out.png 2000 tools/interior.mjs` | Pass: doorstep prompt "Enter <name>", E enters, player lands on the interior floor (y = -299.97), walks, leaves back to the doorstep. No console errors. |
| Sit / stand | `tools/interact.mjs` | Pass: mode `walk` -> `sit` on E, prompt "Move to stand up", W stands up in front of the seat |
| Read | `tools/interact.mjs` | Pass: book panel opens, E closes |
| Pick up / put down | `tools/interact.mjs` | Pass: carry id set, "Put down the book · F to throw", released body lands on the floor |
| Inner door | `tools/interact.mjs` | Pass: door swings open, prompt flips to "Close door" |
| Sleep | `tools/interact.mjs` | Pass: daytime nap advances the clock by two hours (0.119 -> 0.188) |
| Indoor render cost | stats probe | 113 draw calls, 19k triangles inside a cottage (outdoors: ~200 calls, ~2M triangles) |

Known issues
- The camera can still get very close to the character in tight corners of small rooms.
- Real-GPU frame rate has not been measured from the sandbox.
