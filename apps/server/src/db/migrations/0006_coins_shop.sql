CREATE TABLE `inventory` (
	`id` integer PRIMARY KEY NOT NULL,
	`profile_id` integer NOT NULL,
	`item_id` text NOT NULL,
	`ledger_id` integer NOT NULL,
	`active` integer DEFAULT false NOT NULL,
	`text` text,
	`expires_at` text,
	`used_at` text,
	`purchased_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `shop_items`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`ledger_id`) REFERENCES `ledger`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inventory_ledger_id_unique` ON `inventory` (`ledger_id`);--> statement-breakpoint
CREATE INDEX `inventory_profile_idx` ON `inventory` (`profile_id`);--> statement-breakpoint
CREATE TABLE `ledger` (
	`id` integer PRIMARY KEY NOT NULL,
	`profile_id` integer NOT NULL,
	`actor_id` integer NOT NULL,
	`amount` integer NOT NULL,
	`kind` text NOT NULL,
	`memo` text NOT NULL,
	`reward_key` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_reward_key_unique` ON `ledger` (`reward_key`);--> statement-breakpoint
CREATE INDEX `ledger_profile_created_idx` ON `ledger` (`profile_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `shop_items` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`price` integer NOT NULL,
	`kind` text NOT NULL,
	`value` text
);
--> statement-breakpoint
CREATE TABLE `coin_visibility` (
	`profile_id` integer PRIMARY KEY NOT NULL,
	`last_pulse` integer NOT NULL,
	`elapsed` integer NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
