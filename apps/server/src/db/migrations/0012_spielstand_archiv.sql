CREATE TABLE `planer_save_state` (
	`id` integer PRIMARY KEY NOT NULL,
	`archive_id` integer NOT NULL,
	`uploaded_by` integer NOT NULL,
	`uploaded_at` text NOT NULL,
	`saved_at` text NOT NULL,
	`snapshot` text NOT NULL,
	FOREIGN KEY (`uploaded_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `spielstand_saves` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`uploaded_by` integer NOT NULL,
	`uploaded_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`saved_at` text NOT NULL,
	`session_name` text NOT NULL,
	`play_duration_seconds` integer NOT NULL,
	`file_name` text NOT NULL,
	`file_hash` text,
	`snapshot` text NOT NULL,
	`stats` text,
	FOREIGN KEY (`uploaded_by`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `spielstand_saves_hash_unique` ON `spielstand_saves` (`file_hash`);--> statement-breakpoint
CREATE INDEX `spielstand_saves_saved_at` ON `spielstand_saves` (`saved_at`);--> statement-breakpoint
INSERT INTO spielstand_saves (
  id, uploaded_by, uploaded_at, saved_at, session_name, play_duration_seconds, file_name, snapshot
)
SELECT id, uploaded_by, uploaded_at,
  strftime('%Y-%m-%dT%H:%M:%fZ', json_extract(snapshot, '$.saveDateTime')),
  json_extract(snapshot, '$.sessionName'), json_extract(snapshot, '$.playDurationSeconds'),
  'Altbestand', snapshot
FROM planer_save_uploads;
--> statement-breakpoint
-- Highest upload ID was the previously applied snapshot, including confirmed older saves.
INSERT INTO planer_save_state (id, archive_id, uploaded_by, uploaded_at, saved_at, snapshot)
SELECT 1, id, uploaded_by, uploaded_at, saved_at, snapshot
FROM spielstand_saves ORDER BY id DESC LIMIT 1;
--> statement-breakpoint
DROP TABLE `planer_save_uploads`;
