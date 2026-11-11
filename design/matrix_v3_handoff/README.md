# Matrix v3 handoff: "Choices at stake"

| File | What it is |
|---|---|
| `Matrix Standalone v3.html` | The final UI as one self-contained page with demo data. Open it in a browser (it needs internet for React/Babel from unpkg). Everything above the `HOST` block is final; the `HOST` block is the in-memory `api` the backend replaces. |
| `CLAUDE_CODE_MATRIX_V3_PROMPTS.md` | 8 prompts to paste into Claude Code, one per message, in order. |

## How to use

1. Put `Matrix Standalone v3.html` in the repo at `design/matrix/` and commit it.
2. Open Claude Code at the repo root.
3. Paste Prompt 1 (read-only). Read its report before continuing. If it says Matrix v2 isn't in place (`matrix_placements`, `place_force`), run the Matrix v2 prompts first (`CLAUDE_CODE_MATRIX_V2_PROMPTS.md` in the project).
4. Paste Prompts 2–8, one at a time. Review the migration after Prompt 2 and the side-by-side parity check after Prompt 4.

## What the page does

For each force, the user answers two questions instead of rating it with stars:
1. **Impact:** which of the project's strategic choices (AI-drafted from the focal question, editable) it would change. The number ticked sets the height.
2. **Uncertainty:** a 5-step bet between the two poles' headline events. The bet sets the horizontal position.

The ticked choices roll up in the "Choices at stake" panel, and they become the starting decision list on the Responses page.
