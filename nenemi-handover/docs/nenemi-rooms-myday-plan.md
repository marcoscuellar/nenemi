# Rooms and My Day: scoped redesign plan (for review, nothing built)

Status: Nov 2026 (rebuilt Dec 2026). **The Rooms list is built (Marcos approved its direction); room detail and My Day are not started.** Everything is local on `claude/redesign-rebuild`. Stage 2C legacy migration stays disabled. Dynamic Type and native iPhone validation remain release requirements (`nenemi-ios-validation.md`).

## 1. What this plan is based on
- **No Rooms or My Day reference image has been supplied yet.** The only approved visual source is the image-free Porch (v7) and the phone five-tab bar. This plan therefore applies the Porch design system to these two screens and compares the *current app* with it. Marcos's references, when he sends them, override anything here.
- Current-state captures (393x852 @3x, the shipped sample space at 3:20 pm) next to the approved Porch are in the review message: Porch, Rooms list, a room (Mom's 60th), My day (and its lower half).
- The approved foundation: Inter; forest `#0F2A1D` ink; canvas `#F3F3F3` with white cards; restrained terracotta `#C36238` (accent rule) and `#B85530` (the one primary action); muted `#66717A`; sage tint only for quiet fills; thin 1.6px outline icons; subtle depth (`--pf-shadow-card`, `--pf-shadow-float`: forest-tinted, soft); 44px targets; reduced motion respected; the five-tab bar on phones; the desktop sidebar kept.

## 2. What the screens look like today, against that foundation
| Area | Today | Gap to the Porch language |
|---|---|---|
| Top of every screen | The old global header (N mark + NENEMI + round "..." button) on white with a heavy black rule under it | The Porch header has no rule, the wordmark is plain, the account is a profile icon. The rule is the most visible mismatch on every non-Porch screen. |
| Page titles | "Rooms" / "My day" / room names in Archivo 700, small caps kicker, grey subline | Porch uses a label + short terracotta underline and a 38px/700 Inter heading in forest. |
| Cards | White, 1px grey line, soft grey shadow, 12px corners, dense inner boxes | Porch cards are borderless white, 18px+ corners, forest-tinted soft depth, more air. |
| Buttons | Black "Start focus", black "Add", outlined "That's done." | Porch: terracotta-strong for the one primary action, white/sage for quiet ones, forest for selected. Black is gone from the light screens. |
| NOW block | A hairline-bordered tile with a small NOW tag, inside the "Today's horizon" card, easy to miss next to the 3-open pill | The most important thing on My Day has the least weight. |
| Rooms list | Four near-identical cards with a house icon each, a dot, a one-liner; a large empty free-plan card at the bottom | No sense of "where you left off"; the icon repeats and says nothing; the free-rooms card reads like a wall. |
| Room | Brief, "What's next", capture panel, then more cards; context link chip "No link yet" | Re-entry is there but buried in labels ("THE BRIEF", "ONE THING AT A TIME"); too many peer cards. |
| My Day form | Always-open add form (text, room select, start, end, Add) under the list | Heavy and always in view; the Porch handles adding with one calm control. |
| Side cards | "A quiet way to plan" (counts, pace), "Whenever you're ready" (a note about Clear day), Recap link | Useful but low-value on a phone; they compete with the day. |

## 3. Shared groundwork (decide once, before either screen)
1. **Tokens.** Recommended: keep scopes, do not promote to `:root` yet. Extend the existing `--pf-*` block's selector list to the screens as each is converted (`#pane-rooms, #pane-roomview` first, `#pane-calendar, #pane-notes` next). That makes opting in explicit and stops depth or colour leaking into unconverted panes (a test already guards this). Promote to `:root` only after My Day, when Focus and Stuck keep their dark tokens separately.
2. **One page header for light screens.** Wordmark + profile icon exactly like the Porch (reuse `.ph-*` look through the global header on light panes), no black rule, and a title row with a back variant for a room ("< Rooms"). Dark panes keep theirs.
3. **Cards and rows.** Map `.room-card`, `.rgp-card` and the `.nx-card` / `.nx-*` rows to one white card (borderless, 18px radius, `--pf-shadow-card`) and one row pattern (round check or icon, 15 to 17px title, 13px muted subline, chevron or chip right).
4. **Buttons.** Primary = terracotta-strong with white text (4.6:1), used once per view; secondary = white with a hairline; text actions = forest underline; never white text on `#C36238`, never sage text.
5. **Sheets over popovers.** Reuse the Second Home sheet pattern (white, 28px top corners, dim scrim, grabber, focus to first item, Esc closes) for add-step, add-link, move-to-room and the account menu where they are popovers today. Needs Marcos's yes per sheet.
6. **Bottom spacing contract.** Replace the per-screen `calc(120px/178px + safe-area)` clearances with one `--navh`-based padding, so nothing hides under the bar and the keyboard rule (bar hides) still holds.
7. **Toasts.** Keep `.nx-toast` (top, below the header); the Porch already offsets it.
8. **Depth.** Subtle only: cards `--pf-shadow-card`, the NOW card slightly stronger; no heavy shadows.
9. **Motion.** At most a 150 to 250ms fade/press; none under reduced motion.

## 4. Rooms
Goals (Marcos): context preservation, easy re-entry, clear next actions. Restyle through CSS and small markup only; no change to routing, saving, sync, billing or AI.

**Rooms list (`#pane-rooms`, `renderRoomList`).**
- A lead card, "Pick up where you left off": the most recently visited room with its last note (one line) and its next step, one button "Open {room}". Everything else is quieter cards below: name, one-liner, "n open", last touched in plain words ("Yesterday"), chevron. Resting rooms never use shame wording; "Quiet for 6 days" style lines are softened ("Last visited 6 days ago, all still here").
- Replace the repeated house icon with the room's own colour dot or initial; keep the colour/icon picker in the room.
- The free-plan note becomes one quiet line under the list ("2 of 2 free rooms. The calendar is always free."), not a card. Paywall behaviour unchanged.
- Loose shelf (items not in a room) kept, restyled as the same row pattern.

**Room (`#pane-roomview`, `renderRoomView`).**
- Header: back to Rooms, room name 28 to 32px, one-liner, status chip ("2 open"), the existing catch-me-up and wrap-up tools as quiet icons.
- Order, top to bottom: **Where you left off** (last note + the context link chip, one card) → **What's next** (the one next step, big, with *Start focus* as the single primary and *That's done.* secondary; "Make it smaller" as a text action) → the rest of the open steps → files and links → capture box → notes/log (collapsed by default, "n earlier notes").
- The next-step offer (`#rvSuggest`), email draft chip and resource chips keep their behaviour and sit in the same card language.

**Must stay exactly as is:** stable step ids; `completeLoop` / `reopenLoop`; resources and file chips with limits; Make it smaller; next-step offer and its once-per-finish key; email drafts (Prepare, Copy, Open); `lastVisited`; example and sample rooms; room-limit and file-limit paywall messages; `go('roomview')` highlights Rooms.

## 5. My Day
Goals (Marcos): the NOW card first; a calm daily view with minimal cognitive load. **No calendar grid and no weekly strip** (decided). Desktop sidebar kept.

**Phone order.**
1. Header + "My day", the date, the intention line (when there is one), one quiet *Clear day* text link.
2. **The NOW card**, full width, the strongest element on the screen: the block happening now (title, room, time range, a soft filled bar showing how far through, never a countdown), with its resource chip, **Done** (check) and **Start focus** (single primary) and the existing `+30m`. When nothing is happening now, the card becomes "Next up" with the next block, or "Nothing right now" with the add control.
3. The rest of today, grouped as today (Morning / Afternoon / Evening / Anytime), as calm rows: round check, title, room and time subline, link chip or chevron, the walk-in cue under open rows. Done rows are struck through in muted ink (the existing quiet strike-through). The "3 open" count stays as a small chip.
4. The rollover offer ("Want to bring over what's still open?") stays a gentle card at the top only when relevant.
5. **Add**: one "+ Add something for today" control above the bar (a FAB or a full-width quiet row) that opens a sheet with the existing fields (title, room, start, end). The always-open form goes away.
6. Footer: "Recap my day" as a text link. The side cards ("A quiet way to plan", "Whenever you're ready") collapse into a small "Day details" sheet holding the counts, the pace pill (Steady / Easy / Deep work), the calendar-sync link and the Clear-day note. Nothing is removed; it just stops competing with the day.

**Desktop (>= 900px).** Keep the left sidebar. Content in a centred column (max about 720px) with the NOW card on top and the day below; the details card may sit as a right column as it does today.

**Must stay exactly as is:** `planDay` and the late-night "builds tomorrow" rule, `/api/plan` and the Porch router (walk-in cues, intention, pace), `completeEvent` / `reopenEvent` (and the linked step), `+30m`, Bring them over, Clear day, Recap, the 3/5 open-row cap and "n more resting", timed vs anytime grouping, grace toasts, the example and sample spaces, calendar feed, offline and sync. `#pane-notes` (the recap) is restyled with My Day.

## 6. Method, per screen (same as the Porch)
Compare the reference with the real app; list the deltas; implement the visual change; run the relevant suites on both Playwright versions; confirm the three desktop copies are identical; send 393x852 @3x screenshots (plus 320 and desktop checks and a before/after); wait for approval before the next screen. Order: Rooms list, then a room, then My Day.

## 7. Testing and risk
- Heavily covered today: `ai-qa-sweep` (colour audit, Rooms, My day, NOW + done), `task-completion`, `task-resources`, `next-step`, `email-any-step`, `email-draft`, `porch-nav`, `stuck-tools` (depth isolation). Keep ids and selectors (`#roomList`, `#rvLoops`, `.nx-room-item`, `#nxIntro`, `#nxPace`, `.nx-walkin`, `#carryPrompt` and friends) unless a test changes in the same commit with the reason stated.
- The colour audit's allow-list is extended per converted pane, never loosened globally; the depth-isolation test is extended to assert unconverted panes still carry no forest-tinted shadow.
- Add: a spacing test (nothing under the bar at 320 and 393), a 44px target test, a reduced-motion test, and "nothing saved changes" snapshots for the new sheets and the add flow.
- Risks: the sheet for adding blocks changes a long-standing flow (mitigate by keeping the same fields and ids inside the sheet); moving side cards into a sheet hides pace and sync from casual view (mitigate with a visible "Day details" entry); the room reorder must not lose the capture box on small screens.

## 8. Questions for Marcos
1. Rooms and My Day reference images: do you have them? If not, is this plan's direction (Porch language, NOW card first) what you want compared against?
2. Tokens: keep per-screen scopes until My Day is done (recommended), or promote to `:root` now?
3. My Day add control: a floating "+" above the bar, or a full-width quiet row?
4. Move the side cards (counts, pace, calendar sync, Clear-day note) into a "Day details" sheet?
5. Rooms list: lead card for the last room, then the rest, ok? Soften the "Quiet for 6 days" lines?
6. Which popovers become sheets (add step, add link, move to room, account menu)?
7. Desktop: a centred column with the sidebar, as above?
