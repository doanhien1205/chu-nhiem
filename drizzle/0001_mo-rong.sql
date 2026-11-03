CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`actor` text DEFAULT 'gvcn' NOT NULL,
	`actor_detail` text DEFAULT '' NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` integer,
	`class_id` integer,
	`student_id` integer,
	`summary` text DEFAULT '' NOT NULL,
	`details` text DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE INDEX `activity_log_at_idx` ON `activity_log` (`at`);--> statement-breakpoint
CREATE INDEX `activity_log_student_idx` ON `activity_log` (`student_id`);--> statement-breakpoint
CREATE INDEX `activity_log_class_idx` ON `activity_log` (`class_id`);--> statement-breakpoint
CREATE TABLE `announcements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`title` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`audience` text DEFAULT 'tat_ca' NOT NULL,
	`publish_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`expires_at` text,
	`sent_count` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `announcements_class_idx` ON `announcements` (`class_id`);--> statement-breakpoint
CREATE TABLE `checkins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`student_id` integer NOT NULL,
	`at` text NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`device_id` integer,
	`note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`device_id`) REFERENCES `class_devices`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `checkins_class_at_idx` ON `checkins` (`class_id`,`at`);--> statement-breakpoint
CREATE INDEX `checkins_student_idx` ON `checkins` (`student_id`);--> statement-breakpoint
CREATE TABLE `class_devices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`kind` text DEFAULT 'camera' NOT NULL,
	`name` text NOT NULL,
	`stream_url` text DEFAULT '' NOT NULL,
	`stream_type` text DEFAULT '' NOT NULL,
	`token` text DEFAULT '' NOT NULL,
	`position` text DEFAULT '{}' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`last_seen_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `class_devices_class_idx` ON `class_devices` (`class_id`);--> statement-breakpoint
CREATE TABLE `contact_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`student_id` integer NOT NULL,
	`guardian_id` integer,
	`date` text NOT NULL,
	`channel` text DEFAULT 'goi_dien' NOT NULL,
	`direction` text DEFAULT 'gvcn_den_ph' NOT NULL,
	`subject` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`outcome` text DEFAULT '' NOT NULL,
	`follow_up_date` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guardian_id`) REFERENCES `guardians`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `contact_logs_student_date_idx` ON `contact_logs` (`student_id`,`date`);--> statement-breakpoint
CREATE TABLE `device_readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`device_id` integer NOT NULL,
	`at` text NOT NULL,
	`metrics` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`device_id`) REFERENCES `class_devices`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `device_readings_device_at_idx` ON `device_readings` (`device_id`,`at`);--> statement-breakpoint
CREATE TABLE `fund_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'quy_lop' NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`due_date` text,
	`semester` integer,
	`description` text DEFAULT '' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fund_items_class_idx` ON `fund_items` (`class_id`);--> statement-breakpoint
CREATE TABLE `fund_payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`student_id` integer NOT NULL,
	`amount` integer DEFAULT 0 NOT NULL,
	`paid_at` text NOT NULL,
	`method` text DEFAULT 'tien_mat' NOT NULL,
	`exempt` integer DEFAULT false NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `fund_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fund_payments_item_idx` ON `fund_payments` (`item_id`);--> statement-breakpoint
CREATE INDEX `fund_payments_student_idx` ON `fund_payments` (`student_id`);--> statement-breakpoint
CREATE TABLE `fund_transactions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`date` text NOT NULL,
	`type` text NOT NULL,
	`category` text DEFAULT 'khac' NOT NULL,
	`amount` integer NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`payment_id` integer,
	`student_id` integer,
	`receipt_note` text DEFAULT '' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`payment_id`) REFERENCES `fund_payments`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `fund_transactions_class_date_idx` ON `fund_transactions` (`class_id`,`date`);--> statement-breakpoint
CREATE TABLE `journal_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`kind` text DEFAULT 'tuan' NOT NULL,
	`date` text NOT NULL,
	`week_start` text,
	`title` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`plan_next` text DEFAULT '' NOT NULL,
	`attendees` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `journal_entries_class_date_idx` ON `journal_entries` (`class_id`,`date`);--> statement-breakpoint
CREATE TABLE `leave_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`student_id` integer NOT NULL,
	`guardian_id` integer,
	`from_date` text NOT NULL,
	`to_date` text NOT NULL,
	`sessions` text DEFAULT 'ca_ngay' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'cho_duyet' NOT NULL,
	`source` text DEFAULT 'gvcn' NOT NULL,
	`teacher_note` text DEFAULT '' NOT NULL,
	`decided_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`guardian_id`) REFERENCES `guardians`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `leave_requests_student_idx` ON `leave_requests` (`student_id`);--> statement-breakpoint
CREATE INDEX `leave_requests_status_idx` ON `leave_requests` (`status`);--> statement-breakpoint
CREATE TABLE `lesson_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`date` text NOT NULL,
	`period` integer NOT NULL,
	`subject_id` integer,
	`subject_name` text DEFAULT '' NOT NULL,
	`teacher_name` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`rating` text,
	`absent_student_ids` text DEFAULT '[]' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`subject_id`) REFERENCES `subjects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `lesson_logs_uq` ON `lesson_logs` (`class_id`,`date`,`period`);--> statement-breakpoint
CREATE INDEX `lesson_logs_date_idx` ON `lesson_logs` (`date`);--> statement-breakpoint
CREATE TABLE `seating_layouts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`class_id` integer NOT NULL,
	`name` text DEFAULT 'Sơ đồ lớp' NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`room` text DEFAULT '{}' NOT NULL,
	`seats` text DEFAULT '[]' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`class_id`) REFERENCES `classes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `seating_layouts_class_idx` ON `seating_layouts` (`class_id`);--> statement-breakpoint
ALTER TABLE `students` ADD `role` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `students` ADD `group_no` integer;