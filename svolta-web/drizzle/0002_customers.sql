CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`auth_user_id` text,
	`full_name` text NOT NULL,
	`phone` text DEFAULT '' NOT NULL,
	`address1` text DEFAULT '' NOT NULL,
	`address2` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`region` text DEFAULT '' NOT NULL,
	`postal_code` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`marketing_opt_in` integer DEFAULT 0 NOT NULL,
	`marketing_updated_at` text,
	`terms_accepted_at` text,
	`terms_version` text,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `customers_email` ON `customers` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `customers_auth_user` ON `customers` (`auth_user_id`);--> statement-breakpoint
ALTER TABLE `order_requests` ADD `customer_id` text;--> statement-breakpoint
ALTER TABLE `order_requests` ADD `auth_user_id` text;--> statement-breakpoint
ALTER TABLE `order_requests` ADD `estimated_shipping_cents` integer;--> statement-breakpoint
CREATE INDEX `orders_customer` ON `order_requests` (`customer_id`);