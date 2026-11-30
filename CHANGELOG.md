# Changelog

## [Unreleased]

## [0.1.6](https://github.com/rvben/teams-vscode/compare/v0.1.5...v0.1.6) - 2026-11-30

### Added

- Load personal or work or school chats on demand, or keep the dedicated browser connected for live updates. The verified CLI includes both browser modes on macOS and Linux, including WSL.

- Sign in to a Graph profile in the browser or with a device code. Request channel history separately when you need it.
- add Graph sign-in choices and refine chat views ([8a3ac3e](https://github.com/rvben/teams-vscode/commit/8a3ac3e27eed2bb5889079fb95d4d3c912a8e52a))
- verify managed CLI release candidates before packaging previews ([7fc2a17](https://github.com/rvben/teams-vscode/commit/7fc2a17a1fe536757d7973744d453ff86c5f6a2b))
- open Teams chats on demand or keep a live browser connected ([d9ea053](https://github.com/rvben/teams-vscode/commit/d9ea05333e906660e66342565f86765c1432dc86))
- preserve unread context and show history recovery in conversations ([1f33da8](https://github.com/rvben/teams-vscode/commit/1f33da85570155e65b1936ff6f5051181dc2099c))

### Changed

- Read chats in a wider sidebar with color-coded initials and a compact reply composer. The CLI details section starts collapsed.
- Keep more of the conversation visible when replies are off. An existing draft stays visible until you can send it.
- Packaging checks the verified CLI download in an empty installation and rejects a CLI that lacks the required chat protocol.
- Install a preview VSIX with a Marketplace icon. VS Code manages Marketplace updates. For manual installations, enable `teamsCompanion.checkForUpdates` to receive GitHub release notifications.

### Fixed

- Reach CLI selection directly from Chats when the executable is missing.
- Keep the draft and block another send if a reply receipt identifies a different chat.
- Refresh the active conversation in the focused window. Opening an unread chat shows where unread messages begin when the history includes the read boundary.
- Keep sign-in and connection recovery visible during a history retry, with the time of the last successful check for new messages.
- Keep keyboard focus in the chat list after a refresh removes the focused conversation, and show the send shortcut only when replies are enabled.
- install the verified on-demand CLI in the Marketplace preview ([c32060f](https://github.com/rvben/teams-vscode/commit/c32060f338101f80d10e37551e97db1c41aa5610))
- keep replies guarded when a receipt identifies a different chat ([84ea50c](https://github.com/rvben/teams-vscode/commit/84ea50cb8eaa3766b18cc4334a61ea7fcc053e89))
- install the verified on-demand CLI in the Marketplace preview ([d112149](https://github.com/rvben/teams-vscode/commit/d112149a95335c2c3139ae37caf14ac63e552ee7))

## [0.1.5](https://github.com/rvben/teams-vscode/compare/v0.1.4...v0.1.5) - 2026-10-16

### Added

- Automatically upgrade extension-managed CLIs to the version tested with the extension, with an opt-out. User-selected and PATH installations remain under your control.
- Show the active CLI version, source, executable path, update progress and browser-cleanup support in the CLI sidebar section and **Teams: Manage CLI**.

### Fixed

- Verify downloads against embedded release hashes, stage and validate them before switching, recover interrupted installs, and reuse verified cached downloads offline.
- Switch managed CLIs only when work is idle, preserving open conversations, drafts, send guards and shared browser ownership. Automatic upgrades avoid changing settings observed by older extension windows.

## [0.1.4](https://github.com/rvben/teams-vscode/compare/v0.1.3...v0.1.4) - 2026-10-16

### Fixed

- Close extension-managed browsers when the last window exits or crashes, coordinating shared windows, editor reloads and active CLI work while retaining saved sign-in.
- Recover killed supervisors and classify pre-submission lifecycle failures safely, preserving drafts without automatically retrying sends.

### Added

- Add `teamsCompanion.keepBrowserRunning` to opt out of automatic shutdown for newly started browser sessions.

### Changed

- Download verified Teams CLI 0.2.3 with browser supervision and verified helper cleanup. Older CLIs retain manual disconnect behavior.

## [0.1.3](https://github.com/rvben/teams-vscode/compare/v0.1.2...v0.1.3) - 2026-10-15

### Added

- Guided Account Setup opens the CLI’s validated setup wizard in a dedicated VS Code terminal and returns to Chats on success.
- Browser connection actions reopen saved sessions, renew sign-in and disconnect with accurate browser-specific explanations.
- Optional daily GitHub release notifications, a manual update check, and per-version skipping. Updates remain manual and no Teams data is sent.

### Fixed

- Reconnect a closed native Teams session through the CLI’s normal cleanup rather than reporting a misleading busy error from its stale active record.
- Preserve browser client and auto-start settings when deriving account profiles; refuse unsupported work/school lightweight-browser combinations.

## [0.1.2] - 2026-10-15

### Changed

- Distribute Teams Companion as an explicitly experimental VS Code pre-release, with preview metadata and a verified pre-release VSIX.
- Download the verified Teams CLI 0.2.2 release, including its sign-in, onboarding and credential-store fixes.
- Document that lightweight-browser setup remains CLI-only in this experimental extension.

## [0.1.1] - 2026-10-15

### Added

- Start a conversation from New Message in the Chats toolbar. Search by name or full email, select an exact recipient, then write in an editor tab. Opening a conversation sends nothing and reuses an existing one-to-one chat when available.
- Guard interrupted conversation requests across windows and restarts. Uncertain creation is never automatically retried.

### Changed

- Download the matching Teams CLI 0.2.1 release. Older compatible CLIs keep reading and replies, with a direct update action for New Message.
- Keep compose and refresh in one native toolbar, put search in its own full-width row, and move sidebar layouts to Chats → More Actions → Change Sidebar Layout.

## 0.1.0

- Show available local photos in conversation headers and beside each sender's messages, matched by member identity. Align sender captions to the bubble edge and photos to the bubble, following Teams placement; keep initials when a photo is unavailable.

- Separate message text from compact sender/time captions with theme-aware bubbles and group-start avatars. Group nearby messages only when sender identity matches; keep every timestamp visible and fully dated on hover and to screen readers.

- Hide the sidebar account chooser and chat toolbar shortcut when only one usable account is available. Only Graph profiles with verified account access create another choice; all saved profiles remain accessible in Connection. Availability updates on refresh.

- Replace conversation-header text buttons with compact, accessible icon actions and stable refresh feedback.
- Show configured account types in the sidebar, conversation header, tabs and status bar; keep technical profile names in connection details.
- Add keyboard-accessible account and history details with dated freshness, and explain missing history at the oldest loaded messages.

- Switchable Teams, Compact and Comfortable sidebar layouts with avatars, previews, timestamps, local search, unread/group filters and keyboard navigation.
- Display locally supplied raster avatars with initials fallback; keep remote image requests blocked.
- Refresh the visible sidebar and keep profile, tab and draft state intact when changing layouts.
- Show readable system-event previews and start connection controls collapsed.

- Ask explicitly for Personal or Work/school during setup; Auto-detect is no longer offered.

- Identify mixed-account errors correctly and offer account selection directly in conversation tabs and the sidebar.
- Keep personal and work/school connections in separate profiles without restarting Teams or changing existing tabs’ accounts.

- Visible Connection section with native buttons for desktop connect/disconnect, Graph sign-in, and recovery.
- Guided desktop connection from any profile, with automatic separate-profile setup, explicit restart confirmation, and duplicate-click protection.

- Profile picker and conversation editor tabs with VS Code theme styling.
- Local Teams CLI transport with explicit profiles, JSON output, bounded subprocesses, and stdin-only message bodies.
- Desktop and Graph setup, connection commands, verified CLI download, and metadata-only diagnostics.
- Plain-text history, pagination, paused hidden-tab polling, accessible native-theme controls, and in-memory drafts.
- Opt-in replies with durable uncertain-send guards and exact-ID reconciliation.
