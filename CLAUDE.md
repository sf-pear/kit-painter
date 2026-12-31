# Kit Painter

A drawing app for character kits: a part is painted once in grey and shown in any colour. React, TypeScript and Vite. One owner, who is a software engineer and also paints. No users yet.

## Read first
- `docs/ui-plan.md`: the plan for the interface and the order of work. "The workflow comes first" at the top decides.
- `docs/kit-format.md`: what a kit stores.
- `docs/plan.md`: what the app does and where it is going, as functions.
- `local/feedback.md`: the owner's open feedback. Log new feedback there. Never commit `local/`.

## Rules
- No backwards compatibility. A kit in another format is not converted. A new field that means "as before" when absent doesn't raise the format number.
- Never delete a kit from the browser unless asked.
- Art is painted by hand. Code moves, colours and fades it, and never draws it. Leave the sample kit's art alone: the owner repaints it.
- Words on screen are short and say what a thing does. They live in `src/copy.ts`.
- Don't push unless asked. Commit to `main`.

## Working
- The app runs at http://localhost:5199 (`npm run dev`). Use only that address, and check changes there.
- `npx tsc --noEmit` and `npm test` before a commit. Tests are `test/*.mjs`, run with `node --test`; a `.ts` test file doesn't run.
- The kit's rules are in `src/kit.ts`, `src/lists.ts` and `src/showing.ts`, with no React. Screens are files of their own in `src/`.
- Every action has a button to tap; right-click, keys and gestures are only quicker ways to it. Menus open from `MoreButton`, keys are in `KEYS` (`src/keys.ts`), and `test/touch.test.mjs` checks both.
- Touch and the Apple Pencil count as much as the mouse: what is dragged must be named in `DRAGGED` in `src/pencil.ts`.
