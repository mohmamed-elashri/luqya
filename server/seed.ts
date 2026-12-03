import { eq, inArray } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "../drizzle/schema";
import { activityLogs, claims, notifications, reports, users } from "../drizzle/schema";
import { hashAnswer, hashPassword } from "./security";

type Db = LibSQLDatabase<typeof schema>;

export const DEMO_PASSWORD = "demo12345";

const DEMO_USERS = [
  { username: "demo.sara", name: "سارة أحمد" },
  { username: "demo.omar", name: "عمر خالد" },
  { username: "demo.mona", name: "منى حسن" },
] as const;

type Seed = {
  kind: "lost" | "found";
  owner: 0 | 1 | 2;
  title: string;
  category: string;
  itemType: string;
  color: string;
  description: string;
  locationLabel: string;
  lat: number;
  lng: number;
  daysAgo: number;
  status?: "open" | "pending" | "returned";
  secret?: { q: string; a: string };
};

// Each lost/found pair shares category, item type, color and a nearby place,
// so the matching page, the map and the similarity graph all have something to show.
const SEEDS: Seed[] = [
  { kind: "lost", owner: 0, title: "محفظة جلد بنية", category: "Wallets", itemType: "محفظة", color: "بني", description: "محفظة جلد بنية فيها بطاقة جامعية وبعض الأوراق، ضاعت قرب كلية الهندسة.", locationLabel: "جامعة القاهرة - كلية الهندسة", lat: 30.0267, lng: 31.2092, daysAgo: 3 },
  { kind: "found", owner: 1, title: "محفظة بنية معثور عليها", category: "Wallets", itemType: "محفظة", color: "بني", description: "وجدت محفظة جلد بنية بجوار بوابة الجامعة، سلمتها لأمن الكلية.", locationLabel: "جامعة القاهرة - البوابة الرئيسية", lat: 30.0284, lng: 31.2100, daysAgo: 2, secret: { q: "ما اسم صاحب البطاقة الجامعية؟", a: "سارة" } },
  { kind: "lost", owner: 1, title: "سماعات لاسلكية سوداء", category: "Electronics", itemType: "سماعات", color: "أسود", description: "سماعات بلوتوث سوداء داخل علبة شحن صغيرة، فُقدت في المترو.", locationLabel: "محطة السادات - القاهرة", lat: 30.0444, lng: 31.2357, daysAgo: 4 },
  { kind: "found", owner: 2, title: "سماعات بلوتوث سوداء", category: "Electronics", itemType: "سماعات", color: "أسود", description: "عُثر على سماعات سوداء مع علبة شحن على مقعد في محطة المترو.", locationLabel: "ميدان التحرير - القاهرة", lat: 30.0459, lng: 31.2243, daysAgo: 3, secret: { q: "ما الاسم المكتوب على علبة الشحن؟", a: "عمر" } },
  { kind: "lost", owner: 2, title: "مفاتيح سيارة مع ميدالية زرقاء", category: "Keys", itemType: "مفاتيح", color: "أزرق", description: "ثلاثة مفاتيح ومعها ميدالية زرقاء على شكل نجمة.", locationLabel: "جامعة المنصورة - كلية الطب", lat: 31.0454, lng: 31.3550, daysAgo: 5 },
  { kind: "found", owner: 0, title: "مفاتيح بميدالية زرقاء", category: "Keys", itemType: "مفاتيح", color: "أزرق", description: "مفاتيح مع ميدالية زرقاء وُجدت في موقف السيارات.", locationLabel: "جامعة المنصورة - موقف السيارات", lat: 31.0440, lng: 31.3565, daysAgo: 4, status: "pending", secret: { q: "كم عدد المفاتيح؟", a: "ثلاثة" } },
  { kind: "lost", owner: 0, title: "حقيبة ظهر رمادية", category: "Bags", itemType: "حقيبة ظهر", color: "رمادي", description: "حقيبة ظهر رمادية فيها لابتوب وكتب دراسية.", locationLabel: "المعادي - كورنيش النيل", lat: 29.9602, lng: 31.2569, daysAgo: 1 },
  { kind: "found", owner: 2, title: "حقيبة ظهر رمادية في الكافيه", category: "Bags", itemType: "حقيبة ظهر", color: "رمادي", description: "حقيبة رمادية تُركت على طاولة في كافيه على الكورنيش.", locationLabel: "المعادي - شارع 9", lat: 29.9615, lng: 31.2590, daysAgo: 1, secret: { q: "ما نوع اللابتوب داخل الحقيبة؟", a: "ديل" } },
  { kind: "lost", owner: 1, title: "كتاب هياكل البيانات", category: "Books", itemType: "كتاب", color: "أحمر", description: "كتاب هياكل البيانات بغلاف أحمر وعليه ملاحظات بالقلم الرصاص.", locationLabel: "مكتبة جامعة المنصورة", lat: 31.0460, lng: 31.3540, daysAgo: 6 },
  { kind: "found", owner: 2, title: "كتاب بغلاف أحمر", category: "Books", itemType: "كتاب", color: "أحمر", description: "كتاب جامعي بغلاف أحمر وُجد في قاعة المطالعة.", locationLabel: "المنصورة - المشاية", lat: 31.0364, lng: 31.3807, daysAgo: 5, secret: { q: "ما عنوان أول فصل؟", a: "المصفوفات" } },
  { kind: "found", owner: 1, title: "ساعة يد ذهبية", category: "Accessories", itemType: "ساعة", color: "ذهبي", description: "ساعة يد ذهبية بسوار معدني وُجدت في الحمام العام للمول.", locationLabel: "سيتي ستارز - مدينة نصر", lat: 30.0731, lng: 31.3458, daysAgo: 2, secret: { q: "ما الرقم المحفور خلف الساعة؟", a: "٤٧" } },
  { kind: "lost", owner: 2, title: "نظارة طبية سوداء", category: "Accessories", itemType: "نظارة", color: "أسود", description: "نظارة طبية بإطار أسود سميك داخل جراب أسود.", locationLabel: "الدقي - القاهرة", lat: 30.0382, lng: 31.2120, daysAgo: 7 },
  { kind: "found", owner: 0, title: "شاحن لابتوب أبيض", category: "Electronics", itemType: "شاحن", color: "أبيض", description: "شاحن لابتوب أبيض بسلك طويل وُجد في قاعة المحاضرات.", locationLabel: "جامعة القاهرة - قاعة 3", lat: 30.0270, lng: 31.2085, daysAgo: 8, status: "returned", secret: { q: "ما ماركة الشاحن؟", a: "لينوفو" } },
];

export type SeedResult = { created: boolean; reports: number; claims: number; users: number };

// Safe to run twice: if the demo accounts already exist, nothing is inserted.
export async function seedDemoData(db: Db): Promise<SeedResult> {
  const openIds = DEMO_USERS.map(u => `local:${u.username}`);
  const existing = await db.select({ id: users.id }).from(users).where(inArray(users.openId, openIds));
  if (existing.length > 0) return { created: false, reports: 0, claims: 0, users: 0 };

  return db.transaction(async tx => {
    const ids: number[] = [];
    for (const u of DEMO_USERS) {
      const res = await tx.insert(users).values({
        openId: `local:${u.username}`,
        username: u.username,
        name: u.name,
        loginMethod: "demo",
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: "user",
      });
      ids.push(Number(res.lastInsertRowid));
    }
    const day = 24 * 60 * 60 * 1000;
    const reportIds: number[] = [];
    for (const s of SEEDS) {
      const occurredAt = new Date(Date.now() - s.daysAgo * day);
      const res = await tx.insert(reports).values({
        ownerId: ids[s.owner],
        kind: s.kind,
        title: s.title,
        category: s.category,
        itemType: s.itemType,
        color: s.color,
        description: s.description,
        locationLabel: s.locationLabel,
        lat: s.lat,
        lng: s.lng,
        occurredAt,
        createdAt: occurredAt,
        status: s.status ?? "open",
        secretQuestion: s.kind === "found" ? (s.secret?.q ?? null) : null,
        secretAnswerHash: s.kind === "found" ? hashAnswer(s.secret?.a ?? "") : null,
      });
      const id = Number(res.lastInsertRowid);
      reportIds.push(id);
      await tx.insert(activityLogs).values({
        userId: ids[s.owner],
        reportId: id,
        action: "report.created",
        summary: `تم إنشاء بلاغ ${s.kind === "lost" ? "مفقود" : "معثور"}: ${s.title}`,
      });
    }

    // Claim 1: pending request on the found keys (index 5, owner demo.sara) by their loser demo.mona.
    const keysFound = SEEDS.findIndex(s => s.title === "مفاتيح بميدالية زرقاء");
    const c1 = await tx.insert(claims).values({
      reportId: reportIds[keysFound],
      requesterId: ids[2],
      ownerId: ids[SEEDS[keysFound].owner],
      verificationPassed: 1,
      status: "pending",
      message: "هذه مفاتيحي، أستطيع وصف الميدالية.",
    });
    await tx.insert(notifications).values({
      userId: ids[SEEDS[keysFound].owner],
      reportId: reportIds[keysFound],
      claimId: Number(c1.lastInsertRowid),
      kind: "claim_request",
      message: `يوجد طلب استلام موثّق للغرض «${SEEDS[keysFound].title}»`,
    });
    // Claim 2: finished hand-over of the charger.
    const charger = SEEDS.findIndex(s => s.title === "شاحن لابتوب أبيض");
    await tx.insert(claims).values({
      reportId: reportIds[charger],
      requesterId: ids[1],
      ownerId: ids[SEEDS[charger].owner],
      verificationPassed: 1,
      status: "completed",
      message: "الشاحن بتاعي، شكرًا.",
    });
    return { created: true, reports: SEEDS.length, claims: 2, users: DEMO_USERS.length };
  });
}

export function seedSummary() {
  return { demoUsers: DEMO_USERS.map(u => u.username), password: DEMO_PASSWORD };
}
