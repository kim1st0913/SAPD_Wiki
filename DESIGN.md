# SAPD Wiki Design Context

## Register

Product UI for a local security architecture relationship workspace.

## Layout System

- Use three-part workspaces when helpful: navigation tree, relationship table or matrix, detail or evidence area.
- Prefer dense tables, tree tables, split panes, matrix rows, and compact chips.
- Avoid nested cards. Use sections, panes, tables, and restrained borders.
- Every major area should support scanning and comparison before decoration.
- Web and App share one adaptive desktop density layer owned by `components/AdaptiveUiScale.js` and `adaptive-ui-scale.css`. It scales the complete application shell from the CSS viewport, never from display pixel density, so navigation, reading, graph, table, and report pages keep the same internal proportions.
- `1920×1080` is the 1:1 desktop baseline. Wider viewports scale fluidly in direct proportion to CSS viewport width rather than using resolution tiers: `2048px ≈ 1.07`, `2560px ≈ 1.33`, `3008px ≈ 1.57`, with a `1.60` extreme-width cap and a minimum `700px` logical-height fit. Viewports at or below `1280px` enter the shared compact layout without shrinking below `1.00`: collapse navigation, reflow panes, and use local table scrolling before reducing readable text. Page-level CSS must not add a second global scale or bypass the shared shell owner.
- Adaptive shell scaling does not authorize unconstrained reading lines or distorted data graphics. Existing article max-width, graph aspect ratio, pane scrolling, and business layout contracts remain in force.

## Native workspace in 0.5.0 · R3.1

- The R3.1 design approved on 2026-12-26 applies to the shared Web and desktop frontend. `components/AppShell.js` and `apple-shell.css` own the shell. `native-shell.css` sets the final typography, pane spacing, selection and transition tokens. Keep the existing local Phosphor subset and its license.
- The desktop sidebar spans 238–266 logical pixels and collapses to 78. Reserve 1280 logical pixels for the working area before docking the sidebar. Below 1518 logical pixels the same navigation opens in a drawer. Keep the 1280-pixel compact content breakpoint independent of docking. Closed navigation is inert. Escape closes the drawer and returns focus. Top-level navigation clears previous search and task context. One back button in the top bar follows the current task or tab history. Preserve the specific search, Issue or parent directory on return.
- The shared top bar uses 52 logical pixels and a 24 pixel page title on a normal desktop. Use the system font stack, a 16 pixel shell radius and the system reduced motion preference. Informational build labels belong in settings. Keep actionable license, MCP and error states reachable.
- The home title is `工作概览`. `components/P2ProductWorkspace.js`, `native-orbit.js` and `native-workspace.css` present the current knowledge counts, linked orbit, eight entries, project and Issue actions. The orbit uses the same destinations for click and keyboard activation. Keep each metric at its own business grain and retain the independent retry paths.
- Read projects through `getMaturitySummary`. Keep recent in-progress projects and recent updates separate. Missing or failed reads have independent states. The old local snapshot can supply explicitly labelled recent updates only when the summary capability is absent. Show Issue group counts before limiting each group to three rows. The workbench lists five recent Issues across groups. SQLite Issue timestamps use UTC and are formatted in the device time zone.
- Recent visits live in the current tab and require a matching explicit ID. Preserve the environment branch, standard framework and table, and slide context. Service links require the original service ID. Ambiguous candidates and display-name fallbacks stay plain. New or edited Issues use the focused editor with draft protection. Ordinary note browsing stays alongside its source.
- Preserve pane-local scroll and keyboard reachability. At narrow widths the stage sequence wraps into equal-width cells, slide thumbnails run horizontally and wide business tables scroll within their panes. Keep the search results pane as the owner of the saved scroll position. The compact navigation uses visible labels and 44 pixel child targets.

## Directories and reference tables in 0.5.0 · R4.2

The approved R4.2 changes build on the R3.1 shell. Keep the home screen, navigation, global search categories, assessment rules and shared scale. Use the current API responses in business views. Keep raw source and import metadata out of these views.

- `DirectoryWorkspace` connects existing tables to keyboard activation, search and the selected object. Keep one scroll owner per pane. Use the existing inspector area and bring focus back to the original trigger when it closes. When a group excludes the selected object, resolve any Issue draft before changing the group or clearing its inspector.
- `CapabilityDirectoryMaintenanceTable` displays code and hierarchy, name, definition and relationships. Keep matching ancestors visible and count direct hits only. A return from the mapping view restores the original ID, expanded branches, query, inspector and scroll position. A top-level visit starts fresh.
- `DirectoryGroups` and `DirectoryTables` use the existing business groupings. A scope's related services and a service group's own entries have different meanings. Preserve stable IDs and original field positions for Issue and favorite return. Presentation rows have no field coordinates. A saved field that has become a group label can temporarily restore its original column.
- `ReferenceTables` restores standard branches and the selected clause. Open the first branch on an initial visit without selecting an object. Collapse repeated text only while the same clause is readable alongside the inspector. Always offer the full text. Keep the matrix number and header visible during horizontal scrolling.
- The scoring start view reads the existing progress and waits for an explicit selection. Keep read-only projects, drafts and exported reports on their existing business paths.

## Shared controls and business views in 0.5.0 · R5.2

- Use the single top-bar return control. Show a short source and code when space permits. Keep the full name accessible in compact mode. A return restores the exact table, object, query, scroll position and focus when available. Use the matching history entry without pushing the destination again.
- `displayLabels.js` and `native-objects.css` share the seven service scope colors across tables, details, maps and assessment. Display the service code and name once. Keep the type and name of a module or measure distinct. Missing or ambiguous scope has a neutral treatment.
- `native-lifecycle.css` distinguishes AP and DT by blue and teal outlines. Keep AP activities, software modes, development tools, original clause references and the separate security table. DT places numbered scenarios, services and modules or measures in three adjacent stage-level cells. Only the policy matrix conveys a row-level relationship. Match the displayed mode definitions in stage search.
- `ReferenceTables` owns the floating group index, clause numbers and field switch. Preserve framework-specific tabs, merged cells, original field positions, search hits and table limits. Keep the IT/OT basemap and technical view in place. The environment tree remains operable alongside the map at 1100 pixels.
- `CapabilityNetwork` and `CapabilityNetworkLayout` draw an SVG graph from the selected capability or focus. Draw each shared object once. Route around node and label bounds. Use direct-neighbor focus for dense graphs, restore the full geometry on exit and return from expanded controls without losing the prior view. Keep the environment layout independent.
- For assessment, distinguish expansion from selection and verify a resume target against the current binding. Keep the capability radar on its own row above the four-dimension radar and coverage. Keep the customer report and the working draft separate.

## Visual Language

- Light, calm, enterprise workspace.
- Use an Apple shell direction on top of the restrained Morandi palette: bright tinted neutrals, macOS-like sidebar surfaces, clear iOS-blue selected states, and low-noise panels.
- Apple direction handoff is tracked in `docs/06-implementation/apple-color-direction-handoff-2026-05-29.md`; current formal frontend colors should follow that token path rather than the older warm Morandi baseline alone.
- The canonical demo workspace is `frontend/capability-browser/environment-object-apple-shell-demo.html` and can be viewed at `http://127.0.0.1:5173/environment-object-apple-shell-demo.html#color-system`. Future frontend color changes must check the `颜色系统` tab first and keep shell neutrals, selected states, tabs, status badges, relationship chips, table row colors, lifecycle tones, standard-framework colors, and graph semantic colors aligned with it. Future new page demos should be added to this workspace instead of creating a new standalone canonical demo route.
- Keep chroma low. Avoid pure blue, bright green, saturated orange, purple-blue gradients, and high-contrast candy colors in normal UI.
- Keep color semantic: selected, pending review, missing, warning, normal.
- Avoid one-note purple or blue gradients.
- Avoid large KPI cards unless they directly support data review.

## Typography

- Use system UI fonts for local reliability.
- Keep headings compact inside tool surfaces.
- Use weight and spacing for hierarchy instead of oversized hero text.
- Chinese labels should be concise and business-specific.

## Components

- Navigation: tree or nested list.
- Main relationship display: data table, tree table, matrix, or split table.
- Status: compact badges such as `待复核`, `待确认`, `待补充`, `不适用`.
- Relationship chips should use the shared Morandi roles in `styles.css` and the color demo: blue for security technical service, sage for security technology module, clay for security technical measure or missing state, lavender for focus/system, sand for standard/framework, blue-gray/slate for environment and weak structure.
- Relationship graph colors must prioritize semantic roles over hierarchy: current/focus nodes use muted lavender, technical uses muted blue, management uses sage, standards use sand. Pure hierarchy levels may use sand, clay, and slate, with clear lightness differences, but must not override semantic focus/view colors.
- Tabs, segmented controls, table headers, hover rows, active tree rows, and CSF / lifecycle color rows should reuse the demo roles instead of introducing one-off local colors.
- Keep raw source evidence off ordinary business pages. Retain source relationships in the backend and use authorized maintenance or dedicated provenance tools for inspection.
- Business `参考来源`: use the shared low-noise label + rounded reference box pattern. It may appear inside business tables only when the value is a user-readable business reference, not a raw provenance field.
- Filters: search and simple controls, not heavy dashboard filter bars.
- User-facing naming: use `Issue` for individual review/comment/problem records and related actions; the list surface is named `ISSUE清单` per the product owner's terminology. Do not label this workflow as `批注` in new UI copy; keep `批注` only when quoting older historical records or legacy code identifiers.

## Frontend Display Governance

- The global frontend design baseline is `docs/06-implementation/frontend-global-design-baseline-2026-05-30.md`; new and existing pages must converge to it by default.
- Current frontend display categories and text / table / character rules are governed by `docs/06-implementation/frontend-display-design-principles-2026-05-30.md`.
- Future frontend work must first identify the affected display category, then follow the corresponding typography, table, tab, chip, graph, empty-state, and field-boundary rules.
- If the user says "按全局设计基线", "像 Apple demo 一样", or "这个页面不统一", Codex must apply the baseline without requiring a long prompt from the user.
- Do not apply broad visual overrides across tables, tabs, directories, and graphs unless the governing document explicitly defines a shared rule.
- New display categories must update the governance document before implementation.
- Current baseline explicitly treats tabs as navigation-only, relationship chips as cell-contained business objects, lifecycle stage tabs as protected controls, and semantic object colors as cross-page invariants.
- Multi-tab layouts must choose width behavior by type: view-switch tabs are content-sized, sequence tabs such as LC-AP / LC-DT are measured equal-width, and statistics stay outside tabs.
- Relationship matrix chips are static relationship labels by default; they must not inherit parent-row navigation unless an explicit business destination exists.
- Business `参考来源` display is part of the global baseline: label `参考来源` above a subtle rounded reference box; do not render it as plain text, strong chips, buttons, badges, or raw source evidence.

## Field Boundary Rules

Primary UI must not display raw source fields such as `sheet`, `row`, `column`, `raw_value`, `source_file`, `import_id`, `source_id`, `generated_at`, `debug`, `raw`, or `metadata`.

The approved R3.1 design removes raw evidence and build metadata from normal business views. Preserve legitimate business references, standard text, assessment evidence, user actions and exact return targets.

## R3.1 detail and assessment layouts

- `native-inspection.css` keeps detail panes below the local toolbar. At 1280 and wider show the service or standard alongside the results. Narrower windows replace the list with a detail view and provide a close action. Retain the explicit object, tab and original branch on return.
- Start the capability tree at 276 logical pixels, resizable from 260 to 520. Keep the code, title and level distinct. Preserve L4 activity rows when available. The management view keeps the four business columns visible.
- `native-assessment.css` presents the project list and the template/import manager as separate full-width views. Fixed examples and archived originals remain read-only. Trials use a separate copy. Scoring, report status and template ownership come from the existing workflow.

## Current Frontend Architecture

- Static HTML, CSS, and vanilla JavaScript.
- `dataClient.js` owns declared package and `/api/v1/*` reads and writes, including user state and independent summaries.
- `viewModels.js` converts exported data into UI-safe projections.
- Components render only ViewModel fields.
- Do not introduce React, Vue, or complex state management in the current MVP.
