import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  openId: text("openId").notNull().unique(),
  name: text("name"),
  email: text("email"),
  loginMethod: text("loginMethod"),
  username: text("username").unique(),
  passwordHash: text("passwordHash"),
  role: text("role", { enum: ["user", "admin"] as const }).default("user").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).$onUpdate(() => new Date()).notNull(),
  lastSignedIn: integer("lastSignedIn", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
});

export const reports = sqliteTable(
  "reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerId: integer("ownerId")
      .notNull()
      .references(() => users.id),
    kind: text("kind", { enum: ["lost", "found"] as const }).notNull(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    itemType: text("itemType").notNull(),
    color: text("color").notNull(),
    description: text("description").notNull(),
    locationLabel: text("locationLabel").notNull(),
    lat: real("lat"),
    lng: real("lng"),
    occurredAt: integer("occurredAt", { mode: "timestamp_ms" }).notNull(),
    imageUrl: text("imageUrl"),
    secretQuestion: text("secretQuestion"),
    secretAnswerHash: text("secretAnswerHash"),
    status: text("status", { enum: [
      "open",
      "pending",
      "returned",
      "resolved",
      "closed",
    ] as const })
      .default("open")
      .notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).$onUpdate(() => new Date()).notNull(),
  },
  table => [
    index("reports_kind_status_idx").on(table.kind, table.status),
    index("reports_owner_idx").on(table.ownerId),
    index("reports_category_idx").on(table.category),
    index("reports_occurred_idx").on(table.occurredAt),
  ]
);

export const claims = sqliteTable(
  "claims",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reportId: integer("reportId")
      .notNull()
      .references(() => reports.id),
    requesterId: integer("requesterId")
      .notNull()
      .references(() => users.id),
    ownerId: integer("ownerId")
      .notNull()
      .references(() => users.id),
    verificationPassed: integer("verificationPassed").default(0).notNull(),
    status: text("status", { enum: [
      "pending",
      "approved",
      "rejected",
      "completed",
    ] as const })
      .default("pending")
      .notNull(),
    message: text("message"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).$onUpdate(() => new Date()).notNull(),
  },
  table => [
    index("claims_report_idx").on(table.reportId),
    index("claims_owner_status_idx").on(table.ownerId, table.status),
    index("claims_requester_idx").on(table.requesterId),
  ]
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("userId")
      .notNull()
      .references(() => users.id),
    reportId: integer("reportId").references(() => reports.id),
    claimId: integer("claimId").references(() => claims.id),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    isRead: integer("isRead").default(0).notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
  },
  table => [index("notifications_user_read_idx").on(table.userId, table.isRead)]
);

export const activityLogs = sqliteTable(
  "activity_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("userId")
      .notNull()
      .references(() => users.id),
    reportId: integer("reportId").references(() => reports.id),
    action: text("action").notNull(),
    summary: text("summary").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
  },
  table => [
    index("activity_user_idx").on(table.userId),
    index("activity_report_idx").on(table.reportId),
  ]
);

export const ratings = sqliteTable(
  "ratings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    claimId: integer("claimId")
      .notNull()
      .references(() => claims.id),
    reviewerId: integer("reviewerId")
      .notNull()
      .references(() => users.id),
    score: integer("score").notNull(),
    comment: text("comment"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(sql`(unixepoch() * 1000)`).notNull(),
  },
  table => [index("ratings_claim_idx").on(table.claimId)]
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Report = typeof reports.$inferSelect;
export type Claim = typeof claims.$inferSelect;
