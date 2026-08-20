# apple-design — provenance

`SKILL.md` in this directory is **vendored verbatim** from a third-party repository. It is not
Qaren-authored. Do not edit it: local edits turn every future update into a manual merge. Notes
about how it applies to this repo belong here instead.

| | |
| --- | --- |
| Upstream | https://github.com/emilkowalski/skills/blob/main/skills/apple-design/SKILL.md |
| Pinned commit | `56de6f5d6642f761b5e17629fccf53e303b3da9b` |
| Fetched | 2026-08-20 |
| Licence | MIT |
| sha256 | `11840b24a11d7f94f39c6aaab074750ae4e4de4ef54ee4b1dd97e16ebd485e61` |
| Size | 282 lines / 22,715 bytes |

## Updating

Re-fetch the same path at a newer commit and diff:

```bash
curl -sS --fail -o .claude/skills/apple-design/SKILL.md \
  https://raw.githubusercontent.com/emilkowalski/skills/<commit>/skills/apple-design/SKILL.md
```

Then update the commit, date and hash above. Read the diff before committing — this file is
standing instructions for every future session, so it warrants the same review as code.

## How it applies to Qaren

The skill targets the **web**: CSS, the Pointer Events API, `backdrop-filter`,
`requestAnimationFrame`, and Motion / Framer Motion springs. That maps unevenly onto this repo.

**`mobile/` (Expo 57, React Native 0.86, NativeWind, Reanimated).** Take the *principles*, not
the code:

- Transfers directly — respond on press rather than release, 1:1 tracking with the grab offset,
  interruptible animation from the presentation value, velocity handoff, momentum projection,
  rubber-banding, spatial symmetry, reduced motion, restraint in feedback.
- Does **not** transfer — the CSS. There is no cascade, no `:active`, no `backdrop-filter`
  (that is `expo-blur` / `expo-glass-effect`, both already dependencies), no `@media
  (prefers-reduced-motion)` (that is `AccessibilityInfo.isReduceMotionEnabled`). Pointer Events
  become `react-native-gesture-handler`; `requestAnimationFrame` and Motion springs become
  `react-native-reanimated` (`withSpring`, which carries velocity and is interruptible by
  design). Both are already dependencies, but the UI is still a stub — no shipped screen uses
  either yet, so reach for them deliberately rather than because a snippet here implies one.
- Its snippets would also violate this repo's own rule: **NativeWind classes only, no
  `StyleSheet.create`, no inline style objects, no raw hex outside `tailwind.config.js`**
  (CLAUDE.md). Reanimated shared values are the sanctioned exception for animated transforms.

**`web/` (planned Next.js + Tailwind).** Applies literally, including the CSS.

The two spring tables (§4, Quick Reference) are the most portable part — damping 1.0 by default,
~0.8 only when the gesture carried momentum — and hold in Reanimated as well as on the web.
