ALTER TABLE `werke` ADD `recipe_mode` text DEFAULT 'simple' NOT NULL;--> statement-breakpoint
ALTER TABLE `werke` ADD `plan_id` integer;--> statement-breakpoint
ALTER TABLE `werke` ADD `plan_title` text;--> statement-breakpoint
ALTER TABLE `werke` ADD `plan_summary` text;--> statement-breakpoint
ALTER TABLE `werke` ADD `plan_synced_at` text;