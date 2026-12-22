CREATE TABLE `__new_votes` (
	`categoryId` text NOT NULL,
	`userId` text NOT NULL,
	`entryId` text NOT NULL,
	`createdAt` integer NOT NULL,
	PRIMARY KEY(`categoryId`, `userId`, `entryId`),
	FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entryId`) REFERENCES `entries`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_votes`("categoryId", "userId", "entryId", "createdAt") SELECT "categoryId", "userId", "entryId", "createdAt" FROM `votes`;--> statement-breakpoint
DROP TABLE `votes`;--> statement-breakpoint
ALTER TABLE `__new_votes` RENAME TO `votes`;--> statement-breakpoint
ALTER TABLE `categories` ADD `voteLimit` integer DEFAULT 1 NOT NULL;
