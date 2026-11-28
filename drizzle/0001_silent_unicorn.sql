CREATE TABLE `announcements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(240) NOT NULL,
	`body` text NOT NULL,
	`kind` enum('company','task_update','deadline','notice') NOT NULL DEFAULT 'company',
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `announcements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `attendance` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`workDate` varchar(10) NOT NULL,
	`status` enum('not_checked_in','checked_in','late','checked_out','missing_checkout','approved_leave','weekly_holiday') NOT NULL DEFAULT 'not_checked_in',
	`checkInAt` timestamp,
	`checkOutAt` timestamp,
	`lateExplanation` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `attendance_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `audit_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actorId` int NOT NULL,
	`actorName` varchar(160) NOT NULL,
	`action` varchar(120) NOT NULL,
	`entityType` varchar(80) NOT NULL,
	`entityId` int,
	`details` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `audit_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `daily_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`workDate` varchar(10) NOT NULL,
	`dailyPlan` text NOT NULL,
	`completed` text NOT NULL,
	`currentWork` text NOT NULL,
	`unfinished` text NOT NULL,
	`unfinishedReason` text NOT NULL,
	`problems` text NOT NULL,
	`nextWork` text NOT NULL,
	`evidence` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `daily_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leave_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`startDate` varchar(10) NOT NULL,
	`endDate` varchar(10) NOT NULL,
	`reason` text,
	`handover` text,
	`status` enum('pending','approved','rejected','escalated') NOT NULL DEFAULT 'pending',
	`decisionNote` text,
	`decidedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leave_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `system_settings` (
	`key` varchar(120) NOT NULL,
	`value` text NOT NULL,
	`updatedBy` int NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `system_settings_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `task_files` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taskId` int NOT NULL,
	`uploadedBy` int NOT NULL,
	`fileName` varchar(240) NOT NULL,
	`contentType` varchar(120) NOT NULL,
	`storageKey` varchar(500) NOT NULL,
	`stableUrl` varchar(600) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `task_files_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(240) NOT NULL,
	`instructions` text NOT NULL,
	`assignedTo` int NOT NULL,
	`priority` enum('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
	`status` enum('not_started','in_progress','blocked','submitted','needs_changes','approved') NOT NULL DEFAULT 'not_started',
	`assignmentDate` varchar(10) NOT NULL,
	`startDate` varchar(10),
	`deadlineAt` timestamp,
	`expectedResult` text,
	`acceptanceCriteria` text,
	`referencesText` text,
	`attachmentsText` text,
	`acknowledgedAt` timestamp,
	`completionNotes` text,
	`reviewNote` text,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `team_accounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`fullName` varchar(160) NOT NULL,
	`appRole` enum('manager','employee') NOT NULL,
	`status` enum('invited','active','suspended','removed') NOT NULL DEFAULT 'invited',
	`userId` int,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `team_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `team_accounts_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `appRole` enum('ceo','manager','employee','pending') DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `accountStatus` enum('active','pending','suspended') DEFAULT 'pending' NOT NULL;