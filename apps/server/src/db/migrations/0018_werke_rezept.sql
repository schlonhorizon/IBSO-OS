CREATE TABLE `werk_deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`from_werk_id` integer NOT NULL,
	`to_werk_id` integer NOT NULL,
	`product` text NOT NULL,
	`rate_per_min` real NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`from_werk_id`) REFERENCES `werke`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`to_werk_id`) REFERENCES `werke`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "werk_deliveries_no_self_check" CHECK("werk_deliveries"."from_werk_id" <> "werk_deliveries"."to_werk_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `werk_deliveries_unique_idx` ON `werk_deliveries` (`from_werk_id`,`to_werk_id`,`product`);--> statement-breakpoint
CREATE INDEX `werk_deliveries_to_idx` ON `werk_deliveries` (`to_werk_id`);--> statement-breakpoint
CREATE TABLE `werk_positions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`werk_id` integer NOT NULL,
	`kind` text NOT NULL,
	`product` text NOT NULL,
	`rate_per_min` real NOT NULL,
	`byproduct` integer DEFAULT false NOT NULL,
	`reserve_per_min` real DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`werk_id`) REFERENCES `werke`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `werk_positions_unique_idx` ON `werk_positions` (`werk_id`,`kind`,`product`);--> statement-breakpoint
ALTER TABLE `werke` ADD `power_consumption_mw` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `werke` ADD `power_generation_mw` real DEFAULT 0 NOT NULL;