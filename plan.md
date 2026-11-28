# NexoraOS Team OS — Implementation Plan

## Product approach

Build a private, responsive team-operations application on the initialized React + Express + tRPC stack, using the already configured Supabase project at `pjjksicwcunnxbrvhuot.supabase.co` for application authentication and data. Do not use Manus OAuth or the separate managed MySQL database as the Team identity/data source, create another Supabase project, or replace the existing app connection. Before any database inspection or write, confirm the authorized Supabase administration connection resolves to this exact project; preserve all existing data and policies and make only additive schema/policy changes.

Use Supabase Auth sessions and validated access tokens. Assign CEO authority only to the exact normalized email `yeshteam2.0@gmail.com` when Supabase Auth confirms that account’s email is verified. Never grant authority to the first user, infer verification, or manually mark an email verified. Employees remain limited to their own workspace and records; managers get routine operational permissions only; `/ceo-control` is CEO-only. Enforce these boundaries in server procedures and PostgreSQL RLS, not just the interface. A service-role credential, if a privileged server workflow proves necessary, must remain server-only and never enter a browser bundle.

Implement the working application flows for attendance, tasks/submissions/review, seven-prompt daily reports, leave, announcements, team settings, dashboards, reports/exports and append-only audit history. Use server-generated timestamps and `Asia/Dhaka` dates. Keep the proposed work hours, Friday half-day, Sunday holiday and 20-day annual-leave allowance as draft settings until the CEO records that applicable Bangladesh-law review is complete; do not present company approval as overriding statutory leave rights. Do not introduce GPS, hidden surveillance, screenshots or keystroke monitoring.

## Implementation and service design

- First inspect the exact existing Supabase project’s tables, columns, constraints, Auth state and RLS policies. Do not assume table names, overwrite existing policies, apply the existing MySQL migrations to Supabase, or make any schema changes until project identity and current state are verified. Put only necessary additive PostgreSQL migrations in `supabase/migrations/`.
- Link application profiles to Supabase Auth identities using the existing schema where possible. Keep role assignment locked behind CEO-only server authorization and matching RLS policies. For application queries, use the signed-in user’s Supabase JWT so RLS remains effective; do not expose a service-role key to the client. Use Supabase Storage for private evidence only after inspecting current buckets and access rules.
- Keep a service/data layer for validation, role checks, task ownership, workflow transitions, time-zone logic and audit writes. CEO-only operations cover accounts/roles, schedules and leave-policy configuration, system controls, reports/exports and `/ceo-control`. Managers may distribute tasks, review employee work, handle routine operations and escalate leave, but may not edit system settings, grant roles, approve their own work or alter audit history. Employees may read/change only their own workspace records.
- Retain typed tRPC procedures for application workflows, adapt authentication/session resolution to Supabase Auth, and require both server-side authorization and RLS for protected data. CEO identity and legal approval fail closed if the exact verified identity or required review is absent.
- Keep mobile-friendly routes: `/login`, `/`, `/attendance`, `/schedule`, `/tasks`, `/tasks/:id`, `/reports/daily`, `/leave`, `/announcements`, `/team`, `/performance`, `/settings`, `/activity` and protected `/ceo-control`. Filter navigation by role while retaining server-side route/API protection.
- Attendance records actual server times, applies configured Dhaka-local windows, requests a late explanation without blocking work, and preserves manager review for missing attendance. Respect approved leave and Sunday weekly holiday. The Friday half-day stays draft until legal review and CEO activation.
- Task lifecycle includes assignment details, acknowledgement (not a signature or proof of completion), progress/blocker states, evidence/links/notes, submission, review, approval and requested changes. Daily reports contain all seven required prompts. Leave supports date ranges, optional reason and handover, manager explanation and CEO escalation. Announcements support a manual copy-to-clipboard WhatsApp update only.
- Reports cover attendance, completed/unfinished work, deadlines, blockers, manager activity and submission history. Offer CSV downloads and print-friendly PDF saving. Audit history records actor, server time and action and is append-only through application permissions.

## Project structure

- `client/src/App.tsx`, `client/src/pages/`, `client/src/components/`: route registration, role-aware workspaces, reusable tables/forms/dialogs and page flows.
- `client/src/index.css` and `client/index.html`: NexoraOS visual system, responsive behavior and global metadata.
- `server/_core/`: Supabase Auth token/session validation, request context and server startup; remove the old Manus OAuth identity assumption from Team login.
- `server/routers/` (or feature router modules composed in `server/routers.ts`): typed tRPC operations separated by auth, attendance, tasks, reports, leave, announcements, team, settings and audit concerns.
- `server/services/`, `server/supabase.ts` and `server/db.ts`: user-scoped Supabase clients, role-scoped data access, validation, workflow policy, transactional/RPC operations and audit helpers.
- `supabase/migrations/`: reviewed, additive PostgreSQL schema and RLS changes; existing Drizzle/MySQL migrations remain legacy and are not applied to the user’s Supabase project.
- `public/manus-routes.json`: synchronized application page-route manifest.
- Root `plan.md` and `TODO.md`: implementation decisions and outcome tracking.

## Design direction

- **Design movement:** Restrained dark enterprise console: quiet precision and high information clarity rather than a marketing-site aesthetic.
- **Core principles:** role-aware by default; compact, scannable operational data; clear workflow states; mobile actions remain reachable without sacrificing desktop density.
- **Color philosophy:** Use the requested near-black `#080A0C`, panel `#111318`, elevated `#1A1D24`, text `#F0F2F5`, secondary `#6B7280`, border `#303640`; reserve restrained blue for primary actions. No green/mint chrome or green focus ring.
- **Layout paradigm:** Persistent desktop navigation with a narrow editorial content column for actions and a wide data workspace; collapse navigation to a phone-friendly drawer and stack only where necessary.
- **Signature elements:** Fine neutral dividers; compact status chips with text labels; a thin blue action marker for the primary/current workflow.
- **Interaction philosophy:** Every state-changing action confirms its outcome and preserves an explanation/audit trail where relevant; disabled policy-gated actions explain the required step.
- **Animation:** Minimal 120–180 ms transitions for drawers, tabs and status feedback; honor reduced motion; no ambient animation.
- **Typography system:** Inter (or system sans fallback) for UI and data; compact semibold page titles, readable regular body text and tabular numerals for timestamps and counts.
- **Brand essence:** “The operating desk for a small, accountable team.” Precise, calm, dependable.
- **Brand voice:** Direct and procedural. Examples: “Check-in opens at 1:45 PM Dhaka time.” “This schedule stays inactive until legal review is recorded.”
- **Wordmark & logo:** Text wordmark “NEXORAOS” paired with a small three-line orbital/stack mark, drawn in CSS/SVG; no supplied logo asset is present in the brief.
- **Signature brand color:** Cool slate-blue `#6EA8FE`, used sparingly for primary actions and active navigation.

## Scope and constraints

The existing codebase is a working MVP on Manus OAuth and managed MySQL; that backend is legacy for this request and has not yet been converted. The app’s configured Supabase URL host is `pjjksicwcunnxbrvhuot.supabase.co`, while the currently authorized Supabase MCP account lists only `zprgfzoxlgaxbnnjvvir` and denies access to the app’s project reference. Do not inspect or modify that unrelated project, or switch the app’s existing connection. The target project’s schema, RLS policies, Auth users and CEO verification state remain uninspected. Email auto-confirm is disabled, so no email may be treated as verified without Supabase Auth evidence. Do not seed fake users, credentials, attendance, reports or historical actions. Production readiness requires exact-project access, secure runtime configuration, production Auth redirect configuration and verified role/workflow tests.
