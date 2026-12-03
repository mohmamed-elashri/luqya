import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { sdk } from "./_core/sdk";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import {
  adminProcedure,
  protectedProcedure,
  publicProcedure,
  router,
} from "./_core/trpc";
import { getDb, getUserByUsername, upsertUser } from "./db";
import {
  activityLogs,
  claims,
  notifications,
  ratings,
  reports,
  users,
} from "../drizzle/schema";
import { and, asc, desc, eq, gte, lte, like, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { hashAnswer, hashPassword, verifyAnswer, verifyPassword } from "./security";
import { seedDemoData } from "./seed";
import {
  AVLTree,
  DynamicArray,
  Graph,
  HashTable,
  LinkedList,
  PriorityQueue,
  Queue,
  Trie,
  binarySearchById,
  findMatches,
  linearSearchAll,
  mergeSort,
  prioritySchedule,
  scoreMatch,
  type MatchableReport,
} from "@shared/algorithms";
import { saveReportImage } from "./lostfound-storage";
import { ENV } from "./_core/env";

function requireDb(db: Awaited<ReturnType<typeof getDb>>) {
  if (!db)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "قاعدة البيانات غير متاحة حاليًا",
    });
  return db;
}
function publicReport(row: typeof reports.$inferSelect) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    itemType: row.itemType,
    color: row.color,
    description: row.description,
    locationLabel: row.locationLabel,
    lat: row.lat == null ? null : Math.round(row.lat * 100) / 100,
    lng: row.lng == null ? null : Math.round(row.lng * 100) / 100,
    occurredAt: row.occurredAt,
    imageUrl: row.imageUrl,
    status: row.status,
    createdAt: row.createdAt,
  };
}
function ownReport(row: typeof reports.$inferSelect) {
  return {
    ...publicReport(row),
    lat: row.lat,
    lng: row.lng,
    secretQuestion: row.secretQuestion,
  };
}
const reportFields = z.object({
  title: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  itemType: z.string().trim().min(2).max(120),
  color: z.string().trim().min(2).max(80),
  description: z.string().trim().min(8).max(2000),
  locationLabel: z.string().trim().min(2).max(180),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  occurredAt: z.string().datetime(),
  imageData: z.string().max(3_000_000).optional(),
  secretQuestion: z.string().trim().max(240).optional(),
  secretAnswer: z.string().trim().max(200).optional(),
});
const searchFields = [
  reports.title,
  reports.category,
  reports.itemType,
  reports.color,
  reports.locationLabel,
  reports.description,
];

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => {
      if (!ctx.user) return null;
      const { passwordHash: _passwordHash, ...safeUser } = ctx.user;
      return safeUser;
    }),
    register: publicProcedure
      .input(
        z.object({
          username: z
            .string()
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9_.-]{3,32}$/, "اسم المستخدم 3-32 حرفًا إنجليزيًا أو أرقامًا"),
          password: z.string().min(8, "كلمة المرور 8 أحرف على الأقل").max(128),
          name: z.string().trim().max(80).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        requireDb(await getDb());
        if (await getUserByUsername(input.username))
          throw new TRPCError({
            code: "CONFLICT",
            message: "اسم المستخدم مستخدم بالفعل",
          });
        const openId = `local:${input.username}`;
        await upsertUser({
          openId,
          username: input.username,
          passwordHash: hashPassword(input.password),
          name: input.name || input.username,
          loginMethod: "password",
          lastSignedIn: new Date(),
        });
        const token = await sdk.createSessionToken(openId, {
          name: input.name || input.username,
        });
        ctx.res.cookie(COOKIE_NAME, token, {
          ...getSessionCookieOptions(ctx.req),
          maxAge: ONE_YEAR_MS,
        });
        return { success: true } as const;
      }),
    login: publicProcedure
      .input(
        z.object({
          username: z.string().trim().toLowerCase().max(64),
          password: z.string().max(128),
        })
      )
      .mutation(async ({ ctx, input }) => {
        requireDb(await getDb());
        const user = await getUserByUsername(input.username);
        if (!user || !verifyPassword(input.password, user.passwordHash))
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "اسم المستخدم أو كلمة المرور غير صحيحة",
          });
        await upsertUser({ openId: user.openId, lastSignedIn: new Date() });
        const token = await sdk.createSessionToken(user.openId, {
          name: user.name ?? "",
        });
        ctx.res.cookie(COOKIE_NAME, token, {
          ...getSessionCookieOptions(ctx.req),
          maxAge: ONE_YEAR_MS,
        });
        return { success: true } as const;
      }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  report: router({
    list: publicProcedure
      .input(
        z
          .object({
            kind: z.enum(["lost", "found"]).optional(),
            query: z.string().trim().max(120).optional(),
            category: z.string().optional(),
            color: z.string().optional(),
            location: z.string().optional(),
            from: z.string().optional(),
            to: z.string().optional(),
            sort: z
              .enum(["newest", "oldest", "title", "category"])
              .default("newest"),
          })
          .default({ sort: "newest" })
      )
      .query(async ({ input }) => {
        const db = requireDb(await getDb());
        const filters: SQL[] = [eq(reports.status, "open")];
        if (input.kind) filters.push(eq(reports.kind, input.kind));
        if (input.category) filters.push(eq(reports.category, input.category));
        if (input.color) filters.push(like(reports.color, `%${input.color}%`));
        if (input.location)
          filters.push(like(reports.locationLabel, `%${input.location}%`));
        if (input.from)
          filters.push(gte(reports.occurredAt, new Date(input.from)));
        if (input.to) filters.push(lte(reports.occurredAt, new Date(input.to)));
        const databaseRows = await db
          .select()
          .from(reports)
          .where(and(...filters))
          .limit(1000);
        const indexedRows = new DynamicArray(databaseRows);
        let rows = indexedRows.toArray();
        if (input.query) {
          const exactId = /^(?:lf[-\s]?)?#?(\d+)$/i.exec(input.query.trim());
          if (exactId) {
            const id = Number(exactId[1]);
            const hashIndex = new HashTable<(typeof databaseRows)[number]>();
            const treeIndex = new AVLTree<
              number,
              (typeof databaseRows)[number]
            >((a, b) => a - b);
            for (const row of rows) {
              hashIndex.set(String(row.id), row);
              treeIndex.insert(row.id, row);
            }
            const byIdSorted = mergeSort(rows, (a, b) => a.id - b.id);
            const binaryIndex = binarySearchById(byIdSorted, id);
            const result =
              hashIndex.get(String(id)) ??
              treeIndex.find(id) ??
              (binaryIndex >= 0 ? byIdSorted[binaryIndex] : undefined);
            rows = result ? [result] : [];
          } else {
            const query = input.query.toLocaleLowerCase();
            rows = linearSearchAll(rows, row =>
              [
                row.title,
                row.category,
                row.itemType,
                row.color,
                row.locationLabel,
                row.description,
              ].some(value => value.toLocaleLowerCase().includes(query))
            );
          }
        }
        const comparator =
          input.sort === "oldest"
            ? (a: (typeof rows)[number], b: (typeof rows)[number]) =>
                new Date(a.createdAt).getTime() -
                new Date(b.createdAt).getTime()
            : input.sort === "title"
              ? (a: (typeof rows)[number], b: (typeof rows)[number]) =>
                  a.title.localeCompare(b.title)
              : input.sort === "category"
                ? (a: (typeof rows)[number], b: (typeof rows)[number]) =>
                    a.category.localeCompare(b.category)
                : (a: (typeof rows)[number], b: (typeof rows)[number]) =>
                    new Date(b.createdAt).getTime() -
                    new Date(a.createdAt).getTime();
        return mergeSort(rows, comparator).slice(0, 250).map(publicReport);
      }),
    autocomplete: publicProcedure
      .input(
        z.object({
          query: z.string().trim().min(1).max(80),
          limit: z.number().int().min(1).max(10).default(6),
        })
      )
      .query(async ({ input }) => {
        const db = requireDb(await getDb());
        const rows = await db
          .select({
            id: reports.id,
            title: reports.title,
            kind: reports.kind,
            category: reports.category,
          })
          .from(reports)
          .where(eq(reports.status, "open"))
          .limit(1000);
        const trie = new Trie<{
          id: number;
          kind: "lost" | "found";
          category: string;
        }>();
        for (const row of rows) trie.insert(row.title, row);
        return {
          indexed: trie.size,
          suggestions: trie
            .autocomplete(input.query, input.limit)
            .map(entry => ({
              title: entry.word,
              reports: entry.values.length,
              id: entry.values[0].id,
              kind: entry.values[0].kind,
              category: entry.values[0].category,
            })),
        };
      }),
    get: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ input }) => {
        const db = requireDb(await getDb());
        const [row] = await db
          .select()
          .from(reports)
          .where(eq(reports.id, input.id))
          .limit(1);
        if (!row || row.status === "closed")
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "البلاغ غير موجود",
          });
        return publicReport(row);
      }),
    mine: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb(await getDb());
      const rows = await db
        .select()
        .from(reports)
        .where(eq(reports.ownerId, ctx.user.id))
        .orderBy(desc(reports.createdAt))
        .limit(250);
      return rows.map(ownReport);
    }),
    create: protectedProcedure
      .input(
        z.object({ kind: z.enum(["lost", "found"]), ...reportFields.shape })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        if (
          input.kind === "found" &&
          (!input.secretQuestion || !input.secretAnswer)
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "أضيفي سؤالًا وإجابة سرية للتحقق من الملكية",
          });
        let imageUrl: string | null = null;
        if (input.imageData) {
          try {
            imageUrl = await saveReportImage(ctx.user.id, input.imageData);
          } catch (error) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                error instanceof Error ? error.message : "تعذر حفظ الصورة",
            });
          }
        }
        const inserted = await db.insert(reports).values({
          ownerId: ctx.user.id,
          kind: input.kind,
          title: input.title,
          category: input.category,
          itemType: input.itemType,
          color: input.color,
          description: input.description,
          locationLabel: input.locationLabel,
          lat: input.lat ?? null,
          lng: input.lng ?? null,
          occurredAt: new Date(input.occurredAt),
          imageUrl,
          secretQuestion:
            input.kind === "found" ? (input.secretQuestion ?? null) : null,
          secretAnswerHash:
            input.kind === "found"
              ? hashAnswer(input.secretAnswer ?? "")
              : null,
        });
        const id = Number(inserted.lastInsertRowid);
        await db.insert(activityLogs).values({
          userId: ctx.user.id,
          reportId: id,
          action: "report.created",
          summary: `تم إنشاء بلاغ ${input.kind === "lost" ? "مفقود" : "معثور"}: ${input.title}`,
        });
        const otherKind = input.kind === "lost" ? "found" : "lost";
        const candidates = await db
          .select()
          .from(reports)
          .where(and(eq(reports.kind, otherKind), eq(reports.status, "open")))
          .limit(1000);
        const base: MatchableReport = {
          id,
          kind: input.kind,
          category: input.category,
          itemType: input.itemType,
          color: input.color,
          description: input.description,
          locationLabel: input.locationLabel,
          lat: input.lat,
          lng: input.lng,
          occurredAt: input.occurredAt,
        };
        let notificationsCreated = 0;
        for (const candidate of candidates) {
          const lost = input.kind === "lost" ? base : candidate;
          const found = input.kind === "found" ? base : candidate;
          const result = scoreMatch(lost, found);
          if (result.score >= 58 && candidate.ownerId !== ctx.user.id) {
            await db.insert(notifications).values({
              userId: candidate.ownerId,
              reportId: id,
              kind: "possible_match",
              message: `تطابق محتمل بنسبة ${result.score}% للغرض «${input.title}»`,
            });
            notificationsCreated++;
          }
        }
        return { id, notificationsCreated };
      }),
    update: protectedProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          ...reportFields.partial().shape,
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [current] = await db
          .select()
          .from(reports)
          .where(
            and(eq(reports.id, input.id), eq(reports.ownerId, ctx.user.id))
          )
          .limit(1);
        if (!current)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "البلاغ غير موجود أو لا تملكين صلاحية تعديله",
          });
        const patch: Partial<typeof reports.$inferInsert> = {};
        for (const key of [
          "title",
          "category",
          "itemType",
          "color",
          "description",
          "locationLabel",
          "lat",
          "lng",
          "secretQuestion",
        ] as const)
          if (input[key] !== undefined) (patch as any)[key] = input[key];
        if (input.occurredAt) patch.occurredAt = new Date(input.occurredAt);
        if (input.secretAnswer)
          patch.secretAnswerHash = hashAnswer(input.secretAnswer);
        if (input.imageData) {
          try {
            patch.imageUrl = await saveReportImage(
              ctx.user.id,
              input.imageData
            );
          } catch (error) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                error instanceof Error ? error.message : "تعذر حفظ الصورة",
            });
          }
        }
        if (!Object.keys(patch).length) return { success: true };
        await db.update(reports).set(patch).where(eq(reports.id, input.id));
        await db.insert(activityLogs).values({
          userId: ctx.user.id,
          reportId: input.id,
          action: "report.updated",
          summary: `تم تعديل البلاغ «${current.title}»`,
        });
        return { success: true };
      }),
    close: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [current] = await db
          .select()
          .from(reports)
          .where(
            and(eq(reports.id, input.id), eq(reports.ownerId, ctx.user.id))
          )
          .limit(1);
        if (!current)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "البلاغ غير موجود",
          });
        if (current.status !== "open")
          throw new TRPCError({
            code: "CONFLICT",
            message: "لا يمكن إغلاق بلاغ قيد التسليم أو مكتمل",
          });
        await db
          .update(reports)
          .set({ status: "closed" })
          .where(eq(reports.id, input.id));
        await db.insert(activityLogs).values({
          userId: ctx.user.id,
          reportId: input.id,
          action: "report.closed",
          summary: `تم إغلاق البلاغ «${current.title}»`,
        });
        return { success: true };
      }),
    reopen: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [current] = await db
          .select()
          .from(reports)
          .where(
            and(eq(reports.id, input.id), eq(reports.ownerId, ctx.user.id))
          )
          .limit(1);
        if (!current || current.status !== "closed")
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "لا يمكن إعادة فتح هذا البلاغ",
          });
        await db
          .update(reports)
          .set({ status: "open" })
          .where(eq(reports.id, input.id));
        await db.insert(activityLogs).values({
          userId: ctx.user.id,
          reportId: input.id,
          action: "report.reopened",
          summary: `تمت إعادة فتح البلاغ «${current.title}»`,
        });
        return { success: true };
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [current] = await db
          .select()
          .from(reports)
          .where(
            and(eq(reports.id, input.id), eq(reports.ownerId, ctx.user.id))
          )
          .limit(1);
        if (!current)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "البلاغ غير موجود",
          });
        const claimRows = await db
          .select({ id: claims.id })
          .from(claims)
          .where(eq(claims.reportId, input.id));
        for (const claim of claimRows)
          await db.delete(ratings).where(eq(ratings.claimId, claim.id));
        await db
          .delete(notifications)
          .where(eq(notifications.reportId, input.id));
        await db.delete(claims).where(eq(claims.reportId, input.id));
        await db
          .delete(activityLogs)
          .where(eq(activityLogs.reportId, input.id));
        await db.delete(reports).where(eq(reports.id, input.id));
        return { success: true };
      }),
    matches: publicProcedure
      .input(
        z
          .object({
            id: z.number().int().positive().optional(),
            kind: z.enum(["lost", "found"]).optional(),
          })
          .default({})
      )
      .query(async ({ input }) => {
        const db = requireDb(await getDb());
        const all = await db
          .select()
          .from(reports)
          .where(eq(reports.status, "open"))
          .orderBy(desc(reports.createdAt))
          .limit(1000);
        const found = all.filter(row => row.kind === "found");
        const lost = all.filter(row => row.kind === "lost");
        const matchable = (row: (typeof all)[number]): MatchableReport => ({
          id: row.id,
          kind: row.kind,
          category: row.category,
          itemType: row.itemType,
          color: row.color,
          description: row.description,
          locationLabel: row.locationLabel,
          lat: row.lat,
          lng: row.lng,
          occurredAt: row.occurredAt,
        });
        if (input.id) {
          const target = all.find(row => row.id === input.id);
          if (!target) throw new TRPCError({ code: "NOT_FOUND" });
          const targetM = matchable(target);
          const candidateRows = target.kind === "lost" ? found : lost;
          const candidateModels = candidateRows.map(matchable);
          const matches =
            target.kind === "lost"
              ? findMatches(targetM, candidateModels, 12)
              : candidateModels
                  .map(candidate => ({
                    ...scoreMatch(candidate, targetM),
                    report: candidate,
                  }))
                  .sort((a, b) => b.score - a.score)
                  .slice(0, 12);
          return matches.map(match => ({
            report: publicReport(
              candidateRows.find(row => row.id === match.report.id)!
            ),
            score: match.score,
            factors: match.factors,
            distanceKm: match.distanceKm,
          }));
        }
        const pairs: Array<{
          lost: ReturnType<typeof publicReport>;
          found: ReturnType<typeof publicReport>;
          score: number;
          factors: ReturnType<typeof scoreMatch>["factors"];
          distanceKm: number | null;
        }> = [];
        const graph = new Graph();
        for (const lostRow of lost.slice(0, 120))
          for (const foundRow of found.slice(0, 120)) {
            const scored = scoreMatch(matchable(lostRow), matchable(foundRow));
            if (scored.score >= 45) {
              pairs.push({
                lost: publicReport(lostRow),
                found: publicReport(foundRow),
                score: scored.score,
                factors: scored.factors,
                distanceKm: scored.distanceKm,
              });
              graph.addEdge(
                `LF-${lostRow.id}`,
                `LF-${foundRow.id}`,
                Math.max(0.01, 1 - scored.score / 100)
              );
            }
          }
        const pairHeap = new PriorityQueue<(typeof pairs)[number]>(
          (a, b) => b.score - a.score || a.lost.id - b.lost.id
        );
        for (const pair of pairs) pairHeap.push(pair);
        const bestPairs: typeof pairs = [];
        while (pairHeap.size && bestPairs.length < 24)
          bestPairs.push(pairHeap.pop()!);
        return bestPairs;
      }),
    network: publicProcedure.query(async () => {
      const db = requireDb(await getDb());
      const all = await db
        .select()
        .from(reports)
        .where(eq(reports.status, "open"))
        .limit(500);
      const lost = all.filter(row => row.kind === "lost"),
        found = all.filter(row => row.kind === "found"),
        graph = new Graph();
      let edges = 0;
      const matchable = (row: (typeof all)[number]): MatchableReport => ({
        id: row.id,
        kind: row.kind,
        category: row.category,
        itemType: row.itemType,
        color: row.color,
        description: row.description,
        locationLabel: row.locationLabel,
        lat: row.lat,
        lng: row.lng,
        occurredAt: row.occurredAt,
      });
      for (const l of lost.slice(0, 80))
        for (const f of found.slice(0, 80)) {
          const score = scoreMatch(matchable(l), matchable(f)).score;
          if (score >= 58) {
            graph.addEdge(
              `LF-${l.id}`,
              `LF-${f.id}`,
              Math.max(0.01, 1 - score / 100)
            );
            edges++;
          }
        }
      const root = lost[0] ? `LF-${lost[0].id}` : "";
      const bfs = graph.bfs(root);
      const dfs = graph.dfs(root);
      const distances = root ? graph.dijkstra(root) : {};
      return {
        vertices: bfs.length || Object.keys(distances).length,
        edges,
        bfs: bfs.slice(0, 16),
        dfs: dfs.slice(0, 16),
        shortest: root
          ? Object.entries(distances)
              .filter(([key, value]) => key !== root && Number.isFinite(value))
              .sort((a, b) => a[1] - b[1])
              .slice(0, 5)
              .map(([report, cost]) => ({
                report,
                cost: Number(cost.toFixed(3)),
              }))
          : [],
      };
    }),
    stats: publicProcedure.query(async () => {
      const db = requireDb(await getDb());
      const rows = await db
        .select({
          kind: reports.kind,
          status: reports.status,
          category: reports.category,
          locationLabel: reports.locationLabel,
        })
        .from(reports);
      const byCategory: Record<string, number> = Object.create(null),
        byLocation: Record<string, number> = Object.create(null);
      for (const row of rows) {
        byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
        byLocation[row.locationLabel] =
          (byLocation[row.locationLabel] ?? 0) + 1;
      }
      const resolved = rows.filter(
        r => r.status === "returned" || r.status === "resolved"
      ).length;
      return {
        total: rows.length,
        lost: rows.filter(r => r.kind === "lost").length,
        found: rows.filter(r => r.kind === "found").length,
        resolved,
        open: rows.filter(r => r.status === "open").length,
        recoveryRate: rows.length
          ? Math.round((resolved / rows.length) * 100)
          : 0,
        topCategories: Object.entries(byCategory)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([name, count]) => ({ name, count })),
        topLocations: Object.entries(byLocation)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 6)
          .map(([name, count]) => ({ name, count })),
      };
    }),
  }),
  claim: router({
    question: protectedProcedure
      .input(z.object({ reportId: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [item] = await db
          .select({
            kind: reports.kind,
            ownerId: reports.ownerId,
            status: reports.status,
            secretQuestion: reports.secretQuestion,
          })
          .from(reports)
          .where(eq(reports.id, input.reportId))
          .limit(1);
        if (
          !item ||
          item.kind !== "found" ||
          item.status !== "open" ||
          item.ownerId === ctx.user.id ||
          !item.secretQuestion
        )
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "لا يتوفر سؤال تحقق لهذا البلاغ",
          });
        return { question: item.secretQuestion };
      }),
    submit: protectedProcedure
      .input(
        z.object({
          reportId: z.number().int().positive(),
          answer: z.string().trim().min(1).max(200),
          message: z.string().trim().max(500).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const outcome = await db.transaction(async tx => {
          const [item] = await tx
            .select()
            .from(reports)
            .where(eq(reports.id, input.reportId))
            .limit(1);
          if (!item || item.kind !== "found" || item.status !== "open")
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "الغرض غير متاح لطلب الاستلام",
            });
          if (item.ownerId === ctx.user.id)
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "لا يمكنك المطالبة ببلاغك",
            });

          const cutoff = new Date(Date.now() - 86_400_000);
          const [failureCount] = await tx
            .select({ count: sql<number>`count(*)` })
            .from(claims)
            .where(
              and(
                eq(claims.reportId, item.id),
                eq(claims.requesterId, ctx.user.id),
                eq(claims.verificationPassed, 0),
                gte(claims.createdAt, cutoff)
              )
            );
          if (Number(failureCount?.count ?? 0) >= 3)
            throw new TRPCError({
              code: "TOO_MANY_REQUESTS",
              message: "تم تجاوز عدد محاولات التحقق؛ حاولي مرة أخرى لاحقًا",
            });

          const [activeClaim] = await tx
            .select({ id: claims.id })
            .from(claims)
            .where(
              and(
                eq(claims.reportId, item.id),
                eq(claims.requesterId, ctx.user.id),
                eq(claims.verificationPassed, 1),
                or(eq(claims.status, "pending"), eq(claims.status, "approved"))
              )
            )
            .limit(1);
          if (activeClaim)
            throw new TRPCError({
              code: "CONFLICT",
              message: "لديك طلب استلام قيد المتابعة لهذا الغرض بالفعل",
            });

          if (!verifyAnswer(input.answer, item.secretAnswerHash)) {
            await tx.insert(claims).values({
              reportId: item.id,
              requesterId: ctx.user.id,
              ownerId: item.ownerId,
              verificationPassed: 0,
              status: "rejected",
              message: "تعذر التحقق",
            });
            return { passed: false as const };
          }

          const created = await tx.insert(claims).values({
            reportId: item.id,
            requesterId: ctx.user.id,
            ownerId: item.ownerId,
            verificationPassed: 1,
            status: "pending",
            message: input.message ?? null,
          });
          const claimId = Number(created.lastInsertRowid);
          await tx.insert(notifications).values({
            userId: item.ownerId,
            reportId: item.id,
            claimId,
            kind: "claim_request",
            message: `يوجد طلب استلام موثّق للغرض «${item.title}»`,
          });
          await tx.insert(activityLogs).values({
            userId: ctx.user.id,
            reportId: item.id,
            action: "claim.submitted",
            summary: `تم تقديم طلب استلام للبلاغ #${item.id}`,
          });
          return { passed: true as const, claimId };
        });
        if (!outcome.passed)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "لم نتمكن من التحقق من الملكية بهذه الإجابة",
          });
        return { success: true, claimId: outcome.claimId };
      }),
    inbox: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb(await getDb());
      const rows = await db
        .select()
        .from(claims)
        .where(
          and(
            or(
              eq(claims.ownerId, ctx.user.id),
              eq(claims.requesterId, ctx.user.id)
            ),
            eq(claims.verificationPassed, 1)
          )
        )
        .limit(250);
      const statusPriority: Record<string, number> = {
        pending: 0,
        approved: 1,
        rejected: 2,
        completed: 3,
      };
      const orderedRows = prioritySchedule(
        rows,
        row => statusPriority[row.status] ?? 4,
        row => new Date(row.createdAt).getTime()
      );
      const out = [] as Array<{
        id: number;
        reportId: number;
        requesterId: number;
        ownerId: number;
        status: string;
        verificationPassed: boolean;
        message: string | null;
        createdAt: Date;
        report: ReturnType<typeof publicReport>;
      }>;
      for (const claim of orderedRows) {
        const [item] = await db
          .select()
          .from(reports)
          .where(eq(reports.id, claim.reportId))
          .limit(1);
        if (item)
          out.push({
            id: claim.id,
            reportId: claim.reportId,
            requesterId: claim.requesterId,
            ownerId: claim.ownerId,
            status: claim.status,
            verificationPassed: Boolean(claim.verificationPassed),
            message: claim.message,
            createdAt: claim.createdAt,
            report: publicReport(item),
          });
      }
      return out;
    }),
    review: protectedProcedure
      .input(
        z.object({
          claimId: z.number().int().positive(),
          decision: z.enum(["approved", "rejected"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [initialClaim] = await db
          .select({ reportId: claims.reportId })
          .from(claims)
          .where(eq(claims.id, input.claimId))
          .limit(1);
        if (!initialClaim)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "الطلب غير موجود",
          });

        await db.transaction(async tx => {
          const [item] = await tx
            .select({
              id: reports.id,
              ownerId: reports.ownerId,
              status: reports.status,
            })
            .from(reports)
            .where(eq(reports.id, initialClaim.reportId))
            .limit(1);
          const [claim] = await tx
            .select()
            .from(claims)
            .where(eq(claims.id, input.claimId))
            .limit(1);
          if (
            !claim ||
            claim.ownerId !== ctx.user.id ||
            !claim.verificationPassed
          )
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "الطلب غير موجود",
            });
          if (!item || item.ownerId !== ctx.user.id)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "البلاغ غير موجود",
            });
          if (claim.status !== "pending" || item.status !== "open")
            throw new TRPCError({
              code: "CONFLICT",
              message: "تمت مراجعة طلب لهذا الغرض أو تغيرت حالته",
            });

          await tx
            .update(claims)
            .set({ status: input.decision })
            .where(eq(claims.id, claim.id));
          if (input.decision === "approved") {
            await tx
              .update(reports)
              .set({ status: "pending" })
              .where(eq(reports.id, item.id));
            const competingClaims = await tx
              .select({ id: claims.id, requesterId: claims.requesterId })
              .from(claims)
              .where(
                and(
                  eq(claims.reportId, claim.reportId),
                  eq(claims.status, "pending"),
                  eq(claims.verificationPassed, 1)
                )
              );
            for (const other of competingClaims) {
              await tx
                .update(claims)
                .set({ status: "rejected" })
                .where(eq(claims.id, other.id));
              await tx.insert(notifications).values({
                userId: other.requesterId,
                reportId: claim.reportId,
                claimId: other.id,
                kind: "claim_rejected",
                message: "تم اختيار طلب استلام آخر لهذا الغرض؛ شكرًا لتفهمك",
              });
            }
          }
          await tx.insert(notifications).values({
            userId: claim.requesterId,
            reportId: claim.reportId,
            claimId: claim.id,
            kind: `claim_${input.decision}`,
            message:
              input.decision === "approved"
                ? "وافق صاحب البلاغ على طلب الاستلام؛ تواصلا لإتمام التسليم بأمان"
                : "لم يوافق صاحب البلاغ على طلب الاستلام",
          });
          await tx.insert(activityLogs).values({
            userId: ctx.user.id,
            reportId: claim.reportId,
            action: `claim.${input.decision}`,
            summary:
              input.decision === "approved"
                ? "تمت الموافقة على طلب الاستلام"
                : "تم رفض طلب الاستلام",
          });
        });
        return { success: true };
      }),
    complete: protectedProcedure
      .input(z.object({ claimId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [initialClaim] = await db
          .select({ reportId: claims.reportId })
          .from(claims)
          .where(eq(claims.id, input.claimId))
          .limit(1);
        if (!initialClaim)
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "لا يمكن إكمال هذا الطلب",
          });

        await db.transaction(async tx => {
          const [item] = await tx
            .select({
              id: reports.id,
              ownerId: reports.ownerId,
              status: reports.status,
            })
            .from(reports)
            .where(eq(reports.id, initialClaim.reportId))
            .limit(1);
          const [claim] = await tx
            .select()
            .from(claims)
            .where(eq(claims.id, input.claimId))
            .limit(1);
          if (
            !claim ||
            claim.ownerId !== ctx.user.id ||
            claim.status !== "approved" ||
            !claim.verificationPassed ||
            !item ||
            item.ownerId !== ctx.user.id ||
            item.status !== "pending"
          )
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "لا يمكن إكمال هذا الطلب",
            });
          await tx
            .update(claims)
            .set({ status: "completed" })
            .where(eq(claims.id, claim.id));
          await tx
            .update(reports)
            .set({ status: "returned" })
            .where(eq(reports.id, item.id));
          await tx.insert(notifications).values({
            userId: claim.requesterId,
            reportId: claim.reportId,
            claimId: claim.id,
            kind: "claim_completed",
            message: "تم تأكيد إعادة الغرض؛ شاركنا تقييمك للتجربة",
          });
          await tx.insert(activityLogs).values({
            userId: ctx.user.id,
            reportId: claim.reportId,
            action: "claim.completed",
            summary: "تم تأكيد إعادة الغرض لصاحبه",
          });
        });
        return { success: true };
      }),
    rate: protectedProcedure
      .input(
        z.object({
          claimId: z.number().int().positive(),
          score: z.number().int().min(1).max(5),
          comment: z.string().trim().max(500).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        const [claim] = await db
          .select()
          .from(claims)
          .where(eq(claims.id, input.claimId))
          .limit(1);
        if (
          !claim ||
          claim.requesterId !== ctx.user.id ||
          claim.status !== "completed"
        )
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "التقييم متاح بعد اكتمال التسليم",
          });
        const [existing] = await db
          .select()
          .from(ratings)
          .where(
            and(
              eq(ratings.claimId, claim.id),
              eq(ratings.reviewerId, ctx.user.id)
            )
          )
          .limit(1);
        if (existing)
          throw new TRPCError({
            code: "CONFLICT",
            message: "سبق تقييم هذا التسليم",
          });
        await db.insert(ratings).values({
          claimId: claim.id,
          reviewerId: ctx.user.id,
          score: input.score,
          comment: input.comment ?? null,
        });
        return { success: true };
      }),
  }),
  notification: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb(await getDb());
      return db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, ctx.user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(100);
    }),
    markRead: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        await db
          .update(notifications)
          .set({ isRead: 1 })
          .where(
            and(
              eq(notifications.id, input.id),
              eq(notifications.userId, ctx.user.id)
            )
          );
        return { success: true };
      }),
    markAllRead: protectedProcedure.mutation(async ({ ctx }) => {
      const db = requireDb(await getDb());
      await db
        .update(notifications)
        .set({ isRead: 1 })
        .where(eq(notifications.userId, ctx.user.id));
      return { success: true };
    }),
  }),
  profile: router({
    update: protectedProcedure
      .input(
        z.object({
          name: z.string().trim().min(2).max(120),
          email: z
            .string()
            .trim()
            .email()
            .max(320)
            .optional()
            .or(z.literal("")),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        await db
          .update(users)
          .set({ name: input.name, email: input.email || null })
          .where(eq(users.id, ctx.user.id));
        return { success: true };
      }),
    activity: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb(await getDb());
      const rows = await db
        .select()
        .from(activityLogs)
        .where(eq(activityLogs.userId, ctx.user.id))
        .orderBy(desc(activityLogs.createdAt))
        .limit(100);
      const history = new LinkedList<(typeof rows)[number]>();
      for (const row of rows) history.append(row);
      return history.toArray();
    }),
  }),
  admin: router({
    seedDemo: adminProcedure.mutation(async () => {
      const db = requireDb(await getDb());
      return seedDemoData(db);
    }),
    overview: adminProcedure.query(async () => {
      const db = requireDb(await getDb());
      const [reportCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(reports);
      const [userCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(users);
      const [claimCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(claims);
      const allReports = await db.select().from(reports).limit(1000);
      const byId = new AVLTree<number, (typeof allReports)[number]>(
        (a, b) => a - b
      );
      for (const row of allReports) byId.insert(row.id, row);
      const latest = byId
        .inOrder()
        .slice(-200)
        .reverse()
        .map(entry => publicReport(entry.value));
      return {
        reports: Number(reportCount?.count ?? 0),
        users: Number(userCount?.count ?? 0),
        claims: Number(claimCount?.count ?? 0),
        latest,
      };
    }),
    users: adminProcedure.query(async () => {
      const db = requireDb(await getDb());
      return db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
          lastSignedIn: users.lastSignedIn,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(300);
    }),
    setReportStatus: adminProcedure
      .input(
        z.object({
          reportId: z.number().int().positive(),
          status: z.enum(["open", "closed", "resolved"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = requireDb(await getDb());
        await db.transaction(async tx => {
          const [item] = await tx
            .select({
              id: reports.id,
              ownerId: reports.ownerId,
              title: reports.title,
              status: reports.status,
            })
            .from(reports)
            .where(eq(reports.id, input.reportId))
            .limit(1);
          if (!item)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "البلاغ غير موجود",
            });
          if (!["open", "closed", "resolved"].includes(item.status))
            throw new TRPCError({
              code: "CONFLICT",
              message:
                "لا يمكن تغيير حالة هذا البلاغ إداريًا بعد بدء التسليم أو إتمامه",
            });
          if (item.status === input.status) return;

          await tx
            .update(reports)
            .set({ status: input.status })
            .where(eq(reports.id, item.id));
          if (input.status !== "open") {
            const waiting = await tx
              .select({ id: claims.id, requesterId: claims.requesterId })
              .from(claims)
              .where(
                and(
                  eq(claims.reportId, item.id),
                  eq(claims.status, "pending"),
                  eq(claims.verificationPassed, 1)
                )
              );
            for (const claim of waiting) {
              await tx
                .update(claims)
                .set({ status: "rejected" })
                .where(eq(claims.id, claim.id));
              await tx.insert(notifications).values({
                userId: claim.requesterId,
                reportId: item.id,
                claimId: claim.id,
                kind: "claim_rejected",
                message:
                  "أُغلق البلاغ قبل اكتمال طلب الاستلام؛ راجع صاحب البلاغ أو الإدارة",
              });
            }
          }

          const statusLabel =
            input.status === "open"
              ? "مفتوح"
              : input.status === "closed"
                ? "مغلق"
                : "تم الحل";
          await tx.insert(activityLogs).values({
            userId: ctx.user.id,
            reportId: input.reportId,
            action: "admin.report_status",
            summary: `غيّر المدير حالة البلاغ «${item.title}» إلى ${statusLabel}`,
          });
          await tx.insert(notifications).values({
            userId: item.ownerId,
            reportId: input.reportId,
            kind: "admin_report_status",
            message: `تم تحديث حالة بلاغك «${item.title}» إلى ${statusLabel} بواسطة الإدارة`,
          });
        });
        return { success: true };
      }),
    changeRole: adminProcedure
      .input(
        z.object({
          userId: z.number().int().positive(),
          role: z.enum(["user", "admin"]),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (ctx.user.id === input.userId && input.role !== "admin")
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "لا يمكن إزالة صلاحية الإدارة عن حسابك الحالي",
          });
        const db = requireDb(await getDb());
        await db
          .update(users)
          .set({ role: input.role })
          .where(eq(users.id, input.userId));
        return { success: true };
      }),
  }),
});

export type AppRouter = typeof appRouter;
