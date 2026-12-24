import {
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  password: text(),
  role: text().notNull().default("member"),
  createdAt: integer().notNull(),
});
export const ceremony = sqliteTable("ceremony", {
  id: integer().primaryKey(),
  name: text().notNull(),
  phase: text().notNull().default("nominations"),
  endsAt: integer(),
  revealed: integer().notNull().default(0),
  ownerId: text()
    .notNull()
    .references(() => users.id),
});
export const ceremonyMembers = sqliteTable(
  "ceremony_members",
  {
    ceremonyId: integer()
      .notNull()
      .references(() => ceremony.id),
    userId: text()
      .notNull()
      .references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.ceremonyId, t.userId] })],
);
export const invitations = sqliteTable("invitations", {
  tokenHash: text().primaryKey(),
  ceremonyId: integer()
    .notNull()
    .references(() => ceremony.id),
  createdBy: text()
    .notNull()
    .references(() => users.id),
  createdAt: integer().notNull(),
});
export const sessions = sqliteTable("sessions", {
  token: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => users.id),
  expiresAt: integer().notNull(),
});
export const identities = sqliteTable(
  "identities",
  {
    provider: text().notNull(),
    subject: text().notNull(),
    userId: text()
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    primaryKey({ columns: [t.provider, t.subject] }),
    uniqueIndex("identity_user_provider").on(t.userId, t.provider),
  ],
);
export const oauthStates = sqliteTable("oauth_states", {
  state: text().primaryKey(),
  secret: text().notNull(),
  provider: text().notNull(),
  nonce: text().notNull(),
  verifier: text().notNull(),
  linkUserId: text(),
  sessionToken: text(),
  expiresAt: integer().notNull(),
  returnTo: text(),
});
export const rateLimits = sqliteTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  expiresAt: integer().notNull(),
});
export const categories = sqliteTable("categories", {
  id: text().primaryKey(),
  ceremonyId: integer().references(() => ceremony.id),
  title: text().notNull(),
  description: text().notNull(),
  types: text().notNull(),
  theme: integer().notNull(),
  creatorId: text()
    .notNull()
    .references(() => users.id),
  included: integer().notNull().default(0),
  voteLimit: integer().notNull().default(1),
  createdAt: integer().notNull(),
});
export const upvotes = sqliteTable(
  "upvotes",
  {
    categoryId: text()
      .notNull()
      .references(() => categories.id),
    userId: text()
      .notNull()
      .references(() => users.id),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.userId] })],
);
export const entries = sqliteTable("entries", {
  id: text().primaryKey(),
  kind: text(),
  categoryId: text()
    .notNull()
    .references(() => categories.id),
  title: text().notNull(),
  nominee: text().notNull(),
  text: text().notNull(),
  description: text().notNull().default(""),
  duplicate: integer({ mode: "boolean" }).notNull().default(false),
  userId: text()
    .notNull()
    .references(() => users.id),
  createdAt: integer().notNull(),
});
export const assets = sqliteTable("assets", {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => users.id),
  entryId: text().references(() => entries.id),
  name: text().notNull(),
  type: text().notNull(),
  size: integer().notNull(),
});
export const awardMediaDeletions = sqliteTable("award_media_deletions", {
  id: text().primaryKey(),
});
export const votes = sqliteTable(
  "votes",
  {
    categoryId: text()
      .notNull()
      .references(() => categories.id),
    userId: text()
      .notNull()
      .references(() => users.id),
    entryId: text()
      .notNull()
      .references(() => entries.id),
    createdAt: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.userId, t.entryId] })],
);
