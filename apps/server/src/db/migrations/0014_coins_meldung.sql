CREATE TABLE `coin_account_state` (
	`profile_id` integer PRIMARY KEY NOT NULL,
	`last_notice_ledger_id` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `coin_account_state` (`profile_id`, `last_notice_ledger_id`)
SELECT `profile_id`, max(`id`) FROM `ledger`
WHERE `kind` = 'transfer' AND `amount` > 0
GROUP BY `profile_id`;
