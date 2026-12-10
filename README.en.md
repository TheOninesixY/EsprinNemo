<h1><picture><source media="(prefers-color-scheme: dark)" srcset="assets/tray.svg"><source media="(prefers-color-scheme: light)" srcset="assets/tray.dark.svg"><img alt="" width="48" height="48" align="top"></picture> EsprinNemo</h1>

**Note, Nothing.** A minimal, local-first Markdown notes and to-do app that works offline.

Notes are plain `.md` files. Title, folder, tags, pin and trash state live in a comment at the top of each file. No account, no setup wizard: copying a single directory is enough to migrate.

[中文](README.md) · **English**

---

## Platforms and downloads

| Platform | Artifact | Notes |
| --- | --- | --- |
| Windows | `EsprinNemo.Setup.v<version>.exe` | NSIS installer, optional data location |
| Windows | `EsprinNemo.Portable.v<version>.exe` | Portable build, data lives next to the program |
| macOS | `EsprinNemo.v<version>.dmg` | Universal (Intel + Apple Silicon), drag into Applications |
| Linux | `EsprinNemo.v<version>.AppImage` | No installation; `chmod +x` and run |
| Linux (Flathub) | `io.github.theoninesixy.EsprinNemo` | Installed through Flathub, runs sandboxed |
| Sync | `EsprinSync.v<version>.exe` / `EsprinSync.v<version>` | Self-hosted sync server (Windows / Linux) |

Windows, macOS and the Linux AppImage are published on [GitHub Releases](https://github.com/TheOninesixY/EsprinNemo/releases/latest). The macOS build is ad-hoc signed, so the first launch may need approval under System Settings → Privacy & Security. The Flatpak build is distributed only through Flathub:

```sh
flatpak install flathub io.github.theoninesixy.EsprinNemo
```

The Flatpak manifest, desktop entry and AppStream metadata are maintained in `build/flatpak/`; `flathub/` is a local copy of the Flathub app repository, with the submission manifest and metadata at its root. You can build from the manifest locally before the first submission (see the packaging notes below).

## Features

### Notes and to-dos

- Notes and to-dos share one data directory and one trash; to-dos add a done flag.
- Folders, tags, pinning, search, bulk import of `.md / .markdown / .txt` and Markdown export.
- Attachments live in the item's own directory, and the body can embed images and file links.
- The editor toolbar covers H1–H6, bold / italic / strikethrough / inline code / link, bulleted / numbered / to-do lists, quotes, code blocks, tables and dividers. Headings and rarely used insert actions are tucked into dropdowns, and controls that would modify the body are greyed out in preview mode.
- Item files are plain Markdown; `items/<id>.md` starts with an `<!--EsprinData ... -->` comment, and the body stays clean.
- The trash supports restore, permanent deletion and automatic cleanup after a retention period.

### Interface

- One fixed layout: note list on the left, editor in the middle, tab strip at the top of the workspace.
- Browser-style tabs: open several, drag to reorder, middle-click to close; closing a tab never touches the file.
- `Ctrl + K` instant search across titles, bodies and tags.
- Light / dark / follow system, with adjustable accent color, four corner radii, and separate interface and document fonts.
- Chinese and English interface: follows the system language by default, showing Chinese on Simplified Chinese systems and English elsewhere. You can switch manually under Settings → Editor → Language; menus, the tray and dialogs update immediately, and the “Default” folder is shown as Default in English.
- Settings open in their own window, split into: Editor / Appearance / AI Assistant / Secret Vault / Data & Sync / System / About.
- Windows / Linux use custom-drawn window buttons; macOS uses the native traffic lights. A developer option on macOS can temporarily switch back to the Windows style for the current run only. On macOS the main window's ChromeBar uses system vibrancy to show the desktop through it while the content area stays opaque; background blur can be turned off under Appearance → Window to get a solid frame.
- On macOS, closing the main window leaves the app running in the background by default; turn off Background running under System → Running to quit on close. Context menus and dropdowns on macOS use the system menus.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="about/screenshot_dark.png">
  <img src="about/screenshot_light.png" alt="Main window: note list on the left, editor in the middle, AI assistant panel on the right">
</picture>

### Scratchpad

- A pinned quick-note window summoned from the title bar; type a line and it saves automatically.
- When no note is linked, saving creates a new note in the background and links it; when one is linked, saving writes straight back to it.
- `Ctrl + O` (`⌘ + O` on macOS) opens the note picker.
- On macOS it uses the native traffic lights with the title field kept to their right; the green zoom button is greyed out.
- Closing the main window does not quit the app as long as the scratchpad is open.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="about/scratchpad_dark.png">
  <img src="about/scratchpad_light.png" alt="Scratchpad window: title, body and status line">
</picture>

### Desktop sticky notes

- Attach a note or to-do to the desktop: one sheet per item, with preview, editing, checking off to-dos, color changes and close-and-remove.
- On Windows the window is pushed below all normal windows through Win32, and a desktop context menu is provided.
- On macOS there is no interactive desktop-layer API, so sticky notes use window level `-1` to sit below normal windows; while the mouse is held down they temporarily rise above them and drop back on release or focus loss, and they appear on every desktop space.
- Linux does not offer desktop sticky notes (bottom placement and the desktop menu depend on Windows APIs).
- Entry points: the pin in the title bar, “Attach to desktop” in the item context menu, the Windows tray menu, or File → Desktop sticky notes in the macOS menu bar.

### System integration

- Windows / Linux: a tray icon stays resident and closing the window does not quit; the icon can be shown or hidden.
- macOS: no tray icon; the same entries live in the menu bar at the top of the screen, and the app stays in the Dock after the window closes.
- macOS context menus use the native menu (`Menu.popup`); Windows / Linux keep the custom-drawn menus.
- Windows, macOS and the Linux AppImage all support launch at login, single-instance running, and opening external links in the system browser.
- The Flatpak build reaches the tray and the system keychain through Flatpak permissions; it does not offer launch at login in-app, which has to be configured in the system settings.
- Window appearance (theme, accent color, radius, fonts) stays in sync with the main window.

### Secret vault

Items can be saved as encrypted documents: the body is encrypted with AES-256-GCM and the key is derived from a password (PBKDF2-SHA256) and kept only in the running process. The file is still a `.md`; until unlocked, only the encrypted envelope is visible.

### AI assistant (optional)

- Works with OpenAI-compatible endpoints: fill in the Base URL, API Key and model name.
- Supports plain chat and Agent mode. Agent mode can call tools to find notes, read bodies, create notes, change title / folder / tags / body, create folders and move items to the trash (deletion asks for confirmation first).
- Up to 6 attachments per message; drag in images or text files. Single-file read limit is 10 MB.
- The API Key is encrypted by the system keychain / credential manager and stored in the config directory (the same level as the data directory under Flatpak). It is never written into note files and never sent back to the renderer.

### Self-hosted sync (optional)

- The sync server runs on your own machine or server; the client only goes online when talking to it.
- It uses an operation journal: a deletion is an explicit tombstone, so it cannot come back to life across devices.
- Supports manual sync, sync on launch, auto sync, device ID, account sign-in for a token, and journal import / export.
- The client-side entry for team notes (sharing) is kept, but the current JavaScript server returns `501` for those endpoints, so sharing is not usable yet.
- Detailed steps are in [Self-hosted sync](#self-hosted-sync) below.

### App updates

- Update settings live under Settings → About.
- Automatic checks are on by default: one check after launch, then periodic rechecks, with new versions downloaded in the background.
- The Windows installer build can upgrade silently through the installer; the portable build, Linux and macOS open the downloaded file and let you replace it yourself.
- The Flatpak build offers no in-app check, download or install; updates come through Flathub (`flatpak update`).
- Development runs skip automatic checks but can still use “Check for updates” manually.

## Getting started

### Requirements

- [Bun](https://bun.sh) (dependencies, running, packaging).
- Building macOS artifacts requires macOS; the Windows installer is built on Windows; the Linux AppImage is built on Linux.
- Flatpak is built from source by Flathub; verifying the manifest locally needs `flatpak`, `flatpak-builder` and the 26.08 runtime — see the packaging notes below.

### Install and run

```sh
bun install
bun start
```

A development run uses the `data/` directory inside the project and never touches the data of an installed copy.

### Packaging

```sh
bun run build:win      # Windows installer + portable build
bun run build:linux    # Linux AppImage
bun run build:mac      # macOS universal dmg
bun run build:all      # build + sync server
bun run build:sync     # sync server exe / Linux binary
bun run build:mobile   # single-file mobile page
bun run flatpak:install  # build and install a .dev development build from the workspace
bun run flatpak:start    # build a temporary .src build, uninstalled when the app exits
bun run flatpak:update   # refresh manifest URLs and sha256
```

Flatpak is distributed only through Flathub; no `.flatpak` is published on GitHub Releases. The manifest, desktop entry and AppStream metadata are maintained in `build/flatpak/`; `flathub/` is a local copy of the Flathub app repository. When submitting or updating on Flathub, sync the contents of `build/flatpak/` into that repository's root — its manifest additionally carries `x-checker-data` for automated updates. The copy also includes a weekly update-check workflow that runs on Mondays at 00:00 UTC and disables Flathub's global check via `flathub.json`. Publish a new version matching the source tag and checksum in the manifest.

`flatpak:install` and `flatpak:start` need `flatpak` and `flatpak-builder`, and add the Flathub user remote automatically if it is missing. Both package the current workspace source into the build: `flatpak:install` installs a permanent user-level development build with app ID `io.github.theoninesixy.EsprinNemo.dev` that shows up in the app menu; `flatpak:start` installs a temporary build with app ID `io.github.theoninesixy.EsprinNemo.src` whose desktop entry has `NoDisplay=true` and stays out of the app menu, and uninstalls it when the app exits. `flatpak:update` refreshes the download URLs in the manifest from the project version in `package.json` and the installed versions of Electron and lucide in `node_modules`, re-downloads them to recompute sha256, and leaves everything else untouched.

Verifying the manifest locally:

```sh
flatpak remote-add --if-not-exists --user flathub https://dl.flathub.org/repo/flathub.flatpakrepo
flatpak install --user flathub org.freedesktop.Platform//26.08 org.freedesktop.Sdk//26.08 org.electronjs.Electron2.BaseApp//26.08
flatpak-builder --force-clean --user --install-deps-from=flathub --install build-dir build/flatpak/io.github.theoninesixy.EsprinNemo.yml
```

The macOS dmg uses `build/macos/dmg_background.tiff` as its background; `bun run build:mac` first runs `build/macos/patch_dmgbuild.js`, which fixes broken dmgbuild background bookmarks on macOS 26. The Windows NSIS custom page is `build/windows/installer.nsh`. Final artifacts go to `dist/`; electron-builder's intermediate directories and caches (`builder-debug.yml`, `builder-effective-config.yaml`, `.icon-icns`, `mac-universal`, etc.) are moved into `dist/cache/electron_builder/` by `build/move_intermediates.js` after the build, while custom build scripts cache under `dist/cache/<module>/`. Neither is deleted automatically.

### Mobile preview

```sh
bun run start:mobile
```

## Data storage

### Data directory

| Platform | Default data directory |
| --- | --- |
| Windows | `%APPDATA%\esprin_nemo\data` |
| macOS | `~/Library/Application Support/esprin_nemo/data` |
| Linux | `~/.local/share/EsprinNemo/data` (follows `XDG_DATA_HOME`) |
| Linux (Flatpak) | `~/.var/app/io.github.theoninesixy.EsprinNemo/data` |

The data location record `data_path.json` and the sync device ID `sync_state.json` live in the config directory; the data directory can be migrated under Settings → Data & Sync. The portable build keeps data, configuration and runtime data next to the program. Under Flatpak the config directory and the data directory are the same level, so `data_path.json`, `sync_state.json`, the key files and the notes sit together.

The Flatpak build keeps data inside the sandbox by default; it can be migrated to the Documents folder under Settings so the host can see it directly. For other locations the file picker authorizes through the XDG desktop portal, the app uses the path the portal provides, and the choice may have to be made again after a reboot.

### Directory layout

```text
data/
├── items/
│   ├── <id>.md          # one note or to-do
│   └── <id>/            # attachments for that item
├── shared/
│   └── <owner>/<id>.md  # local projection of a shared note
├── ai_chats/
│   └── <id>.json        # one AI conversation
├── config.json          # preferences
├── scratchpad.json      # scratchpad content and link
└── stickies.json        # desktop sticky note records
```

`language` in `config.json` is `system` / `zh` / `en` and defaults to `system` when missing. The built-in folder is stored under its Chinese name 「默认」 as a literal, and only the English interface displays it as Default.

### Item file format

```markdown
<!--EsprinData
    type: "note"
    title: "Quarterly review"
    folder: "Work"
    tags: ["review", "plan"]
    isPinned: false
    isTrashed: false
    createdAt: 1794936683215
    updatedAt: 1794936767664
-->

Pulling together this quarter's key decisions.
```

To-dos add `isDone`; hidden, encrypted and shared states add fields as needed. The body is always plain Markdown and can be opened in any editor.

## Self-hosted sync

### Start the server

```sh
bun run start:sync

bun src/sync/server.js --host 0.0.0.0 --port 8686 --data ./esprin-data
```

It listens on `127.0.0.1:8686` by default, writes data to `./data`, and serves the admin console at `/admin`. The server also hosts the mobile web interface.

### Client configuration

Enter the server address under Settings → Data & Sync → Self-hosted sync, then sign in with an account or paste an access token. Sync on launch, auto sync and the device ID are configured on the same page. The token is stored in the system keychain.

### Team notes

The client supports accepting, declining and leaving shares, but the current JavaScript server returns `501` for the `/sync/share*` endpoints, so sharing waits on a server implementation.

### Self-test

```sh
bun src/sync/server.js --selftest
```

Covers the sync endpoints, idempotency, out-of-range paths, reclaimed IDs, journal compaction, the admin console and web hosting.

## Mobile

`src/mobile/` is a touch interface over the same data format:

- Three screens — list / editor / settings; on phones the bottom bar is Notes / To-dos / Pinned / Trash, and tablets switch to two columns automatically.
- Settings split into Appearance / Sync / Data / About.
- Data lives in the local IndexedDB; with sync enabled it can connect to a self-hosted server and read and write the same file format as the desktop app.
- `bun run build:mobile` produces the single file `dist/EsprinNemo_Mobile_v<version>.html`, which can be dropped into any static directory.

## Keyboard shortcuts

On macOS, use `⌘` instead of `Ctrl`.

| Key | Scope | Action |
| --- | --- | --- |
| `Ctrl + N` | Main window | New note (draft tab, written to disk on save) |
| `Ctrl + Shift + N` | Main window | New to-do (draft tab, written to disk on save) |
| `Ctrl + K` | Main window | Focus search |
| `Ctrl + S` | Main window | Save the current item |
| `Ctrl + Tab` | Main window | Switch tabs |
| `Ctrl + S` | Scratchpad | Create and link a note, or save back to the linked one |
| `Ctrl + O` | Scratchpad | Open the note picker |

## Project structure

```text
├── build/                     # platform build assets and scripts
│   ├── flatpak/               # Flathub manifest, desktop entry, AppStream metadata, dev scripts
│   ├── macos/                 # ad-hoc signing, DMG background, dmgbuild compatibility patch
│   ├── mobile/                # mobile build and local preview
│   ├── sync/                  # sync server build
│   ├── windows/               # app ico and the custom NSIS installer page
│   └── move_intermediates.js  # moves build intermediates into dist/cache
├── scripts/                   # development helpers such as the pre-commit cleanup
├── src/
│   ├── desktop/
│   │   ├── i18n/              # language resolution and the English dictionary (i18n_core.js / en_us.js)
│   │   ├── main/              # Electron main process: windows, tray, menus, sync, updates, sticky notes
│   │   └── renderer/          # main window / scratchpad / sticky note / dialog and shared styles
│   ├── sync/                  # self-hosted sync server and admin console
│   └── mobile/                # mobile web interface
├── assets/                    # app icons (including macOS icns), brand font and tray icons
├── about/                     # README screenshots
├── DESIGN.md                  # interface design system
├── PRODUCT.md                 # product positioning and boundaries
└── LICENSE                    # GPL-3.0
```

## Tech stack

- Electron 44, main process + renderer, no frontend build step.
- Plain JavaScript / HTML / CSS; the interface is built on CSS variables.
- Bun handles dependencies, development runs, packaging and compiling the sync server.
- On Linux the app ships as an AppImage and as a Flatpak distributed through Flathub, running on `org.electronjs.Electron2.BaseApp` and built from source by Flathub with `flatpak-builder`.
- The sync server uses Bun plus the Node standard library; the admin console and mobile interface are static pages.

## Privacy

- No account system, no telemetry, no ads.
- Apart from the self-hosted sync and AI assistant you configure yourself, and update checks (the Flatpak build does not check in-app), the app makes no network requests.
- API keys and sync tokens are encrypted by the system keychain / credential manager and stored in the config directory (the same level as the data directory under Flatpak); they are never written into note files.

## Known limitations

- **Team notes**: the client entry exists, but the current JS server does not implement the sharing endpoints (`501`).
- **Desktop sticky notes**: not available on Linux; on macOS this is a plain window-level approach without a desktop context menu.
- **Interface language**: Chinese and English only; following the system picks one of the two, with no other languages and no per-string mixing.
- **macOS signing**: the dmg is ad-hoc signed, so the first launch may be blocked by Gatekeeper.
- **Update installation**: only the Windows installer build upgrades silently; other platforms are replaced manually, and the Flatpak build updates through Flathub.
- **Flatpak sandbox**: only the Documents folder is opened directly; other directories go through the XDG desktop portal and may need to be re-chosen after a reboot; launch at login is not available in-app.

## License and credits

- The project code is released under **GPL-3.0**; the full text is in [`LICENSE`](LICENSE).
- The brand font [Mohave](assets/Mohave.ttf) is under the SIL Open Font License; the full text is in `assets/Mohave_OFL.txt`.
- Icons come from [Lucide](https://lucide.dev) (ISC).

Questions and suggestions go to [Issues](https://github.com/TheOninesixY/EsprinNemo/issues).
