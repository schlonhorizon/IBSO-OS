CREATE TABLE `feed_read_states` (
	`profile_id` integer PRIMARY KEY NOT NULL,
	`last_read_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `feed_read_states` (`profile_id`, `last_read_at`)
SELECT `id`, strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM `profiles`;
