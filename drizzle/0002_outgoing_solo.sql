CREATE TABLE `invitations` (
	`tokenHash` text PRIMARY KEY NOT NULL,
	`ceremonyId` integer NOT NULL,
	`createdBy` text NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`ceremonyId`) REFERENCES `ceremony`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
