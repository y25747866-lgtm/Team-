# NexoraOS Team OS — Delivery Outcomes

## 1. Secure authentication, CEO-only administration and role-scoped access — In progress

- Implement real authentication, secure password handling only if passwords are used, proper session management, server-side validation and secure employee onboarding; do not create fake credentials or expose employee passwords.
- The Founder/CEO has one exclusive Super Administrator account and is the only user with central administration access. The CEO alone can create, suspend, reactivate or remove employee accounts; create, modify or revoke manager permissions; change roles and access permissions; change attendance schedules, check-in windows, working hours, weekly holidays, company policies and leave settings; configure authentication/security, integrations, notifications and system-wide settings; access complete company records, all reports and audit history; export reports; and transfer or revoke administrative access.
- Provide a separate protected `/ceo-control` route. Only the verified CEO account can access it. Require secure authentication and additional verification for sensitive actions. Do not expose it or its data in employee/manager navigation. Enforce authorization on the server and prevent direct URL/API access by unauthorized users. Record each sensitive administrative action in audit history.
- Managers have operational permissions only: assign tasks, review employee work, monitor team attendance, approve routine submissions, manage daily operations and prepare reports. Managers cannot access CEO-only settings, change account ownership, grant administrative privileges, change company-wide working policies or system security, delete audit records, reset the CEO account or override CEO decisions. A manager cannot approve their own work.
- Employees access only their own workspace and cannot see other employees’ private attendance or performance, administration settings, schedules, permissions or accounts, and cannot delete company records or change system configuration.
- Use Supabase Auth for the existing connected project. Grant CEO authority only to the exact normalized email `yeshteam2.0@gmail.com` when the existing Supabase Auth record confirms its email is verified. Never promote the first person who signs in, infer verification, or manually mark an email verified. Fail closed if the exact CEO identity is absent or unverified. Keep service-role credentials out of all browser/client code.
- Inspect the exact project’s existing schema, Auth state and RLS policies before any migration. Enforce authorization in server procedures and Postgres RLS; preserve existing data and policies and make only necessary additive changes. Do not apply the legacy MySQL migrations to Supabase or replace the app’s existing Supabase connection.

## 2. Configurable attendance, work schedule and compliance gate — In progress

- Use Bangladesh local time (`Asia/Dhaka`). CEO-configurable proposed schedule: regular workdays, check-in opens 1:45 PM, closes 2:00 PM, work 2:00 PM–6:00 PM; Friday proposed half-day 2:00 PM–4:00 PM; Sunday weekly holiday with no attendance required. Schedules remain configurable by the CEO.
- Employee attendance flow: dashboard shows today’s check-in window and remaining-time countdown; employee checks in; system records actual server timestamp; employee submits daily work plan; employee works assigned tasks; submits end-of-day report; checks out.
- Attendance statuses: Not Checked In, Checked In, Late, Checked Out, Missing Check-out, Approved Leave and Weekly Holiday.
- Late check-in records actual time, requests an explanation, notifies the manager and does not block access to work. Missing check-in is recorded as Not Checked In, notifies manager and allows manager review. Never fabricate attendance records or timestamps.
- Employees may check in/out, submit a daily work plan and end-of-day report, and see only their own records. Managers can monitor all employee attendance. The CEO can review/export attendance.
- The proposed 2:00 PM–6:00 PM schedule, Friday half-day, Sunday holiday and 20-day annual leave setting remain inactive draft settings until applicable Bangladesh legal review is completed and the CEO formally approves activation. Supplied dates of birth may indicate employees are under 18; working hours, permitted duties, school commitments and employment arrangements must be reviewed under applicable Bangladesh law before activation. Do not assume the schedule is legally approved.
- Do not introduce GPS tracking, hidden surveillance, screenshots or keystroke monitoring.

## 3. Daily tasks, assignment acknowledgement and submission review — In progress

- Manager can create tasks with title, detailed instructions, assigned employee, priority, assignment date, start date, deadline date and time, expected result, acceptance criteria, attachments and reference links.
- Task statuses are Not Started, In Progress, Blocked, Submitted, Needs Changes and Approved.
- Employees acknowledge receipt and understanding of each assignment. Acknowledgement is not a legal signature and does not mean work is complete. Employees can update progress, report blockers and submit completed work with files, links, screenshots where appropriate, and completion notes.
- Manager reviews submissions and either approves them or requests changes, with explanation. Managers may approve routine tasks but cannot approve their own work. CEO can monitor and approve important work.
- Record assignment, deadline modification, acknowledgement, submission, review, approval and correction actions in activity/audit history with responsible user, timestamp and action. Historical records must not be silently modified.

## 4. Daily work reports, dashboards and team visibility — In progress

- Every employee has a daily reporting section with required fields: (1) What work did you complete today? (2) What are you currently working on? (3) What remains unfinished? (4) Why is any assigned work unfinished? (5) What problems did you encounter? (6) What will you work on next? (7) Links or files showing completed work.
- Manager can review all three employees’ reports; CEO can review reports from one dashboard. Daily and weekly reports cover attendance, completed tasks, unfinished tasks, missed deadlines, blockers, manager activity and work submission history.
- CEO dashboard displays total employees; employees checked in today; late check-ins; employees who have not checked in; employees on approved leave; tasks assigned today; tasks in progress; completed tasks; overdue tasks; tasks awaiting approval; blocked tasks; daily report completion; and a manager activity feed.
- Separate Operations Manager dashboard includes employee attendance, daily task distribution, task deadlines, pending submissions, blocked assignments, employee reports, weekly progress and leave requests. Manager can manage routine operations without CEO approval for every small task; important decisions remain with CEO.
- Employee dashboard displays that employee’s attendance, assignments, daily plan/report, status/progress and own leave requests without exposing other employees’ private attendance/performance information.
- Provide performance reports and PDF and CSV export options. Export only records the authorized role may access.

## 5. Leave requests and policy controls — In progress

- Company leave settings include Sunday weekly holiday, Friday half-day and proposed annual leave of 20 days. The 20-day policy remains draft until legally reviewed and formally approved.
- Employee can request leave, select dates, provide an optional reason and provide a handover note. Employee can see their own request/status only.
- Manager can review leave requests and approve/reject with an explanation or escalate important requests to CEO. CEO retains final authority over company-wide leave settings and important escalations.
- Company approval procedures do not override statutory leave rights. Approved leave is reflected in authorized attendance/dashboard/report views. Log approvals and decisions without silently changing history.

## 6. Company announcements and manual WhatsApp copy — In progress

- Internal announcements section supports company announcements, task updates, deadline reminders and important notices.
- Provide a working COPY WHATSAPP UPDATE button that copies a formatted announcement for the manager to manually share in the NexoraOS WhatsApp group. WhatsApp integration is not required for the initial MVP; do not auto-send messages.

## 7. CEO team administration, settings, work schedule and audit history — In progress

- CEO can securely create/manage employee accounts and manager permissions, set employee roles/access, configure schedule/check-in windows/working hours/weekly holidays, modify company policies and leave settings, configure system security/authentication, integrations/notifications and system-wide settings, and access complete company-wide records.
- Manager may manage daily task/operations and reports but cannot edit CEO-controlled policies, permissions, system settings or audit history. Employee cannot access administration, alter schedules/permissions/accounts, view other employees’ private records or delete records.
- Activity/audit history records employee check-in/check-out, task assignment, deadline modification, task submission, task approval, leave approval, schedule changes and permission changes. Every entry has responsible user, timestamp and action. Historical entries cannot be silently modified or deleted through the application.
- CEO can view complete audit history and all company reports; managers can see permitted operational activity; employees cannot access company-wide audit information.

## 8. Responsive professional interface and required routes — In progress

- Deliver a premium internal SaaS interface using dark design: background `#080A0C`, main panels `#111318`, elevated surfaces `#1A1D24`, primary text `#F0F2F5`, secondary text `#6B7280`, borders `#303640`; no green/mint interface chrome or green focus rings; use neutral white/gray interactions and restrained blue for important primary actions.
- The website works on Android phones and is responsive on desktop, with clean navigation, readable typography, no excessive gradients and no oversized cards. Preserve the NexoraOS logo if supplied; if none is supplied, use a simple original wordmark/mark.
- Provide pages/routes for: Secure Login; CEO Dashboard; Operations Manager Dashboard; Employee Dashboard; Attendance; Work Schedule; Task Management; Task Details; Daily Work Report; Leave Management; Announcements; Team Management; Performance Reports; Settings; Activity and Audit Log; and the private CEO-only `/ceo-control` panel.
- All buttons, forms, filters and actions must work. Do not label a feature complete unless it is implemented and verified. Unknown routes resolve to a not-found state.

## 9. Supabase-backed durable records and operational setup — In progress

- Use the already configured Supabase project at `pjjksicwcunnxbrvhuot.supabase.co` for Supabase Auth and persistent records. Inspect its existing tables, Auth state and RLS policies first; apply only deterministic, additive PostgreSQL migrations and RLS changes after the exact project identity is verified. Preserve existing data/policies. Do not create a duplicate Supabase project, replace the existing app connection, or apply the legacy Drizzle/MySQL migrations to Supabase.
- Use server-side authorization plus database-backed RLS for protected records. Use verified Supabase Auth JWTs and role checks for every request. Do not put a service-role key in frontend code or browser output; configure any required server-only credential through protected settings. Do not seed fake employees, credentials, attendance, reports or historical actions.
- Explain any remaining external configuration, credential/identity mapping or setup steps without inventing secrets. Keep database credentials in protected server configuration and never provide database administrator credentials to employees.

## 10. GitHub source, production hosting and end-to-end verification — In progress

- Create and connect a GitHub repository named `team`, push the complete working website source code, and deploy the application using a suitable host connected to the existing Supabase project. Keep all private environment variables in protected hosting configuration; never expose a Supabase service-role key in frontend code.
- Configure the production URL and the Supabase Auth redirect URLs for the deployed site. Do not claim the redirect configuration is complete until the production URL is known and the correct Supabase project settings are confirmed.
- Test the deployed website on Android/desktop and test authentication, verified CEO access and CEO controls, manager permissions, employee self-only access, attendance and task workflows. Do not fabricate accounts or records; test controlled identities only when available and authorized. Fix observed deployment errors before reporting completion.
- Return the GitHub repository URL, live website URL, deployment status, Supabase connection status and evidence-based test results for CEO, manager and employee roles. Do not report a live URL or successful test that has not been confirmed.
