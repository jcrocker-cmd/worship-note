CREATE TABLE `lineup_assignments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lineup_id` integer NOT NULL,
	`member_id` integer NOT NULL,
	`role` text NOT NULL,
	FOREIGN KEY (`lineup_id`) REFERENCES `lineups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lineup_assignments_lineup_idx` ON `lineup_assignments` (`lineup_id`);--> statement-breakpoint
CREATE INDEX `lineup_assignments_member_role_idx` ON `lineup_assignments` (`member_id`,`role`);--> statement-breakpoint
CREATE TABLE `member_roles` (
	`member_id` integer NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`member_id`, `role`),
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
