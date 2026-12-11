---
name: juice
description: Juice is a taste model. Use ONLY when explicitly approved by the user to design or redesign visual pages/screens as design reference material. Do NOT trigger paid generations automatically.
---

# Juice (Memora Project-Scoped)

> **Memora Policy Override:** Never trigger Juice generations automatically or without explicit user approval. Never send patient photographs, recordings, medical information, or personal memory records to Juice. Treat generated HTML as design reference material and adapt it into Memora's React component architecture.

Juice is a taste model: the taste layer for whatever you build. You send a brief; it answers with one finished HTML page (layout, type, color, copy and images, decided with taste) and that page is one **design direction**.

## Decide how to call it

| The user wants | Calls | What you do with the result |
|---|---|---|
| One page or screen | 1 | Adapt faithfully into Memora's React architecture. |
| Several screens or pages in one look | 1, for the screen that carries the most design | Use that system as reference, then build every other screen from its tokens. |
| Different directions to choose from | 1 call with `"count"` (up to 4) | Save each as its own file, show them to the user, let the user pick. |

## Make a generation (ONLY with explicit user approval)

1. **Write the brief:** Keep it close to what the user asked, using synthetic/brand-safe copy only.
2. **Run it over MCP** (`https://api.tryjuice.ai/mcp`) or documented REST API (`https://api.tryjuice.ai/v1`):
   - `create_generation` with `prompt` (plus optional `images`, `reference_ids`, or `count`).
   - `wait_for_generation` with `id` until `status` is `completed`.
   - `get_generation_download_url` with `id` to get `html_url`, then download to disk.
   - Non-billable metadata tools: `get_account`, `list_models`, `list_generations`.
3. **Adapt** into Memora's React + TypeScript + Tailwind/CSS architecture.

## Good to know

- `"model": "juice-latest"` runs Juice's newest model.
- `401 UNAUTHORIZED`: ask user to sign in via OAuth or check credential.
- `402 INSUFFICIENT_FUNDS`: account out of credits; do not retry.
- Docs: https://tryjuice.ai/platform/docs/agents
