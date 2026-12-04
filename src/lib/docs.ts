export interface DocBlock {
  heading?: string;
  paragraphs?: string[];
  bullets?: string[];
  note?: string;
}

export interface DocSection {
  slug: string;
  title: string;
  summary: string;
  blocks: DocBlock[];
}

export const DOC_SECTIONS: DocSection[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    summary: "Create your account, set a passcode and understand the Free plan and trial.",
    blocks: [
      {
        paragraphs: [
          "Open PaceUp and choose Create an account. The first screen explains what the platform does. The second screen asks you to accept the terms, privacy notice, security practices, billing and refund policy. Every box is required before you can register with email or Google.",
          "The Free plan gives you 2 projects with up to 3 members each, 20 MB of file storage and 20 AI assists per month — permanently, with no card. A new device also gets a one-time 7-day trial that allows a 3rd project creation. When the trial ends you keep the Free plan; paid plans add more projects, storage and project chat.",
        ],
      },
      {
        heading: "Set your 5-digit passcode",
        paragraphs: [
          "After your first sign-in you choose a 5-digit passcode on a numeric keypad, then confirm it. You also pick which areas it protects: the app itself, billing, tasks and projects. Use Select all or Unselect all when you want one choice for everything.",
          "The passcode prompt appears before the clock and the app on every fresh open, and again for each protected area after its 15-minute unlock expires. It is stored as a hash on the server. You can change it or change its scopes any time in Settings → Security.",
        ],
      },
      {
        heading: "Complete onboarding",
        paragraphs: [
          "Tell PaceUp your name, time zone, profession and skills. This shapes your profile and portfolio. You can change every field later in Settings.",
        ],
      },
    ],
  },
  {
    slug: "console",
    title: "Console overview",
    summary: "Your home screen: projects, tasks, plans, storage and resume.",
    blocks: [
      {
        paragraphs: [
          "The Console is the home screen that summarises active projects, assigned tasks, upcoming dates, plan usage and storage. It is the same for every member.",
          "The Console refreshes live while it is open, so changes made by teammates appear without a manual reload.",
        ],
      },
      {
        heading: "Pick up where you left off",
        paragraphs: [
          "PaceUp remembers the last app page you visited — including the tab you had selected — and reopens it the next time you sign in on the same device. The remembered location is dropped after 7 days or when you visit the Console directly.",
          "This resume only restores the page, not unsaved text, scroll position or an open dialog.",
        ],
      },
      {
        heading: "What the Console shows",
        bullets: [
          "Your projects with progress, open tasks and overdue counts.",
          "Tasks waiting for you to submit or review.",
          "Plan name, member and storage usage, and the next renewal date.",
          "Notifications that need a decision, such as invitations or billing reminders.",
        ],
      },
    ],
  },
  {
    slug: "projects",
    title: "Projects, phases and tasks",
    summary: "How the planning hierarchy works and how work becomes approved.",
    blocks: [
      {
        paragraphs: [
          "A project contains phases, each phase contains batches, and each batch contains tasks. This phase → batch → task rhythm keeps large projects readable. You can rename both levels with a hierarchy preset when a different vocabulary fits better.",
          "Every task has an owner, a due date, acceptance criteria and a reviewer. Work moves from backlog to ready, in progress, submitted, changes requested and finally approved. A task is only complete after a reviewer approves it.",
        ],
      },
      {
        heading: "Create your first project",
        paragraphs: [
          "Choose Projects → New project. Give it a title, dates, category, priority and time zone. Add objectives, deliverables, success criteria and risks so the team knows what done looks like.",
          "Draft projects can be edited freely. Activation confirms the dates and starts the schedule; after that, shrinking the project window is blocked while tasks fall outside the new dates.",
        ],
      },
      {
        heading: "Templates and methodologies",
        paragraphs: [
          "PaceUp supports Waterfall, Spiral, Agile, Kanban and Hybrid. Switching methodology changes labels and suggested workflow, not your data. Agile and Kanban allow parallel phases; Kanban also allows parallel batches.",
        ],
      },
      {
        heading: "Project-level protection",
        paragraphs: [
          "Owners and managers can add a separate 5-digit passcode to a project from its settings. Anyone with membership still sees the project card, but the contents stay locked until the project passcode is entered. Removing the project passcode unlocks it for every member again.",
        ],
      },
    ],
  },
  {
    slug: "tasks-and-review",
    title: "Tasks, review and approval",
    summary: "Move work through the board and keep approvals honest.",
    blocks: [
      {
        paragraphs: [
          "The My tasks page collects everything assigned to you across projects. Each task shows its project, phase and batch, due date, priority and the next action. Contributors move work to In progress, then submit it for review with a note and any files.",
          "Reviewers see submissions in their queue. Approving closes the task and records who approved it and when. Requesting changes returns the task to the contributor with the reason kept in the history. Nobody can approve their own submission.",
        ],
      },
      {
        heading: "Offline task changes",
        paragraphs: [
          "Status changes, comments and checklist ticks made while offline are saved on the device and shown immediately in the interface. They upload automatically when the connection returns, or from Settings → Offline with Upload now. If the server rejects a queued change — for example because your role changed — it stays queued and is reported as failed.",
        ],
      },
      {
        heading: "Task details",
        bullets: [
          "Checklist items with individual owners and due dates.",
          "Comments with author and timestamp, visible to everyone on the project.",
          "Attachments using the project's storage allowance.",
          "Dependencies between tasks, shown on the Gantt timeline where the plan allows it.",
          "A full activity trail of status changes and approvals.",
        ],
      },
    ],
  },
  {
    slug: "calendar",
    title: "Calendar and timeline",
    summary: "Month, week and timeline views of real task dates.",
    blocks: [
      {
        paragraphs: [
          "Calendar shows project work by due date in month, week and agenda views. Use it to spot overloaded days and overlapping phases before they become late work.",
          "The Gantt timeline adds bars for phases and tasks, dependency arrows and drag-free date review. It is available on paid plans that include Gantt, and the lock screen explains which plan unlocks it when yours does not.",
        ],
      },
      {
        note: "Dates are stored per project time zone and validated on the server. The calendar renders in the browser's local time, so a project that spans time zones can show a task on a different calendar day than its stored date.",
      },
    ],
  },
  {
    slug: "files-and-storage",
    title: "Files and storage",
    summary: "Uploads, downloads, visibility and how storage is counted.",
    blocks: [
      {
        paragraphs: [
          "Upload files from a project's Files section or from Files & storage. Every upload belongs to a project, carries a visibility setting and counts against the storage allowance of the account that owns the project. Files are stored through the server — Cloudflare R2 in production, or the local disk driver in development — and downloads are authorization-checked on every request.",
          "Uploads and downloads are recorded in your Activity log. Deleting a file removes it from the project and from storage accounting.",
          "The upload dialog accepts drag and drop as well as the file browser, shows a real percentage while the file streams to the server, then confirms when processing finishes. Downloading a file also shows progress when the server reports its size.",
        ],
      },
      {
        heading: "Buying more storage",
        paragraphs: [
          "Storage is sold as a package from Billing and can be added to any paid plan without changing the plan itself. The billing screen shows the capacity, the monthly or annual price and the exact total including the provider fee before you pay.",
          "The Free plan includes 20 MB of storage. A paid organization can also configure extra storage as part of its org plan.",
        ],
      },
    ],
  },
  {
    slug: "messages-discussion",
    title: "Messages, chat and discussion",
    summary: "Project chat, the floating chat dock and longer discussions.",
    blocks: [
      {
        paragraphs: [
          "Project chat keeps short working messages next to the plan. The chat dock stays available while you move between pages so you can answer without leaving what you are doing. Presence dots show who is currently online.",
          "Discussion threads hold longer topics with replies, so decisions do not get lost in chat. Both surfaces refresh by polling plus server signals; they are not a guaranteed-delivery message bus, and there are no read receipts.",
          "Chat messages carry a timestamp and a day separator. Switch between oldest-first and newest-first, filter by text or author, reply, edit or delete your own message, add an emoji reaction, or copy a message with a link to its exact position. Edited messages are marked as edited.",
        ],
      },
      {
        note: "Project messaging is a paid feature. Trial accounts can read existing messages but cannot send new ones.",
      },
    ],
  },
  {
    slug: "teams",
    title: "Teams, sub-teams and the org chart",
    summary: "Group people inside a project and see the structure.",
    blocks: [
      {
        paragraphs: [
          "A project can be split into sub-teams, each with its own lead and members. Sub-teams nest up to three levels. Team leads assign work inside their team and can recommend the team on its portfolio.",
          "Projects on plans that include the org chart show a tree of the organization, projects and teams, so you can see who reports into which part of the work.",
        ],
      },
      {
        heading: "Assistants",
        paragraphs: [
          "Assistants are helper accounts with scoped grants inside a project. A grant is evaluated at request time, so revoking it takes effect immediately. An assistant can only do what its grant allows, and it never gains powers beyond that grant.",
        ],
      },
    ],
  },
  {
    slug: "ai-assistant",
    title: "AI assistant",
    summary: "What the assistant can do, and the limits that keep it advisory.",
    blocks: [
      {
        paragraphs: [
          "The AI assistant offers drafting help across the app: project briefs, task breakdowns, risk lists, meeting summaries, description rewrites and similar work. Every result is a suggestion you must read and apply yourself.",
          "AI output is never applied automatically. No review decision, suspension, removal or discipline can be triggered by an AI assessment. That rule is enforced in the product, not just in the copy.",
        ],
      },
      {
        heading: "Quotas and configuration",
        paragraphs: [
          "Each plan includes a monthly allowance of AI requests; the Console and Billing show how much you have used. When the server has no model key configured, the assistant says so honestly instead of inventing an answer.",
        ],
      },
    ],
  },
  {
    slug: "offline-and-sync",
    title: "Offline use and syncing",
    summary: "What works without a connection, what is saved, and what uploads later.",
    blocks: [
      {
        paragraphs: [
          "PaceUp can download app pages to this device with Sync from cloud in Settings → Offline. Downloaded pages stay readable when the connection drops. The service worker, active in production builds, also precaches the offline clock page that appears when a page cannot be reached.",
          "While offline you can change task status, add task comments and tick checklist items. These changes are queued on the device and appear immediately. When you reconnect, PaceUp uploads them and tells you how many were sent; anything the server rejects stays queued and is reported.",
        ],
      },
      {
        heading: "Automatic or manual",
        paragraphs: [
          "Two switches control behaviour. Auto-download refreshes downloaded pages in the background when they are older than 12 hours. Auto-upload sends queued changes as soon as the connection returns. Turn either off to work only when you press the button yourself. Reconnection notices appear either way so nothing uploads invisibly.",
        ],
      },
      {
        heading: "What is not available offline",
        bullets: [
          "Payments, checkouts and refunds always need a live connection.",
          "Uploads, AI requests and invitations cannot be queued; they fail and can be retried when online.",
          "Passcode verification needs the server, so a locked area cannot be opened offline.",
          "Pages you have not downloaded, and data changed elsewhere after your last sync, are not on the device.",
        ],
      },
      {
        note: "Downloaded pages are unencrypted copies of the app's HTML in browser storage. Anyone with access to the device profile can read them. Clearing site data, or using Clear downloads, removes them.",
      },
    ],
  },
  {
    slug: "invite-people",
    title: "Invite people and join with a code",
    summary: "Email invitations, QR links, short codes and the rules for each.",
    blocks: [
      {
        paragraphs: [
          "Project owners and managers invite members from the project Members page by email. The invited person must already have a PaceUp account or create one.",
          "You can also enable QR or short-code joining. If someone cannot scan a QR code, give them the 8-character code shown next to it. Codes expire and can be rotated at any time; rotating one invalidates every printed copy.",
        ],
      },
      {
        heading: "Team leader duties",
        bullets: [
          "Break the phase into batches and assign clear owners.",
          "Review submitted work against the acceptance criteria; do not approve unverified work.",
          "Keep task dates realistic and record why a deadline moved.",
          "Escalate blockers early through the project discussion instead of silently changing scope.",
          "Respect the headcount limits of your team and never share access outside the project.",
        ],
      },
      {
        heading: "Who can invite",
        paragraphs: [
          "On personal plans, the project owner and managers can invite. Organization members cannot invite other members; only organization admins and supervisors can add people, by QR code or generated code.",
        ],
      },
    ],
  },
  {
    slug: "portfolios",
    title: "Portfolios and recommendations",
    summary: "Personal, team and organization portfolios, plus how recommendations and access history work.",
    blocks: [
      {
        paragraphs: [
          "A portfolio turns finished work into proof. Every account has a personal portfolio that lists active and completed projects. Paid plans can also publish a team portfolio, and organization owners or admins can publish an organization portfolio.",
          "Create a share link from Portfolio → New share link. The full link is shown once and stored hashed; revoke it any time. You choose whether a PaceUp sign-in is required, whether contact details appear, and — for personal portfolios — which projects to hide.",
        ],
      },
      {
        heading: "What each portfolio shows",
        bullets: [
          "Personal: your bio, skills, projects and recommendations. You can include access history with reasons.",
          "Team: the team name, description, lead, members and the team's project. Useful when pitching for work.",
          "Organization: company name, active member count, members and public projects across the organization.",
        ],
      },
      {
        heading: "Recommendations",
        paragraphs: [
          "People who share a project with you can recommend your work from your profile. Organization owners, admins and supervisors can recommend any member of their organization. Recommendations are posted by a real person with a message of at least 20 characters; PaceUp never writes them for you.",
          "Only project owners, managers and leads can recommend a team, and team recommendations appear on that team's portfolio.",
        ],
      },
      {
        heading: "Access history and reasons",
        paragraphs: [
          "When someone is suspended or removed from a project, team or organization, the person who made the change must select at least one reason and write an explanation. The member sees that reason and it is kept on their account.",
          "Their past work stays in their historical records, but removed members lose access to the project immediately and only regain it if they are invited again. Access history appears on the portfolio only when the portfolio owner enables it. AI is never involved in these decisions.",
        ],
      },
    ],
  },
  {
    slug: "notifications",
    title: "Notifications",
    summary: "In-app, email and browser channels — and what each costs.",
    blocks: [
      {
        paragraphs: [
          "Every account gets in-app pop-ups and a notification page. Essential email notifications are free. Project activity email notifications and optional browser push are paid benefits.",
          "PaceUp no longer uses SMS. Phone numbers are optional profile fields.",
        ],
      },
    ],
  },
  {
    slug: "security",
    title: "Security and the passcode",
    summary: "How the 5-digit passcode, sessions and protected areas work.",
    blocks: [
      {
        paragraphs: [
          "Your account password protects the session. The 5-digit passcode is a second, faster lock for the app on this device. Both are required to reach protected areas: sign in first, then unlock with the passcode.",
          "A correct passcode issues a 15-minute signed ticket. When it expires the prompt returns. The passcode and its scopes are managed in Settings → Security; the scopes are the app itself, billing, tasks and projects. Changing the passcode requires the current one.",
        ],
      },
      {
        heading: "Billing protection",
        paragraphs: [
          "When billing is a protected area, checkout, cancellation, resume and refund requests all require a valid billing ticket on the server. Opening a success page in the browser never activates paid features; only a verified payment or signed webhook does.",
        ],
      },
      {
        heading: "What the server enforces",
        bullets: [
          "Roles and capabilities are checked in every project action, not in the browser.",
          "Project passcodes are verified server-side and stored hashed.",
          "Incorrect passcode attempts are rate limited.",
          "Sign-in, passcode changes and privileged admin actions are kept in the admin audit log.",
        ],
      },
    ],
  },
  {
    slug: "activity-log",
    title: "Activity log",
    summary: "Every recorded action on your account, in one filterable list.",
    blocks: [
      {
        paragraphs: [
          "Activity log lists what happened on your account: payments and checkout attempts, uploads and downloads, page views and button clicks, passcode unlocks and rejected attempts, offline changes and sync results. Each row shows the time, category, action, status, a readable summary and the page it happened on.",
          "Use the category chips to filter and Older to page back through history. Every account keeps its own recent log; older entries are pruned automatically as new ones arrive.",
        ],
      },
      {
        heading: "Payments and statuses",
        paragraphs: [
          "Payment rows are written by the server at each step — checkout started, checkout failed, payment verified, refund requested, refund completed, cancellation scheduled or resumed — so the log reflects the server's record, not the browser's. Statuses are info, started, queued, success and failed.",
        ],
      },
      {
        heading: "Who can see which log",
        paragraphs: [
          "You see only your own activity. Platform staff with the right permission can view the same event stream across accounts, which replaces guesswork when someone reports a missing payment or upload.",
        ],
      },
      {
        note: "The activity log is an operational record for people, not a payment ledger or a legal audit trail. Money questions are answered from Billing, invoices and the admin audit log.",
      },
    ],
  },
  {
    slug: "billing",
    title: "Billing and payments",
    summary: "Plans, fees, checkout, renewals and exactly what you pay.",
    blocks: [
      {
        paragraphs: [
          "Pro is $13/month (10 projects, 10 members per project, 100 MB storage, 300 AI assists). Premium is $27/month (50 projects, 50 members, 1 GB, 1,500 AI assists) and Max is $58/month (250 projects, 200 members, 10 GB, 5,000 AI assists). Premium and Max include every standard feature — analytics, exports, the canvas, org chart, sub-teams, assistants and priority support — and differ mainly in limits and storage. The Organization plan is the only one that adds organization features.",
          "Organization is $185/month for 10 seats and 500 projects, then adds seats ($10/month each), storage, AI assists and extra project blocks. Institution is $399/month for 500 students and 50 lecturers, plus $99/month per extra 500 students; supervision is included. Standalone Supervision is $39/month for supervisors outside an institution. Annual billing charges ten months for twelve. Storage can be topped up as a package on any paid plan without switching plans.",
        ],
      },
      {
        heading: "Choose the method first",
        paragraphs: [
          "Checkout asks for a payment method before showing the final total. Card fees are planned at 6% and mobile money at 3%. The screen shows the plan price, the fee and the exact total. PaceUp never hides the fee inside the price.",
          "Paid features activate only after the server verifies the payment or receives a signed Flutterwave webhook. A success page in the browser does not activate anything by itself. Each step is written to your Activity log.",
        ],
      },
      {
        heading: "Renewals and failed payments",
        paragraphs: [
          "If your method supports recurring charges, renewal is automatic. Otherwise you receive a reminder before expiry. Failed payments enter a grace period and then pause paid features.",
        ],
      },
      {
        heading: "Refunds",
        paragraphs: [
          "Request a refund within 7 days of payment if you have not used the paid features. The refund returns the net amount PaceUp received: the total minus the payment-provider fee and any non-recoverable conversion cost. Flutterwave timelines apply (card 3–15 business days, mobile money 3–5, bank 24–48 hours).",
        ],
      },
    ],
  },
  {
    slug: "organization",
    title: "Organization plan",
    summary: "Seats, storage, AI, supervision and joining by code.",
    blocks: [
      {
        paragraphs: [
          "An organization is a shared workspace with its own billing, seats, storage and AI allowance. The plan starts at $185/month for 10 seats and 500 projects. The owner buys the plan, then adds members by QR code or 8-character code. Members cannot invite other members.",
          "Organization features come from the organization plan, not from each member's personal plan. A member on the free plan can still use project files and chat inside a paid organization project. Every standard feature available on Max is included, plus the organization console and allocation controls.",
        ],
      },
      {
        heading: "Structure and supervision",
        paragraphs: [
          "The organization owner can appoint supervisors. Supervisors oversee projects and team leaders. Team leaders manage their teams and review work. Labels for member, supervisor, team lead and project are renameable per organization.",
          "Insights show workload and slow-moving work. They are advisory only: PaceUp never suspends, fires or penalizes a member from an AI assessment.",
        ],
      },
      {
        heading: "Allocation",
        paragraphs: [
          "The organization dashboard distributes seats, storage, AI assists and projects. The configurator shows the price before purchase and preserves a minimum 40% gross margin on the plan. Seats cost less per unit at 10 and 25 seats.",
        ],
      },
    ],
  },
  {
    slug: "questionnaires",
    title: "Questionnaires",
    summary: "Ask your team focused questions and read aggregated answers.",
    blocks: [
      {
        paragraphs: [
          "Questionnaires are short, structured forms. Use them for team pulses, onboarding feedback, sprint retrospectives or decisions that need everyone's input. They are different from project chat and discussions: answers are collected privately and summarised, not debated in a thread.",
          "Organization owners and admins can create questionnaires for their organization. Project owners, managers and leads can create them for a project. Platform-wide questionnaires are issued by the PaceUp team. Everywhere else, only those roles see the New questionnaire button.",
        ],
      },
      {
        heading: "Create one",
        bullets: [
          "Open Questionnaires in the sidebar and choose New questionnaire.",
          "Pick the audience (organization or project), a title and an optional description.",
          "Add up to 20 questions. Each question can be short text, long text, single choice or a 1–5 rating. Mark the ones that must be answered.",
          "Set an optional closing date with the calendar picker and decide whether respondent names stay hidden.",
          "Publish. It opens immediately; you can close or reopen it from the results page.",
        ],
      },
      {
        heading: "Answer and read results",
        paragraphs: [
          "Members in the audience see the questionnaire under Waiting for your answers and submit once, with updates allowed until it closes. Required questions are enforced server-side and single-choice answers must be one of the listed options.",
          "The creator and the space leaders see aggregated results: rating averages and distribution, choice counts and the text answers. Anonymous questionnaires hide respondent names from that view. Individual answers are never shown to other members.",
        ],
      },
      {
        note: "A questionnaire that has passed its closing date stops accepting answers even if it was not manually closed.",
      },
    ],
  },
  {
    slug: "feedback-and-surveys",
    title: "Feedback, ratings and feature requests",
    summary: "Send a rating, a four-question survey or a feature request and follow its status.",
    blocks: [
      {
        paragraphs: [
          "The Feedback & surveys page (under Account) is the direct line to the PaceUp team. It is separate from project discussions and opinions, which stay inside your workspace and are visible to your teammates. Feedback here goes to the platform team only.",
        ],
      },
      {
        heading: "What you can send",
        bullets: [
          "A 1–5 star rating of your experience.",
          "A quick four-question survey about ease, value, priorities and whether you would recommend PaceUp. Every question is optional.",
          "A written note or a feature request describing the workflow you need.",
        ],
      },
      {
        heading: "Every entry has a status",
        paragraphs: [
          "After sending, the team acknowledges the entry and moves it through one of six states: received, in consideration, thinking about it, in progress, done or canceled. The state and any team note appear on your feedback page, and you receive a notification when it changes. Nothing is silently dropped.",
        ],
      },
      {
        note: "Do not include passwords, card numbers or confidential third-party data in feedback.",
      },
    ],
  },
  {
    slug: "search-and-currency",
    title: "Search, quick links and display currency",
    summary: "Jump anywhere in your console and read prices in any world currency.",
    blocks: [
      {
        paragraphs: [
          "Two different searches exist, and they never share data. The public website search in the marketing header only knows public pages, guides and legal documents. The console search only knows your own workspace.",
        ],
      },
      {
        heading: "Quick search in the console",
        bullets: [
          "Press Ctrl + K (⌘ + K on a Mac) or click the search bar in the header.",
          "Type to search pages, your projects, tasks, teammates and files. Results are limited to projects where you are an active member.",
          "Use the arrow keys to move and Enter to open. Full search opens a dedicated page with the same results grouped.",
          "Admin navigation links appear only for accounts that can open the admin area.",
        ],
      },
      {
        heading: "Display currency",
        paragraphs: [
          "The currency picker in the header and on marketing pages lists 168 world currencies, grouped by region, including the Central African CFA franc (XAF) and West African CFA franc (XOF), both labelled FCFA, plus naira, cedi, shilling, rand, dirham and the rest. Search by code, name or everyday name (try “FCFA” or “cameroon”).",
          "Amounts convert at the latest live rate from free public exchange-rate feeds, cached for six hours, and the picker always shows the rate and how old it is; the refresh control forces a new fetch. If a rate cannot be fetched, the amount is shown in USD and the stale rate is labelled — no number is invented.",
          "Checkout is always charged in USD. The dialog quotes the USD amount and the provider charges USD, whatever display currency you chose. Display conversion is approximate and rounded to the currency’s decimals.",
        ],
      },
    ],
  },
  {
    slug: "referrals",
    title: "Referrals and trial days",
    summary: "Invite people and earn extra trial days.",
    blocks: [
      {
        paragraphs: [
          "Every account has a referral code on the Settings page. Share it with someone who has not used PaceUp; when they register with it, the referral is recorded on your account.",
          "Earned trial days extend tester or trial access. Referral rewards never unlock paid features by themselves and never fake a payment — a paid plan still requires a real checkout.",
        ],
      },
      {
        note: "Referral abuse and self-referral are checked server-side. Codes cannot be used to create unlimited trials.",
      },
    ],
  },
  {
    slug: "policies",
    title: "Policies and acceptable use",
    summary: "What you must accept and what you must not do.",
    blocks: [
      {
        paragraphs: [
          "Registration requires acceptance of the Terms, Privacy, Security, Billing and Refund policies. The links stay available in the footer and under the sign-in form.",
        ],
      },
      {
        heading: "Do",
        bullets: [
          "Keep your password and passcode private.",
          "Only upload files you have the right to share.",
          "Review AI output before applying it.",
          "Report billing or security problems promptly.",
        ],
      },
      {
        heading: "Do not",
        bullets: [
          "Create multiple free accounts on one device to repeat the trial.",
          "Share QR codes or join codes outside your organization.",
          "Upload malware, unlawful content or other people's private data.",
          "Attempt to bypass quotas, permissions or payment verification.",
          "Use AI output to punish a team member automatically.",
        ],
      },
    ],
  },
  {
    slug: "videos",
    title: "Video walkthroughs",
    summary: "Watch the platform in action.",
    blocks: [
      {
        paragraphs: [
          "These short walkthroughs show the live application. They are recorded from the real product, not mock-ups.",
        ],
      },
    ],
  },
];

export function docBySlug(slug: string): DocSection | undefined {
  return DOC_SECTIONS.find((section) => section.slug === slug);
}
