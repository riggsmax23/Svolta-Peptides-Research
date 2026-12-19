CREATE TABLE `owner_two_step` (
	`user_id` text PRIMARY KEY NOT NULL,
	`code_hash` text,
	`expires_at` text,
	`text_verified` integer DEFAULT 0 NOT NULL,
	`wrong_tries` integer DEFAULT 0 NOT NULL,
	`locked_until` text,
	`send_count` integer DEFAULT 0 NOT NULL,
	`send_window_start` text,
	`updated_at` text NOT NULL
);
