# NÈNÈMI redesign: process, navigation architecture, shared components

Status: Nov 2026 (rebuilt Dec 2026 after the original branch was lost). **Implemented locally: the Porch v7, the phone five-tab bar, the Focus entry state, the I'm Stuck tools and the Rooms list; everything else below is still planning.** Everything is local on `claude/redesign-rebuild`; nothing is pushed, merged, deployed or released. The sync-code security and task-identity work that existed on the lost branch is **not** part of this rebuild; see the note in `CLAUDE.md` and the hand-off message.

## 1. Process and order (Marcos, Oct 2026)
One screen at a time. For each: Marcos supplies the reference, Claude compares it with the real app, implements the visual change without replacing the existing technology, runs the relevant tests, sends screenshots of the real implementation, and Marcos approves before the next screen starts.

| # | Screen | Status |
|---|---|---|
| 1 | Porch (v7, image-free) | Rebuilt per the iPhone mockup (the photographic v6 is retired). Greeting rules, composer, quick actions done; **waiting for Marcos's visual approval**. |
| 2 | Rooms (list `#pane-rooms`, room `#pane-roomview`) | **List built** (Marcos approved the direction); room detail not started. |
| 3 | My Day / Calendar (`#pane-calendar`, `#pane-notes`) | Not started. |
| 4 | Focus (`#pane-lockdown`) | Not started. |
| 5 | I'm Stuck (`#pane-stuck`, `#pane-humans`) | Not started. |
| nav | Five-tab bottom navigation | Built for phones (`#nxNav`); desktop keeps the sidebar. Focus tab opens a pick-one-thing list with an explicit Start. |

Guard rails for every screen: preserve all AI routing, authentication (Clerk), task identity and completion sync, resources, next-step suggestions, email drafting, sync-code security (Stages 2A/2B), onboarding, billing and entitlements. Restyle through CSS and small markup; never replace production JavaScript with prototype JavaScript. Do not release the white redesign until the native status-bar bridge is verified on a real iPhone (`nenemi-ios-validation.md`).

## 2. Proposed five-tab navigation (documented only, not built)
Reference: the latest Porch image and `nenemi-app-ui-3.html`: a rounded white bar with a hairline at the bottom, five items with thin outline icons and 12px labels, the active item in terracotta.

| Tab | Opens (existing code) | Notes |
|---|---|---|
| Porch | `porchHome()` (fresh Porch with the four doors) | Today's "Home" tab. The Porch itself currently hides the global tab bar (`.app.porch-mode`). |
| My Day | `go('calendar')` | `#pane-notes` already counts as part of it (`tabMap`). |
| Rooms | `go('rooms')` | `#pane-roomview` counts as part of it. |
| Focus | `#pane-lockdown` | **No standalone entry exists today**: Focus opens from a task (`focusOnLoop`, "Start: ..." on the Porch, "Start focus" in a room). A Focus tab needs a product decision for the empty state (no task chosen). |
| I'm Stuck | `go('stuck')` | Today a dark tile pinned to the bottom of the bar. `#pane-humans` (Human support) counts as part of it. |

Existing structure the new bar replaces or must coexist with (`#tabbar`, `index.html`):
- Today's bar has Home, Day, Rooms, a desktop-only Human support tab, a `#sideRooms` list and the I'm stuck tile. At 900px and wider it becomes a 240px left sidebar. A five-tab bottom bar needs an explicit desktop decision (keep the sidebar, or a centered bottom bar).
- `go(id)` owns active state (`tabMap`), the `quiet` and `dark-pane` classes (stuck, lockdown, humans), `porch-mode`, and closing Second Home. The new bar should be driven by the same function so no screen logic moves.
- Second Home (the `+` in the Porch composer) stays the way between screens until the navigation phase is approved. Decide then whether it is retired, or kept as a shortcut on the Porch.
- Human support loses its tab: it stays reachable from the Porch doors and from I'm Stuck.
- Keyboard: the bar must hide (or sit under) while the keyboard is up, so it never covers the Porch composer (`#pane-home.kb`) or any input.
- Safe areas: the bar owns `env(safe-area-inset-bottom)`; the Porch composer then sits above the bar instead of the home indicator (its bottom margin changes).
- Accessibility: `<nav aria-label="Main">`, `aria-current="page"` on the active item, 44px targets, visible forest focus ring, reduced motion respected.
- Tests that will change: the Porch layout tests (bottom spacing), `ai-qa-sweep` (`#tabbar` hidden on the Porch, door/Home-tab steps), anything clicking `#nav-*` ids.
- No effect on billing, entitlements, sync or security.

## 3. What every later screen will depend on (decide once, before Rooms)
1. **Design tokens.** The Porch tokens (`--pf-*`: white #FFFFFF, charcoal #151B21, forest #102C20, sage #7B9E87 / tint #E6EEE8 / ink #2F5A44, terracotta #C26D53 / #B05E45, hairline #EAEAEA, muted #66717A, stone #F3F1EC) are scoped to `#pane-home` and `.second-home`. The rest of the app still uses the v4 monochrome palette (ink #111312, ground #F5F6F5, `--line`, `--card`). Decide: promote the new tokens to `:root` as each screen converts, or keep per-screen scopes until all five are done. The colour audit in `tests/ai-qa-sweep.spec.ts` allows the new palette by exact value only on the Porch and Second Home today; each converted screen extends that allow-list for its own root.
2. **Typography.** Plus Jakarta Sans (one self-hosted latin variable file, preloaded and precached) is applied on the Porch only; other screens use Inter / Archivo / Archivo Black. Define the scale once (prototype: display 40/800, title 32/800, 20/700, body 15 to 17, meta 13, eyebrow 12 uppercase) and apply per screen.
3. **Page header.** The Porch has its own header (mark, wordmark, hamburger). Other screens still use the global `.wordmark` + `.account-slot`. A single shared header (mark, wordmark, menu, plus a back/title variant for Rooms detail, Calendar and Focus) avoids five different ones.
4. **Cards and rows.** Production: `.room-card`, `.rgp-card`, the `.nx-*` task rows and cards. Prototype: `.room`, `.task`, `.panel`, `.continue`, `.leftoff`, `.nudge`. Map each production class to a prototype pattern once (white card, 18px radius, hairline, light shadow; forest "highlight" card; surface-tinted nudge).
5. **Buttons, pills, segments, tags.** Production: `.nx-button`, `.nx-text-button`, `.mini-btn`, `.nx-pace`, resource chips. Prototype: primary (terracotta-strong, white text 4.63:1), forest, ghost, quiet, 36px pills, a segmented control, 6px tags. Keep the contrast rule: no white text on #C26D53, no sage text.
6. **Sheets and menus.** The Porch's Second Home sheet (white, 28px top corners, dim scrim, grabber, focus to the first item, Esc closes) is the pattern for add-task, task menu, move-to-room, resource and draft actions. Production uses various popovers (`.nx-*`, the account dropdown); decide which become sheets.
7. **Toasts.** Production `.nx-toast` (top, below the header) is kept; the prototype's dark bottom toast is not copied.
8. **Bottom spacing contract.** One rule for how much space every screen leaves at the bottom (tab bar height + safe area + any composer), and how it behaves with the keyboard, so screens do not each invent it.
9. **Dark surfaces.** Focus and I'm Stuck are dark in the prototype (`--focus-*` tokens: ground #151B21, card #1E2A31, line #2C3A40, muted #A9B4BA, terracotta #D7835F). The app already tracks dark panes in `go()` (`darkPanes = stuck, lockdown, humans`) and the status-bar hook `syncChrome()` uses the same list: update both together whenever a screen changes between light and dark.
10. **Icons.** One outline family at 24px / 1.6px stroke (the Porch forces `stroke-width: 1.6` on its SVGs by CSS); production icons are inline SVGs at 1.8 to 2. Apply the same rule per screen.
11. **Focus ring and targets.** Forest 2px ring, 44px minimum targets (the phone block already guarantees this for many controls), reduced motion on every animation.
12. **Photograph.** Porch only. No other screen gets a photographic background.

## 4. Per-screen dependencies
- **Rooms (list + room):** room cards and groups (`renderRoomList`, `.rgp-card`), the room view (`renderRoomView`: Brief, steps with stable task ids, completion and reopen, links and file chips, "Make it smaller", next-step offer, email draft, notes), sheets for add/move/resource, the file-limit and room-limit paywall messages, billing gating. Needs: cards, chips, sheets, header with back, bottom spacing.
- **My Day / Calendar:** week/month/agenda views, the NOW card, the pace pill and walk-in cues, task rows with links and drafts, the intention line, "Bring them over", the add FAB. Needs: header with date tile, segmented control, task rows, nudges, FAB, sheets, bottom spacing; heavily test-covered (`ai-qa-sweep`, `task-completion`, `task-resources`).
- **Focus:** the timer ring and step card (`focusOnLoop`, lockdown pane), "That's done" completion sync with the room and My Day, resources on the step. Needs: dark tokens, the ring, controls, a decision on the Focus tab's empty state.
- **I'm Stuck:** doors, nudges, the dark sanctuary, breathing, Human support and the 988 line. Needs: dark tokens, cards, the shared back/close behaviour ("Leaving Stuck with × returns to the conversation").

## 5. Questions to settle before Rooms starts
1. Promote the new tokens to `:root` now, or keep per-screen scopes?
2. Desktop (900px+): keep the left sidebar, or move to a bottom bar?
3. What does the Focus tab open when no task is selected?
4. Which popovers become sheets?
5. Does Second Home survive the navigation phase?
