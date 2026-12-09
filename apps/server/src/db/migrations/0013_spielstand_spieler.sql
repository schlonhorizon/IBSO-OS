CREATE TABLE `spielstand_players` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`account_key` text NOT NULL,
	`profile_id` integer,
	`display_name` text NOT NULL,
	`last_seen_at` text NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `spielstand_players_account_key_unique` ON `spielstand_players` (`account_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `spielstand_players_profile_unique` ON `spielstand_players` (`profile_id`);--> statement-breakpoint
INSERT INTO `spielstand_players` (`account_key`, `display_name`, `last_seen_at`)
SELECT
	json_extract(p.value, '$.accountKey'),
	json_extract(p.value, '$.name'),
	max(s.saved_at)
FROM `spielstand_saves` s, json_each(s.stats, '$.players') p
WHERE s.stats IS NOT NULL
	AND json_extract(p.value, '$.accountKey') IS NOT NULL
GROUP BY json_extract(p.value, '$.accountKey');
