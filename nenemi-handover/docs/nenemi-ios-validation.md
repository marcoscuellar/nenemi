> **Update Dec 2026:** the status-bar bridge is rebuilt in code (`DARK_PANES` + `syncChrome()` in the page, `NenemiChrome` + `preferredStatusBarStyle` in `SceneDelegate.swift`; page-side behaviour tested in `tests/status-bar.spec.ts`). **The Swift has never been compiled or run**: build it in Xcode and verify on a real iPhone (dark text on the white Porch, light text on Stuck, Focus and Human support, older shells without the plugin ignore the call). The paragraph below describes the state before this.
>
> **Rebuilt Dec 2026.** The original branch was lost; the redesign was rebuilt on `main` (branch `claude/redesign-rebuild`). The native status-bar bridge this document describes in section 1 (`NenemiChrome` in `SceneDelegate.swift`, `syncChrome()` in the page) was **not** rebuilt, so section 1 is still entirely open and the white Porch must not reach existing App Store users until it is rebuilt and verified on a real iPhone.

# iPhone validation requirements for the redesign

Status: checklist, Nov 2026. **None of this has been run on a real iPhone.** Everything the automated tests cover runs in Chromium against mocked servers; it cannot prove how the iPhone shell (Capacitor 8.5.1, `WKWebView`) behaves. Complements `nenemi-connected-actions-ios.md` (mail handoff, OAuth, TestFlight basics) and `nenemi-porch-v6.md` (Porch notes). The white Porch stays unreleased until sections 1 and 2 pass, because the installed app loads the live web address and would receive the page change at once.

## Release checklist (kept per Marcos, Nov 2026; the Porch and tools are approved in direction, not release-ready)
1. Verify on a real iPhone: safe areas, keyboard behaviour, microphone permissions, status-bar integration (sections 1 to 4 below).
2. **Dynamic Type must be addressed before the App Store release.** The layout uses fixed px type, so it ignores the system text size today. Candidate: `font: -apple-system-body` scaling in `WKWebView`, or rem-based sizes; then re-check clipping on the Porch, the bar, Focus, Stuck and Rooms at the largest sizes and on an iPhone SE.
3. Keep the approved image-free Porch; do not revert to the old dark interface.

## What is native and what is in the page
- Shell: `app/capacitor.config.json` (remote `server.url` `https://app.mynenemi.com/?open=1`, `contentInset: never`, native `backgroundColor` `#FFFFFF`, `Keyboard.resize: none`), `app/ios/App/App/SceneDelegate.swift` (`NenemiViewController` registers `SpeechRecognition` and the new `NenemiChrome`), `Info.plist` (permission strings, no `UIUserInterfaceStyle`, no `UIStatusBarStyle`, `UIViewControllerBasedStatusBarAppearance` true).
- Page: `viewport-fit=cover`, `env(safe-area-inset-*)` in the Porch and phone CSS, `visualViewport` keyboard handling (`#pane-home.kb`), `syncChrome()` status-bar hook, the speech bridge (`Capacitor.Plugins.SpeechRecognition`).

## 1. Status bar (blocks the white Porch release)
The bridge is new Swift that was **not compiled** off a Mac (checked against the Capacitor 8.5.1 source only).
- Build in Xcode, run `npm run sync` in `app/` first. It must compile with no change to the storyboard, project file or `Info.plist`.
- Light Mode and Dark Mode (Settings > Display), each: the clock and battery are readable on every screen. Dark text on the Porch, My Day, Rooms; light text on the splash, I'm Stuck, Focus, Human support and the dark onboarding beats.
- Transitions: splash (dark) to Porch (white) flips once, with no flash of the wrong colour; entering and leaving Stuck and Focus; onboarding light and dark beats (`#onboard.dark-beat`); the account menu; Second Home open and closed.
- Sign-in flow (Clerk sheet) and the paywall: readable.
- Older app build (no `NenemiChrome`): confirm what a white Porch looks like in Dark Mode (a white clock on white is expected). That is the rollout risk; the fallback is to hold the page until the new build ships, or add a temporary dark safe-area strip for shells that lack the bridge.
- `dark-pane` screens must be listed in both `go()` (`darkPanes`) and `syncChrome()` whenever a redesigned screen changes between light and dark.
- Launch: no dark flash behind the white page before it paints (native background is now white; the in-page splash is still dark by design).

## 1b. Five-tab bar and Focus entry (added with Porch v7)
- The bar (`#nxNav`) sits above the home indicator on every screen and never overlaps the Porch composer, the quick cards or any input; it hides while the keyboard is up.
- Focus tab: the pick-one-thing list, choosing a step shows a ready state with Start, nothing runs until Start.

## 1c. I'm Stuck tools and the Rooms list (added Nov 2026)
- The tools and breath screen clear the bar and the home indicator; the two-minute ring and the breath ring run smoothly in `WKWebView`; with Reduce Motion on they show text only.
- Keyboard: the "Something else" field and the put-it-down box open the keyboard without covering the buttons.
- Timers: the two-minute offer and the breath keep time if the app goes to the background and back (no stuck state); leaving Stuck cancels them.
- Rooms list: the lead card and rows clear the bar; the last item is reachable at the end of the scroll on an iPhone SE.

## 2. Safe areas
Devices: an iPhone SE-size screen (no notch), a Dynamic Island model (15/16 Pro) and a Pro Max, portrait and landscape.
- Top: the header (mark, wordmark, menu) clears the notch / Dynamic Island; the pane background runs under the status bar (`contentInset: never`).
- Bottom: the composer and, once built, the five-tab bar clear the home indicator (`env(safe-area-inset-bottom)`); nothing is cut off or double-padded.
- Sides in landscape: content respects the left and right insets.
- Sheets (Second Home, future add/move sheets): the grabber, the last row and the close button clear the home indicator.
- Fixed bottom items (composer, FAB, tab bar, toasts) never overlap each other.
- Overscroll bounce: the colour behind the page matches the screen (white), not a dark band.

## 3. Keyboard
`@capacitor/keyboard` is `resize: none`; the page fits itself with `visualViewport`.
- Tap the composer: the heading moves up under the header, the composer sits just above the keyboard, no jump or double scroll; the quick actions hide.
- Dismiss (tap outside, scroll, return): the layout comes back to the centered group without a stuck `.kb` state.
- The grey previous/next/done accessory bar is hidden.
- Type until the box grows to its maximum, then send: the thread scrolls to the newest message and the composer stays visible.
- Tap `+` (Second Home) while the keyboard is up: the keyboard closes and the sheet opens without flicker.
- Tap a quick action ("Add a task") with the keyboard down: the cursor appears and the keyboard opens; the placeholder returns on blur.
- Text size is 16px, so iOS never zooms the page on focus; check every new input in the redesign for the same.
- Hardware keyboard and the emoji/dictation key; predictive text bar; split-screen is not supported.
- Landscape with the keyboard.
- Other screens with inputs (add a step, quick add, notes, Stuck's dump box, links, drafts) once redesigned.

## 4. Microphone and speech permissions
`Info.plist` already carries `NSMicrophoneUsageDescription`, `NSSpeechRecognitionUsageDescription` and `NSCameraUsageDescription`.
- First use, fresh install: the system asks for microphone, then speech recognition; the page does not claim it is listening until it is.
- Denied, restricted, and not-determined states: a calm message, no loop of prompts, typing still works. Re-enable from Settings and return: it works without relaunching.
- Tap to start and tap to finish; hold to talk and release; silence ends it; the waveform and "Tap when done, or just stop talking." show only while listening; Send is disabled while listening and live afterwards.
- Interruptions: an incoming call, Siri, another app's audio, the app going to the background and returning, locking the phone mid-listen: no stuck "listening" state, no lost text.
- Offline (airplane mode): on-device recognition either works or fails with a calm message.
- Transcribed text lands in the box and routes the same as typed text (including Brain dump after the chip).
- Every screen with a mic (Room quick add, My Day dump, Stuck, Notes) after it is redesigned.
- Camera / photo picker (uploads in a room): the picker opens, a photo uploads, the file limit messages read well.

## 5. Offline and caching
- Airplane-mode cold launch: the shell's offline page vs the cached app. Whether the service worker runs inside the iPhone app is **unverified**; if it does not, a cold offline launch may show the shell's offline stub (`app/www/index.html`) rather than the Porch. Record what happens, and what the person sees.
- Capture works offline and syncs later; Plus Jakarta Sans falls back to the system font if the file is not cached (no blank text, no layout break); the empty photo layer leaves the Porch white.

## 6. Navigation, accessibility, motion
- VoiceOver: Porch order (mark, menu, heading, `+`, text box, mic, Send, quick actions), Second Home as a dialog with focus on its first row, the five-tab bar as `Main` navigation with the current item announced, disabled Send announced as dimmed.
- Larger text is not supported by the layout today (fixed px type); note any clipping with the system text size raised.
- Reduce Motion: the waveform, hero fades, sheet slide and tab transitions stop.
- Reduce Transparency: scrims and bars go solid.
- Back-swipe from the screen edge does not fight horizontal scrolling rows (the chip row, week strip).

## 7. Regression passes on device (unchanged features)
Sign in (email; Apple and Google where allowed), the paywall and Restore purchases (RevenueCat), the account menu, the sync-code row and "Delete the data saved on this code", Prepare an email and Open email app (`mailto:` hands off to Mail/Gmail and returns), file open links, calendar feed link, task completion in Room / My Day / Focus, and the sample space.

## Result template
Record per device and iOS version: pass / fail, a screenshot, and the exact steps. Any fail on sections 1 to 4 blocks release of the redesigned screen concerned.
