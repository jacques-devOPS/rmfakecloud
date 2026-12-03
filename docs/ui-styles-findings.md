# Web UI styles: findings

**State after S1** (layout and stylesheet): finding 1 is resolved (no `!important` left);
in finding 2 the page-layout rows are resolved (frame, Documents page, both
`marginLeft: -12px`, the viewer's spacer and 95 % height, Connect's placement) and the
list's column widths moved to the stylesheet; the component-detail rows stay, as do
findings 3 (buttons, with the themes work, #101) and 4 (colours, #101). Where things are
now: `docs/architecture.md`, "Web UI styles and layout (S1)". The tables below describe
the code before S1.

Measured on `rebuild` at `8f2095f` (after L3). Line numbers refer to that commit. These are
findings only: no design is decided here. The layout work (S1) and themes (#101) design the
fix, with the maintainer's approval.

## Requirement (maintainer)

Changing one part must not break the rest. A theme may change more than colours: which
parts are shown and how they behave, for example no sidebar at all, or a sidebar that
slides in and out. Every function (open folders, move, upload, rename, Trash) keeps
working whatever the theme does: with no sidebar, folders are still reached through the
breadcrumb and the list, and drops still work on the list and the folder page.

Hover and focus (#141): one look for every button and field, from three theme variables
(`--app-accent`, `--app-hover-fill`, `--app-focus-ring-width`; `docs/architecture.md`).
Every use of the accent now reads `--app-accent`. The first colours a theme can change in
one place; the rest of finding 4 stays for #101.

Viewer (V1 revision): its controls are groups with named places in two bars; the table
of pieces and places, and the rule that a theme only changes the places, is in
`docs/rebuild-plan.md`, V1, "Viewer pieces and their places".

## Why a change today can break something else

Style rules for colours, page layout and single components are mixed in the same files,
some rules force themselves over all others, and some looks are written inside the code
of a screen. The four findings below are the full list.

### 1. `!important`: 14 rules that override every other rule

A rule marked `!important` wins over any later rule for the same thing, so changing that
look somewhere else has no effect unless it is also marked `!important`.

| File:line | Applies to | Forces | Effect |
|---|---|---|---|
| `ui/src/App.scss:7` | whole page (`:root`) | `--bs-code-color` = accent orange | colour of `code` text |
| `App.scss:8` | whole page | `--bs-body-bg` = dark grey | page background |
| `App.scss:9` | whole page | `--bs-border-color` = light beige | every Bootstrap border |
| `App.scss:10` | whole page | `--bs-tertiary-bg` = dark grey | background of some Bootstrap parts (e.g. bars) |
| `App.scss:62` | text fields with focus (`.form-control:focus`) | border = accent orange | focused field border |
| `App.scss:63` | text fields with focus | no shadow | removes the focus glow |
| `App.scss:86` | every disabled element (`*:disabled`) | text colour = light beige | disabled buttons and fields |
| `App.scss:87` | every disabled element | background = near black | disabled buttons and fields |
| `App.scss:89` | every disabled element | opacity 0.7 | disabled buttons and fields |
| `App.scss:102` | every `canvas` on every page | width auto | the PDF page in the viewer, and any other canvas (screen share) |
| `App.scss:103` | every `canvas` | height auto | same |
| `App.scss:115` | sidebar tree below 768 px (`.documents-tree`) | max height 25 % of the screen | the cap from #79 |
| `App.scss:123` | every `.container-fluid` (Bootstrap's full-width box) | width = screen minus 100 px | with `margin: 0 50px` (line 121): the 50 px side margins on every page |
| `App.scss:156` | file list (`.filelist`) | no gap between rows | spacing of list rows |

### 2. Inline styles: 47 looks written inside the code of a screen

An inline style is written in the JavaScript of a screen (`style={{…}}`) instead of a
stylesheet. To change it, the screen's code must be edited, and a theme cannot reach it.

Page layout (where parts sit and how they scroll):

| File:line | Sets |
|---|---|
| `ui/src/App.jsx:42` | app frame: column, full height |
| `App.jsx:45` | content area: fills the rest, hides overflow |
| `pages/Documents/index.jsx:184` | Documents page: full height, column, no overflow, padding 25 px top / 20 px bottom |
| `Documents/index.jsx:185` | row of sidebar + content: fills the height |
| `Documents/index.jsx:186` | sidebar column: column, full height |
| `Documents/index.jsx:187` | sidebar top bar (user name, search): does not shrink |
| `Documents/index.jsx:192` | search box: does not shrink |
| `Documents/index.jsx:202` | sidebar tree box: fills the rest, scrolls |
| `Documents/index.jsx:206` | content column: column, full height |
| `Documents/index.jsx:207` | content box: fills the rest, scrolls |
| `pages/Documents/Folder.jsx:97` | folder top line: `marginLeft -12px` (cuts the back arrow box, see S1) |
| `pages/Documents/File.jsx:78` | viewer top line: `marginLeft -12px` (same) |
| `File.jsx:94` | viewer toolbar: empty spacer that pushes the download button right |
| `File.jsx:110` | PDF page box: 95 % height |
| `pages/Connect/index.jsx:31` | Connect page: centred, 15 % from the top |

Component details (spacing and sizes inside one part):

| File:line | Sets |
|---|---|
| `pages/Documents/FileList.jsx:183` | list: 1 em empty line above |
| `FileList.jsx:192` | list header cell: width from the column definition |
| `FileList.jsx:228` | list cell: width from the column definition, may shrink |
| `FileList.jsx:247`, `:251` | grid: 1 em empty line above folders and above documents |
| `File.jsx:89` | viewer: "Page n of m" side margins 10 px |
| `pages/Documents/Tree.jsx:60` | sidebar row: height 36 px, indent 36 px per level (indent computed from depth) |
| `pages/Documents/MoveDialog.jsx:50` | Move dialog row: indent per level (computed from depth) |
| `pages/Documents/FileIcon.jsx:35` | file icon: 0.5 em space after |
| `components/Spinner.jsx:7` | loading spinner position and size |
| `pages/Connect/index.jsx:38` | pairing code: letter spacing 10 px |
| `pages/Admin/UserList.jsx:117` | user rows: pointer cursor |
| `pages/Integrations/index.tsx:96` | integration rows: pointer cursor |
| `pages/Integrations/NewIntegrationModal.jsx:58`, `IntegrationModal.jsx:76` | help text: keeps line breaks |
| `NewIntegrationModal.jsx:189`, `IntegrationModal.jsx:211`, `pages/Admin/NewUserModal.jsx:98`, `UserProfileModal.jsx:93` | dialog footers: buttons in a row, 15 px apart |

Screen share (13, `pages/ScreenShare/index.jsx`): lines 587, 603, 615, 637, 647, 648, 651,
658, 664, 671, 672, 687, 697. They place the shared screen, the floating controls (side or
bottom, from a setting), the rotate buttons, the backdrop colour swatches and the custom
colour picker. Several values come from settings at run time (position, backdrop colour).

### 3. Twelve buttons ask for a style that does not exist

Bootstrap has `outline-primary`, `outline-secondary`, `outline-danger` and similar, but no
plain `outline`. These 12 get no border, no background and no hover, so they look like
plain text (#101 comments: Create Folder, Upload, Restore).

| File:line | Button |
|---|---|
| `pages/Documents/Folder.jsx:102` | Create Folder |
| `Folder.jsx:103` | Upload |
| `Folder.jsx:110` | Grid view switch |
| `Folder.jsx:113` | List view switch |
| `pages/Documents/ActionBar.jsx:70` | Rename |
| `ActionBar.jsx:72` | Move to… |
| `ActionBar.jsx:73` | Download |
| `ActionBar.jsx:75` | Move to Trash |
| `ActionBar.jsx:80` | Restore (next to Delete permanently, which has `outline-danger` and a red border) |
| `pages/Documents/index.jsx:189` | Search (magnifier) |
| `pages/Documents/NameTag.jsx:26` | breadcrumb: each folder above |
| `NameTag.jsx:35` | breadcrumb: the item on show |

L4 (#116) adds a thirteenth: the viewer's back arrow (`File.jsx`). S1 adds a fourteenth:
the Folders button (`pages/Documents/Sidebar.jsx`, `SidebarButton`), and moves the
breadcrumb, Create Folder, Upload and view switch buttons into plain boxes (no
`Navbar`); their `variant="outline"` is unchanged.

### 4. Colours written in several places

The colour scheme is in `ui/src/theme.scss` as nine build-time variables (it cannot be
switched while the page runs):

| Name | Value | Used in (file:line) |
|---|---|---|
| `$background1` | `rgb(33,37,41)` | page background variable (`App.scss:8`, `:10`), primary button text (`:24`), top navigation bar (`:72`), `code` (`:110`) |
| `$background2` | `#0f0f0f` | `html`/`body` (`App.scss:78`), dropdown hover (`:13`), button active text (`:32`, `:49`), disabled elements (`:87`), list header (`:162`), list row line (`:191`) |
| `$foreground1` | `#f8f7f6` | list header line and text (`App.scss:163`, `:166`), divider (`Documents.module.scss:28`) |
| `$foreground2` | `#e8e3d9` | Bootstrap borders (`App.scss:9`), button colours (`:18`–`:45`), disabled text (`:86`), list and grid metadata (`:200`, `:236`) |
| `$foreground3` | `#e4dbaf` | not used |
| `$action` | `#EE7B30` | accent orange: `code` (`App.scss:7`), dropdown active (`:14`), primary button hover and active (`:27`–`:33`), focused field (`:62`), sorted header (`:177`), selected sidebar folder (`Documents.module.scss:14`), drop highlight (`:38`, `:40`) |
| `$accept` | `#00e676` | not used |
| `$reject` | `#ff1744` | danger buttons (`App.scss:40`–`:50`), login error (`Login.module.scss:17`) |
| `$action-rgb` | `238, 123, 48` | only in comments (`App.scss:36`, `:53`) |

Colours written outside `theme.scss`:

| File:line | Colour | Used for |
|---|---|---|
| `ui/src/App.scss:139` | white at 10 % | sidebar row hover |
| `App.scss:190` | white at 10 % | list row hover |
| `App.scss:230` | white at 10 % | grid item hover |
| `pages/Documents/Documents.module.scss:40` | accent at 12 % | drop highlight (L2) |
| `pages/ScreenShare/index.jsx:134–137` | white, off-white, grey, black | backdrop presets |
| `ScreenShare/index.jsx:149` | `#808080` | default custom backdrop |
| `ScreenShare/index.jsx:560` | `#000` | shared screen background |
| `ScreenShare/index.jsx:643` | white 95 % / black 90 % | controls panel (light or dark) |
| `ScreenShare/index.jsx:666`, `:674` | `#0d6efd` (Bootstrap blue), `#666` | selected / other swatch border |

Bootstrap's own colours are mapped to these in `App.scss:5–58` (buttons, dropdown items,
borders), partly with `!important` (finding 1).

## Not style: behaviour items found on the way

- The download menu (react-bootstrap Dropdown) keeps Esc while its button has focus (L4).
- The list/grid choice resets after opening a document (#117).
- Sidebar folders cannot be dragged (#112).
- Found in S1: on a phone, the Integrations and Admin tables did not fit; resolved in S1
  (cards below 800 px, `.cardtable`).
