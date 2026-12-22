CREATE TABLE `ceremony_members` (
	`ceremonyId` integer NOT NULL,
	`userId` text NOT NULL,
	PRIMARY KEY(`ceremonyId`, `userId`),
	FOREIGN KEY (`ceremonyId`) REFERENCES `ceremony`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `categories` ADD `ceremonyId` integer REFERENCES ceremony(id);--> statement-breakpoint
ALTER TABLE `entries` ADD `kind` text;--> statement-breakpoint
ALTER TABLE `oauth_states` ADD `returnTo` text;