CREATE TABLE `profile_details` (
	`profile_id` integer PRIMARY KEY NOT NULL,
	`personnel_number` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`specialty` text DEFAULT '' NOT NULL,
	`favorite_part` text DEFAULT '' NOT NULL,
	`motto` text DEFAULT '' NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`pay_grade` text DEFAULT '' NOT NULL,
	`clearance_level` integer DEFAULT 1 NOT NULL,
	`favorite_resource` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'im Dienst' NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profile_details_personnel_number_unique` ON `profile_details` (`personnel_number`);