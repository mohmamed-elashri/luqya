import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lostfound-test-"));
process.env.DATABASE_PATH = path.join(tmp, "test.db");
process.env.UPLOADS_DIR = path.join(tmp, "uploads");

type Cookie = { name: string; value: string };
function makeCtx(user: TrpcContext["user"] = null) {
  const cookies: Cookie[] = [];
  const ctx = {
    user,
    req: { protocol: "http", headers: {} },
    res: {
      cookie: (name: string, value: string) => cookies.push({ name, value }),
      clearCookie: () => {},
    },
  } as unknown as TrpcContext;
  return { ctx, cookies };
}

let appRouter: typeof import("./routers").appRouter;
let sdk: typeof import("./_core/sdk").sdk;
let db: typeof import("./db");
beforeAll(async () => {
  ({ appRouter } = await import("./routers"));
  ({ sdk } = await import("./_core/sdk"));
  db = await import("./db");
});

async function userCtx(username: string) {
  const u = await db.getUserByUsername(username);
  return makeCtx(u!).ctx;
}

describe("local SQLite + username/password auth", () => {
  it("registers, issues a session cookie, hides the password hash, and logs in", async () => {
    const { ctx, cookies } = makeCtx();
    await appRouter.createCaller(ctx).auth.register({ username: "Alice", password: "password123", name: "Alice" });
    expect(cookies).toHaveLength(1);
    const session = await sdk.verifySession(cookies[0].value);
    expect(session?.openId).toBe("local:alice");

    const me = await appRouter.createCaller(await userCtx("alice")).auth.me();
    expect(me).toMatchObject({ username: "alice", role: "admin" });
    expect(me).not.toHaveProperty("passwordHash");

    const again = makeCtx();
    await appRouter.createCaller(again.ctx).auth.login({ username: "alice", password: "password123" });
    expect(again.cookies).toHaveLength(1);
  });

  it("rejects wrong passwords, unknown users and duplicate usernames", async () => {
    const caller = appRouter.createCaller(makeCtx().ctx);
    await expect(caller.auth.login({ username: "alice", password: "nope" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.auth.login({ username: "ghost", password: "password123" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.auth.register({ username: "alice", password: "password123" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(caller.auth.register({ username: "bob", password: "short" })).rejects.toThrow();
  });

  it("creates, lists and claims a report end to end on SQLite", async () => {
    await appRouter.createCaller(makeCtx().ctx).auth.register({ username: "bob", password: "password123" });
    const alice = appRouter.createCaller(await userCtx("alice"));
    const bob = appRouter.createCaller(await userCtx("bob"));
    const base = {
      category: "إلكترونيات",
      itemType: "سماعة",
      color: "أسود",
      description: "سماعة لاسلكية سوداء",
      locationLabel: "مكتبة الجامعة",
      occurredAt: new Date().toISOString(),
    };
    await alice.report.create({ ...base, kind: "found", title: "سماعة معثور عليها", secretQuestion: "ما العلامة؟", secretAnswer: "خدش" });
    const list = await bob.report.list({ kind: "found", sort: "newest" });
    expect(list.length).toBe(1);
    const reportId = (list[0] as { id: number }).id;

    await expect(bob.claim.submit({ reportId, answer: "غلط" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const ok = await bob.claim.submit({ reportId, answer: "خدش" });
    expect(ok).toMatchObject({ claimId: expect.any(Number) });
    const review = await alice.claim.review({ claimId: (ok as { claimId: number }).claimId, decision: "approved" });
    expect(review).toBeTruthy();
  });
});

describe("first admin and demo seed", () => {
  it("first registered account is admin, later ones are not", async () => {
    const alice = await db.getUserByUsername("alice");
    const bob = await db.getUserByUsername("bob");
    expect(alice?.role).toBe("admin");
    expect(bob?.role).toBe("user");
  });

  it("seedDemoData fills the app, is idempotent, and produces matches", async () => {
    const { seedDemoData } = await import("./seed");
    const database = (await db.getDb())!;
    const first = await seedDemoData(database);
    expect(first).toMatchObject({ created: true, reports: 13, claims: 2, users: 3 });
    const second = await seedDemoData(database);
    expect(second.created).toBe(false);
    const caller = appRouter.createCaller(makeCtx().ctx);
    const matches = await caller.report.matches({});
    expect(matches.length).toBeGreaterThan(0);
    const list = await caller.report.list({ sort: "newest" });
    expect(list.length).toBe(11); // 2 of the 13 are pending/returned
    const admin = appRouter.createCaller(await userCtx("alice"));
    expect((await admin.admin.overview()).claims).toBeGreaterThanOrEqual(2);
    expect((await admin.admin.seedDemo()).created).toBe(false);
    await expect(appRouter.createCaller(await userCtx("bob")).admin.seedDemo()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("review fixes", () => {
  const base = {
    category: "Other",
    itemType: "غرض",
    color: "أسود",
    description: "وصف كافي للاختبار",
    locationLabel: "القاهرة",
    occurredAt: new Date().toISOString(),
  };
  it("rejects files whose bytes are not the declared image type", async () => {
    const caller = appRouter.createCaller(await userCtx("alice"));
    const fake = "data:image/png;base64," + Buffer.from("<html>not an image</html>").toString("base64");
    await expect(
      caller.report.create({ kind: "lost", title: "صورة مزيفة", ...base, imageData: fake })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("does not let an owner close a report that is already being handed over", async () => {
    const owner = appRouter.createCaller(await userCtx("alice"));
    const { id } = await owner.report.create({
      kind: "found", title: "غرض للإغلاق", ...base, secretQuestion: "س؟", secretAnswer: "ج",
    });
    const database = (await db.getDb())!;
    const { reports } = await import("../drizzle/schema");
    const { eq } = await import("drizzle-orm");
    await database.update(reports).set({ status: "pending" }).where(eq(reports.id, id));
    await expect(owner.report.close({ id })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
