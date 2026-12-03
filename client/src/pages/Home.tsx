import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  Compass,
  Filter,
  HeartHandshake,
  Image as ImageIcon,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Package,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  Watch,
  X,
  KeyRound,
  ChartNoAxesColumnIncreasing,
  Building2,
  Laptop,
  BookOpen,
  Smartphone,
  CircleHelp,
  RotateCcw,
  ArrowUpDown,
  SlidersHorizontal,
  Undo2,
  Redo2,
  CheckCircle2,
  CircleDashed,
  CircleX,
  Upload,
  Star,
  GitCompareArrows,
  Gauge,
  Footprints,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useTheme } from "@/contexts/ThemeContext";
import { startLogin } from "@/const";
import { useAuth } from "@/_core/hooks/useAuth";
import type { MatchableReport } from "@shared/algorithms";
import {
  AVLTree,
  BinarySearchTree,
  DynamicArray,
  Graph,
  HashTable,
  LinkedList,
  PriorityQueue,
  Queue,
  Stack,
  Trie,
  binarySearchById,
  linearSearch,
  mergeSort,
} from "@shared/algorithms";

type UndoEntry = {
  label: string;
  undo: () => Promise<unknown>;
  redo: () => Promise<unknown>;
};
type PageKey =
  | "dashboard"
  | "lost"
  | "found"
  | "matching"
  | "search"
  | "claims"
  | "notifications"
  | "mine"
  | "map"
  | "analytics"
  | "algorithms"
  | "admin"
  | "settings";
const navSections = [
  {
    title: "مساحة العمل",
    links: [
      { id: "dashboard", label: "نظرة عامة", icon: LayoutDashboard, path: "/" },
      { id: "lost", label: "المفقودات", icon: Search, path: "/lost" },
      { id: "found", label: "المعثرات", icon: Package, path: "/found" },
      {
        id: "matching",
        label: "المطابقات الذكية",
        icon: Sparkles,
        path: "/matching",
        badge: "AI",
      },
      {
        id: "search",
        label: "بحث متقدم",
        icon: SlidersHorizontal,
        path: "/search",
      },
    ],
  },
  {
    title: "المتابعة",
    links: [
      {
        id: "mine",
        label: "بلاغاتي",
        icon: BriefcaseBusiness,
        path: "/my-reports",
      },
      {
        id: "claims",
        label: "طلبات الاستلام",
        icon: HeartHandshake,
        path: "/claims",
      },
      {
        id: "notifications",
        label: "الإشعارات",
        icon: Bell,
        path: "/notifications",
      },
    ],
  },
  {
    title: "الاستكشاف",
    links: [
      { id: "map", label: "خريطة البلاغات", icon: MapPin, path: "/map" },
      {
        id: "analytics",
        label: "التحليلات",
        icon: ChartNoAxesColumnIncreasing,
        path: "/analytics",
      },
      {
        id: "algorithms",
        label: "مختبر الخوارزميات",
        icon: BookOpenCheck,
        path: "/algorithms",
      },
    ],
  },
];
const pageLabels: Record<string, string> = {
  "/": "نظرة عامة",
  "/lost": "الأشياء المفقودة",
  "/found": "الأشياء المعثورة",
  "/matching": "المطابقات الذكية",
  "/search": "بحث متقدم",
  "/claims": "طلبات الاستلام",
  "/notifications": "الإشعارات",
  "/my-reports": "بلاغاتي",
  "/map": "خريطة البلاغات",
  "/analytics": "التحليلات",
  "/algorithms": "مختبر الخوارزميات",
  "/admin": "لوحة الإدارة",
  "/settings": "الإعدادات",
};
const categories = [
  "Electronics",
  "Bags",
  "Keys",
  "Wallets",
  "Books",
  "Accessories",
  "Other",
];
const categoryArabic: Record<string, string> = {
  Electronics: "إلكترونيات",
  Bags: "حقائب",
  Keys: "مفاتيح",
  Wallets: "محافظ",
  Books: "كتب",
  Accessories: "إكسسوارات",
  Other: "أخرى",
};
const statusArabic: Record<string, string> = {
  open: "مفتوح",
  pending: "قيد التسليم",
  returned: "تمت الإعادة",
  resolved: "تم الحل",
  closed: "مغلق",
  pending_claim: "بانتظار المراجعة",
  approved: "مقبول",
  rejected: "مرفوض",
  completed: "مكتمل",
};
const dateFormat = new Intl.DateTimeFormat("ar-EG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const itemIcon: Record<string, typeof Wallet> = {
  Electronics: Laptop,
  Bags: BriefcaseBusiness,
  Keys: KeyRound,
  Wallets: Wallet,
  Books: BookOpen,
  Accessories: Watch,
  Other: Package,
};
function dateText(value: string | Date) {
  try {
    return dateFormat.format(new Date(value));
  } catch {
    return "—";
  }
}
function usePage(path: string): PageKey {
  const exact = path.split("?")[0];
  if (exact === "/") return "dashboard";
  if (exact.startsWith("/new/") || exact.startsWith("/reports/"))
    return "dashboard";
  const hit = navSections
    .flatMap(section => section.links)
    .find(link => link.path === exact);
  return (hit?.id as PageKey) ?? ((exact.slice(1) as PageKey) || "dashboard");
}

function PageHeading({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow || "مساحة المفقودات والمعثورات"}</div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && <div className="heading-actions">{action}</div>}
    </div>
  );
}
function EmptyState({
  icon: Icon = Package,
  title,
  description,
  action,
}: {
  icon?: typeof Package;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <Icon size={22} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
function ReportCard({
  item,
  onOpen,
  onClaim,
  ownerAction,
}: {
  item: any;
  onOpen: () => void;
  onClaim?: () => void;
  ownerAction?: React.ReactNode;
}) {
  const Icon = itemIcon[item.category] || Package;
  return (
    <article
      className="report-card"
      onClick={onOpen}
      role="button"
      tabIndex={0}
      onKeyDown={event => event.key === "Enter" && onOpen()}
    >
      <div className={`report-art ${item.category?.toLowerCase()}`}>
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="صورة الغرض" />
        ) : (
          <>
            <span className="art-orbit orbit-one" />
            <span className="art-orbit orbit-two" />
            <Icon size={34} strokeWidth={1.5} />
          </>
        )}
        <span className={`kind-pill ${item.kind}`}>
          {item.kind === "lost" ? "مفقود" : "تم العثور عليه"}
        </span>
      </div>
      <div className="report-body">
        <div className="report-title-row">
          <div>
            <span className="category-label">
              {categoryArabic[item.category] || item.category}
            </span>
            <h3>{item.title}</h3>
          </div>
          <span className="report-id">#{String(item.id).padStart(4, "0")}</span>
        </div>
        <div className="report-meta">
          <span>
            <MapPin size={13} />
            {item.locationLabel || "موقع غير محدد"}
          </span>
          <span>
            <CalendarDays size={13} />
            {dateText(item.occurredAt)}
          </span>
        </div>
        <p className="report-description">{item.description}</p>
        <div className="report-footer">
          <span
            className="color-dot"
            style={{ background: colorCss(item.color) }}
          />
          {item.color}
          <span className="footer-spacer" />
          {ownerAction ||
            (onClaim && item.kind === "found" ? (
              <button
                className="text-action"
                onClick={event => {
                  event.stopPropagation();
                  onClaim();
                }}
              >
                طلب استلام <ArrowLeft size={14} />
              </button>
            ) : (
              <span className="open-state">
                <i /> متاح
              </span>
            ))}
        </div>
      </div>
    </article>
  );
}
function colorCss(value: string) {
  const map: Record<string, string> = {
    أسود: "#24272c",
    أبيض: "#ece9e2",
    أحمر: "#bd5656",
    أزرق: "#477bb1",
    أخضر: "#4b977a",
    رمادي: "#8b8d8d",
    بني: "#936b50",
    ذهبي: "#c8a95c",
    black: "#24272c",
    white: "#ece9e2",
    blue: "#477bb1",
    red: "#bd5656",
    green: "#4b977a",
  };
  return map[value] || "#78a89b";
}
function Metric({
  label,
  value,
  hint,
  icon: Icon,
  tone = "teal",
}: {
  label: string;
  value: string | number;
  hint: string;
  icon: typeof Package;
  tone?: string;
}) {
  return (
    <div className="metric-card">
      <div className="metric-top">
        <span>{label}</span>
        <span className={`metric-icon ${tone}`}>
          <Icon size={18} />
        </span>
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-hint">
        <TrendingUp size={13} />
        {hint}
      </div>
    </div>
  );
}
function MatchCard({ row, open }: { row: any; open: (id: number) => void }) {
  const item = row.found || row.report;
  const factors = row.factors || [];
  return (
    <article className="match-card" onClick={() => open(item.id)}>
      <div className="match-score">
        <strong>{row.score}%</strong>
        <span>تطابق</span>
        <div className="score-track">
          <i style={{ width: `${row.score}%` }} />
        </div>
      </div>
      <div className="match-main">
        <div className="match-label">
          <Sparkles size={15} /> مطابقة محتملة{" "}
          <span>#{String(item.id).padStart(4, "0")}</span>
        </div>
        <h3>
          {row.lost ? `${row.lost.title} ↔ ${row.found.title}` : item.title}
        </h3>
        <p>
          {row.lost
            ? `${row.lost.locationLabel} • ${dateText(row.lost.occurredAt)}`
            : `${item.locationLabel} • ${dateText(item.occurredAt)}`}
        </p>
        <div className="match-reasons">
          {factors.slice(0, 3).map((factor: any) => (
            <span key={factor.key}>
              <Check size={12} />
              {factor.label}
            </span>
          ))}
        </div>
      </div>
      <button className="icon-button subtle" aria-label="عرض المطابقة">
        <ArrowLeft size={17} />
      </button>
    </article>
  );
}

function NewReportForm({
  kind,
  initial,
  onCancel,
  onDone,
  signedIn,
}: {
  kind: "lost" | "found";
  initial?: any;
  onCancel: () => void;
  onDone: (data: any) => Promise<void>;
  signedIn: boolean;
}) {
  const [title, setTitle] = useState(initial?.title || "");
  const [category, setCategory] = useState(initial?.category || "Electronics");
  const [itemType, setItemType] = useState(initial?.itemType || "");
  const [color, setColor] = useState(initial?.color || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [locationLabel, setLocationLabel] = useState(
    initial?.locationLabel || ""
  );
  const [occurredAt, setOccurredAt] = useState(
    initial?.occurredAt
      ? new Date(initial.occurredAt).toISOString().slice(0, 16)
      : new Date().toISOString().slice(0, 16)
  );
  const [secretQuestion, setSecretQuestion] = useState(
    initial?.secretQuestion || ""
  );
  const [secretAnswer, setSecretAnswer] = useState("");
  const [lat, setLat] = useState(initial?.lat ?? "");
  const [lng, setLng] = useState(initial?.lng ?? "");
  const [imageData, setImageData] = useState("");
  const [preview, setPreview] = useState(initial?.imageUrl || "");
  const [busy, setBusy] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!signedIn) {
      toast.info("سجّلي الدخول أولًا لحفظ البلاغ");
      startLogin();
      return;
    }
    setBusy(true);
    try {
      await onDone({
        kind,
        title,
        category,
        itemType,
        color,
        description,
        locationLabel,
        occurredAt: new Date(occurredAt).toISOString(),
        lat: lat === "" ? null : Number(lat),
        lng: lng === "" ? null : Number(lng),
        secretQuestion: secretQuestion || undefined,
        secretAnswer: secretAnswer || undefined,
        imageData: imageData || undefined,
      });
    } finally {
      setBusy(false);
    }
  };
  const chooseImage = (file?: File) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("حجم الصورة يجب ألا يتجاوز 2 ميجابايت");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("اختاري صورة JPG أو PNG أو WebP");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result);
      setImageData(data);
      setPreview(data);
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="form-page">
      <PageHeading
        eyebrow={initial ? "تعديل البلاغ" : "بلاغ جديد"}
        title={
          initial
            ? "تحديث تفاصيل الغرض"
            : kind === "lost"
              ? "أبلغي عن غرض مفقود"
              : "سجّلي غرضًا عُثر عليه"
        }
        subtitle="كلما كانت المعلومات العامة أوضح، زادت فرصة عودة الغرض لصاحبه."
        action={
          <button className="button secondary" onClick={onCancel}>
            <ArrowRight size={16} /> رجوع
          </button>
        }
      />
      {!signedIn && (
        <div className="notice-banner">
          <ShieldCheck size={18} />
          <span>
            يمكنك تصفح البلاغات، لكن يلزم تسجيل الدخول لإضافة بلاغ وحفظه.
          </span>
          <button className="text-action" onClick={() => startLogin()}>
            تسجيل الدخول
          </button>
        </div>
      )}
      <form className="form-layout" onSubmit={submit}>
        <section className="panel form-panel">
          <div className="panel-title">
            <div>
              <span className="eyebrow">معلومات عامة</span>
              <h2>ما الذي نحتاج معرفته؟</h2>
            </div>
            <span className="required-note">* حقول مطلوبة</span>
          </div>
          <label className="field-label">
            اسم الغرض *
            <input
              required
              minLength={2}
              maxLength={160}
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="مثال: سماعة لاسلكية سوداء"
            />
          </label>
          <div className="field-grid">
            <label className="field-label">
              الفئة *
              <select
                value={category}
                onChange={e => setCategory(e.target.value)}
              >
                {categories.map(cat => (
                  <option key={cat} value={cat}>
                    {categoryArabic[cat]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field-label">
              النوع/الماركة *
              <input
                required
                value={itemType}
                onChange={e => setItemType(e.target.value)}
                placeholder="مثال: سماعة AirPods"
              />
            </label>
          </div>
          <div className="field-grid">
            <label className="field-label">
              اللون *
              <input
                required
                value={color}
                onChange={e => setColor(e.target.value)}
                placeholder="مثال: أسود"
              />
            </label>
            <label className="field-label">
              المكان *
              <div className="input-with-icon">
                <MapPin size={16} />
                <input
                  required
                  value={locationLabel}
                  onChange={e => setLocationLabel(e.target.value)}
                  placeholder="الحي أو معلم قريب، لا تكتبي العنوان الدقيق"
                />
              </div>
            </label>
          </div>
          <label className="field-label">
            وصف عام *
            <textarea
              required
              minLength={8}
              rows={4}
              maxLength={2000}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="اكتبي وصفًا يساعد على التعرف على الغرض دون كشف علامة سرية خاصة..."
            />
            <small>{description.length}/2000</small>
          </label>
          <div className="field-grid">
            <label className="field-label">
              تاريخ الفقد/العثور *
              <input
                required
                type="datetime-local"
                value={occurredAt}
                onChange={e => setOccurredAt(e.target.value)}
              />
            </label>
            <label className="field-label">
              صورة (اختياري)
              <label className="upload-control">
                <Upload size={16} />
                <span>{preview ? "تغيير الصورة" : "اختاري صورة للغرض"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={e => chooseImage(e.target.files?.[0])}
                />
              </label>
            </label>
          </div>
          {preview && (
            <div className="image-preview">
              <img src={preview} alt="معاينة الغرض" />
              <button
                type="button"
                className="icon-button"
                onClick={() => {
                  setPreview("");
                  setImageData("");
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <details className="advanced-fields">
            <summary>
              <MapPin size={15} /> إحداثيات الخريطة (اختياري)
            </summary>
            <p>
              تُستخدم لتقريب المسافة فقط، ويُعرض الموقع العام لا النقطة الدقيقة.
            </p>
            <div className="field-grid">
              <label className="field-label">
                Latitude
                <input
                  type="number"
                  min="-90"
                  max="90"
                  step="any"
                  value={lat}
                  onChange={e => setLat(e.target.value)}
                  placeholder="30.0444"
                />
              </label>
              <label className="field-label">
                Longitude
                <input
                  type="number"
                  min="-180"
                  max="180"
                  step="any"
                  value={lng}
                  onChange={e => setLng(e.target.value)}
                  placeholder="31.2357"
                />
              </label>
            </div>
          </details>
          {kind === "found" && (
            <div className="verification-box">
              <div className="verification-head">
                <span className="verification-icon">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <strong>تفاصيل تحقق سرية</strong>
                  <p>
                    لن تظهر في البلاغ العام. سيجيب عنها المطالب لإثبات الملكية.
                  </p>
                </div>
              </div>
              <label className="field-label">
                سؤال التحقق *
                <input
                  required
                  value={secretQuestion}
                  onChange={e => setSecretQuestion(e.target.value)}
                  placeholder="مثال: ما الملصق الموجود على الغطاء؟"
                />
              </label>
              <label className="field-label">
                {initial ? "الإجابة السرية (اتركيها فارغة للإبقاء على الحالية)" : "الإجابة السرية *"}
                <input
                  required={!initial}
                  value={secretAnswer}
                  onChange={e => setSecretAnswer(e.target.value)}
                  placeholder="لا تذكري الإجابة في الوصف العام"
                />
              </label>
            </div>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onCancel}
            >
              إلغاء
            </button>
            <button className="button primary" disabled={busy}>
              {busy ? <span className="spinner" /> : <Check size={16} />}{" "}
              {initial ? "حفظ التعديلات" : "نشر البلاغ"}
            </button>
          </div>
        </section>
        <aside className="panel form-aside">
          <div className="aside-art">
            <div className="aside-ring" />
            <Compass size={36} />
            <span>LF</span>
          </div>
          <span className="eyebrow">نصيحة للسلامة</span>
          <h3>احمي التفاصيل المميزة</h3>
          <p>
            اكتبي في الوصف ما يساعد على البحث، واحتفظي بعلامة مميزة واحدة على
            الأقل للتحقق الخاص. لا تنشري رقمًا تسلسليًا أو عنوانًا دقيقًا.
          </p>
          <div className="aside-steps">
            <span>
              <i>1</i> اكتبي وصفًا عامًا
            </span>
            <span>
              <i>2</i> أضيفي سؤال تحقق
            </span>
            <span>
              <i>3</i> راجعي طلب الاستلام
            </span>
          </div>
        </aside>
      </form>
    </div>
  );
}

function MapCanvas({ items }: { items: any[] }) {
  const [mapError, setMapError] = useState("");
  const nodeRef = useRef<HTMLDivElement>(null);
  const points = items.filter(item => item.lat != null && item.lng != null);
  const hasGeo = points.length > 0;
  useEffect(() => {
    if (!hasGeo || !nodeRef.current) return;
    let map: L.Map | null = null;
    try {
      map = L.map(nodeRef.current, { zoomControl: true }).setView(
        [points[0].lat, points[0].lng],
        11
      );
      const tiles = L.tileLayer(
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }
      ).addTo(map);
      tiles.on("tileerror", () =>
        setMapError("تعذر تحميل بعض بلاطات الخريطة. تأكد من الاتصال بالإنترنت.")
      );
      const bounds: L.LatLngTuple[] = [];
      for (const item of points) {
        const m = L.circleMarker([item.lat, item.lng], {
          radius: 9,
          weight: 2,
          color: "#ffffff",
          fillColor: item.kind === "lost" ? "#d87961" : "#247a6a",
          fillOpacity: 1,
        }).addTo(map);
        const label = document.createElement("a");
        label.href = `/reports/${item.id}`;
        label.textContent = `${item.kind === "lost" ? "مفقود" : "معثور عليه"}: ${item.title}`;
        m.bindPopup(label);
        bounds.push([item.lat, item.lng]);
      }
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    } catch {
      setMapError("تعذر تشغيل الخريطة.");
    }
    return () => {
      map?.remove();
    };
  }, [items]);
  return (
    <>
      {hasGeo ? (
        <div ref={nodeRef} id="lostfound-map" className="map-canvas" />
      ) : (
        <div className="map-placeholder">
          <div className="map-grid-lines" />
          <div className="map-road road-one" />
          <div className="map-road road-two" />
          <div className="map-road road-three" />
          <div className="map-placeholder-label">
            <MapPin size={17} />
            <span>أضف إحداثيات اختيارية لإظهار البلاغ على الخريطة</span>
          </div>
        </div>
      )}
      {mapError && <div className="inline-error">{mapError}</div>}
    </>
  );
}

function AlgorithmsLab() {
  const [step, setStep] = useState(0);
  const sample = [
    { id: 12, title: "مفتاح فضي" },
    { id: 18, title: "محفظة بنية" },
    { id: 21, title: "سماعة سوداء" },
    { id: 29, title: "كتاب أزرق" },
  ];
  const sorted = mergeSort(sample, (a, b) => a.id - b.id);
  const foundIndex = binarySearchById(sorted, 21);
  const list = new DynamicArray(sample);
  const table = new HashTable<string>();
  sample.forEach(item => table.set(String(item.id), item.title));
  const titleTrie = new Trie<number>();
  [
    { id: 12, title: "مفتاح فضي" },
    { id: 18, title: "محفظة بنية" },
    { id: 21, title: "محفظة جلد" },
    { id: 24, title: "محفظة سوداء" },
    { id: 29, title: "سماعة سوداء" },
  ].forEach(item => titleTrie.insert(item.title, item.id));
  const trieMatches = titleTrie.autocomplete("محفظ", 4);
  const ascendingBst = new BinarySearchTree<number, string>((a, b) => a - b);
  const ascendingAvl = new AVLTree<number, string>((a, b) => a - b);
  for (let id = 1; id <= 7; id++) {
    ascendingBst.insert(id, `#${id}`);
    ascendingAvl.insert(id, `#${id}`);
  }
  const graph = new Graph();
  graph.addEdge("LF-12", "LF-18", 0.74);
  graph.addEdge("LF-18", "LF-21", 0.62);
  graph.addEdge("LF-12", "LF-21", 0.31);
  const queue = new PriorityQueue<{ score: number; name: string }>(
    (a, b) => b.score - a.score
  );
  [
    { score: 91, name: "سماعة سوداء" },
    { score: 68, name: "محفظة بنية" },
    { score: 82, name: "مفتاح فضي" },
  ].forEach(row => queue.push(row));
  const heapRows = [] as Array<{ score: number; name: string }>;
  while (queue.size) heapRows.push(queue.pop()!);
  const steps = [
    "تجهيز البيانات",
    "فرز النتائج",
    "البحث الثنائي",
    "فهرسة المعرّف",
    "رسم شبكة التشابه",
    "ترتيب أعلى التطابقات",
    "إكمال تلقائي بـ Trie",
    "توازن شجرة AVL",
  ];
  return (
    <>
      <PageHeading
        eyebrow="تعلم بالممارسة"
        title="مختبر الخوارزميات"
        subtitle="شاهدي كيف تعمل هياكل البيانات التي يستخدمها التطبيق، خطوةً بخطوة."
        action={
          <div className="lab-step">
            الخطوة {step + 1} / {steps.length}
          </div>
        }
      />
      <div className="lab-progress">
        {steps.map((name, index) => (
          <button
            key={name}
            className={index === step ? "active" : ""}
            onClick={() => setStep(index)}
          >
            <span>{index + 1}</span>
            {name}
          </button>
        ))}
      </div>
      <div className="lab-grid">
        <section className="panel lab-main">
          <div className="panel-title">
            <div>
              <span className="eyebrow">المفهوم: {steps[step]}</span>
              <h2>
                {
                  [
                    "Dynamic Array — الوصول المرن للبلاغات",
                    "Merge Sort — ترتيب ثابت بكفاءة",
                    "Binary Search — البحث في بيانات مرتبة",
                    "Hash Table — وصول سريع بالمعرّف",
                    "Graph + BFS/DFS — اكتشاف الروابط",
                    "Max Heap — أعلى درجة أولًا",
                    "Trie — إكمال تلقائي أثناء الكتابة",
                    "AVL Tree — توازن يضمن O(log n)",
                  ][step]
                }
              </h2>
            </div>
            <span className="complexity-chip">
              {
                [
                  "إضافة O(1)*",
                  "O(n log n)",
                  "O(log n)",
                  "O(1) متوسطًا",
                  "O(V+E)",
                  "O(log n) لكل عنصر",
                  "O(m) للبادئة",
                  "O(log n) للبحث",
                ][step]
              }
            </span>
          </div>
          <p className="lab-explainer">
            {
              [
                "نستخدم مصفوفة ديناميكية لتجميع النتائج التي ستدخل المقارنة. الوصول إلى عنصرها برقم الفهرس مباشر.",
                "نقسم العناصر إلى أجزاء صغيرة، نرتبها، ثم ندمجها بترتيب واحد. التعقيد O(n log n) حتى في أسوأ الحالات.",
                "بعد ترتيب المعرفات تصاعديًا، نقارن العنصر الأوسط ونستبعد نصف النطاق في كل خطوة.",
                "نحوّل رقم البلاغ إلى خانة في جدول التجزئة. عند التصادم نتحقق من المفتاح داخل سلسلة الخانة.",
                "كل عقدة تمثل بلاغًا، وكل ضلع وزنًا للتشابه. BFS وDFS يستكشفان البلاغات المتصلة.",
                "تكون أعلى درجة في قمة الكومة؛ نستخرجها ونكرر دون إعادة فرز القائمة كلها.",
                "كل حرف في عنوان البلاغ عقدة في شجرة البادئات. عند كتابة أول حروف الاسم ننزل من الجذر حرفًا بحرف، ثم نجمع كل العناوين تحت تلك العقدة بلا مسح لكل البلاغات.",
                "إدخال المعرّفات تصاعديًا يبني BST عاديًا على شكل سلسلة طولها n. شجرة AVL تدوّر العقد عند اختلاف الارتفاع بأكثر من واحد، فيبقى الارتفاع لوغاريتميًا.",
              ][step]
            }
          </p>
          <div className="visual-stage">
            {step === 0 && (
              <div className="array-visual">
                {list.toArray().map((item, index) => (
                  <div key={item.id}>
                    <small>[{index}]</small>
                    <b>#{item.id}</b>
                    <span>{item.title}</span>
                  </div>
                ))}
              </div>
            )}
            {step === 1 && (
              <div className="array-visual sorted">
                {sorted.map((item, index) => (
                  <div key={item.id}>
                    <small>رتبة {index + 1}</small>
                    <b>#{item.id}</b>
                    <span>{item.title}</span>
                  </div>
                ))}
              </div>
            )}
            {step === 2 && (
              <div className="binary-visual">
                <div className="binary-level">
                  <span className="inactive-node">12</span>
                  <span className="found-node">21 ✓</span>
                  <span className="inactive-node">29</span>
                </div>
                <div className="binary-caption">
                  المعرّف 21 ظهر عند الفهرس {foundIndex} بعد{" "}
                  {Math.ceil(Math.log2(sample.length + 1))} مقارنات تقريبًا.
                </div>
                <div className="complexity-compare">
                  <span>
                    Linear Search <b>O(n)</b>
                    <i style={{ width: "88%" }} />
                  </span>
                  <span>
                    Binary Search <b>O(log n)</b>
                    <i style={{ width: "38%" }} />
                  </span>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="hash-buckets">
                {[10, 12, 15, 18, 21, 29].map(id => (
                  <div key={id}>
                    <small>bucket {id % 7}</small>
                    <b>id:{id}</b>
                    <span>{table.get(String(id)) || "فارغ"}</span>
                  </div>
                ))}
              </div>
            )}
            {step === 4 && (
              <div className="graph-visual">
                <svg
                  viewBox="0 0 520 210"
                  role="img"
                  aria-label="رسم بياني لبلاغات متشابهة"
                >
                  <line x1="120" y1="105" x2="260" y2="55" />
                  <line x1="120" y1="105" x2="280" y2="165" />
                  <line x1="260" y1="55" x2="400" y2="110" />
                  <circle cx="120" cy="105" r="34" />
                  <circle cx="260" cy="55" r="34" />
                  <circle cx="280" cy="165" r="34" />
                  <circle cx="400" cy="110" r="34" />
                  <text x="120" y="110">
                    LF-12
                  </text>
                  <text x="260" y="60">
                    LF-18
                  </text>
                  <text x="280" y="170">
                    LF-21
                  </text>
                  <text x="400" y="115">
                    LF-29
                  </text>
                </svg>
                <div className="graph-legend">
                  ترتيب BFS من LF-12: {graph.bfs("LF-12").join(" → ")} · DFS:{" "}
                  {graph.dfs("LF-12").join(" → ")}
                </div>
              </div>
            )}
            {step === 5 && (
              <div className="heap-visual">
                {heapRows.map((row, index) => (
                  <div
                    key={row.name}
                    className={index === 0 ? "heap-winner" : ""}
                  >
                    <span className="heap-rank">0{index + 1}</span>
                    <span>{row.name}</span>
                    <strong>{row.score}%</strong>
                    <div>
                      <i style={{ width: `${row.score}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {step === 6 && (
              <div className="trie-visual">
                <div className="trie-query">
                  <span>البادئة المكتوبة</span>
                  <code>محفظ</code>
                </div>
                <div className="trie-path">
                  {["م", "ح", "ف", "ظ"].map(char => (
                    <span key={char} className="trie-node">
                      {char}
                    </span>
                  ))}
                  <span className="trie-node branch">
                    {trieMatches.length} فروع تحتها
                  </span>
                </div>
                <div className="trie-hits">
                  {trieMatches.map(match => (
                    <span key={match.word}>
                      {match.word}
                      <small>LF-{match.values[0]}</small>
                    </span>
                  ))}
                </div>
                <div className="binary-caption">
                  العناوين المفهرسة: {titleTrie.size} · الوصول للبادئة يمر على
                  عقدة لكل حرف، ثم تُقرأ الفروع تحتها فقط.
                </div>
              </div>
            )}
            {step === 7 && (
              <div className="avl-visual">
                <div className="avl-column">
                  <span className="avl-label">BST عادي بإدخال تصاعدي</span>
                  <div className="avl-chain">
                    {ascendingBst
                      .inOrder()
                      .map(entry => `#${entry.key}`)
                      .join(" → ")}
                  </div>
                  <span className="avl-stat">
                    الارتفاع {ascendingBst.height} · البحث O(n)
                  </span>
                </div>
                <div className="avl-column">
                  <span className="avl-label">AVL بعد الدورات</span>
                  <div className="avl-levels">
                    {ascendingAvl.levels().map((level, index) => (
                      <div className="avl-level" key={index}>
                        {level.map(node => (
                          <span key={String(node.key)}>#{node.key}</span>
                        ))}
                      </div>
                    ))}
                  </div>
                  <span className="avl-stat">
                    الارتفاع {ascendingAvl.height} · {ascendingAvl.rotations}{" "}
                    دورات · البحث O(log n)
                  </span>
                </div>
              </div>
            )}
          </div>
          <div className="lab-controls">
            <button
              className="button secondary"
              disabled={step === 0}
              onClick={() => setStep(Math.max(0, step - 1))}
            >
              <ArrowRight size={15} /> السابقة
            </button>
            <button
              className="button primary"
              disabled={step === steps.length - 1}
              onClick={() => setStep(Math.min(steps.length - 1, step + 1))}
            >
              الخطوة التالية <ArrowLeft size={15} />
            </button>
          </div>
        </section>
        <aside className="panel lab-aside">
          <span className="eyebrow">في التطبيق</span>
          <h3>لماذا نستخدمها؟</h3>
          <div className="lab-use">
            <span>
              <Search size={15} />
            </span>
            <div>
              <strong>بحث مباشر</strong>
              <p>Linear / Binary Search حسب نوع الاستعلام.</p>
            </div>
          </div>
          <div className="lab-use">
            <span>
              <Sparkles size={15} />
            </span>
            <div>
              <strong>ترتيب التطابقات</strong>
              <p>Heap يرفع أفضل الاحتمالات للواجهة.</p>
            </div>
          </div>
          <div className="lab-use">
            <span>
              <GitCompareArrows size={15} />
            </span>
            <div>
              <strong>استكشاف الصلات</strong>
              <p>Graph يساعد على رؤية مجموعات البلاغات المتشابهة.</p>
            </div>
          </div>
          <div className="lab-use">
            <span>
              <Search size={15} />
            </span>
            <div>
              <strong>إكمال تلقائي</strong>
              <p>Trie يقترح أسماء البلاغات أثناء الكتابة، وAVL يفهرس المعرّفات.</p>
            </div>
          </div>
          <div className="complexity-note">
            * Dynamic Array: الإضافة amortized O(1)، بينما الإدراج في المنتصف
            O(n).
            <br />
            <br />
            قاعدة البيانات تبقى مصدر البيانات الدائم؛ الهياكل هنا للفهرسة
            والتحليل والتوضيح.
          </div>
        </aside>
      </div>
    </>
  );
}

type SuggestionItem = {
  title: string;
  id: number;
  kind: "lost" | "found";
  category: string;
  reports: number;
};

/** Title suggestions come from the server's Trie index (prefix search). */
function SearchSuggestions({
  value,
  visible,
  onPick,
}: {
  value: string;
  visible: boolean;
  onPick: (item: SuggestionItem) => void;
}) {
  const query = value.trim();
  const enabled = visible && query.length >= 2;
  const suggestions = trpc.report.autocomplete.useQuery(
    { query },
    { enabled, retry: false, staleTime: 20_000 }
  );
  const items = suggestions.data?.suggestions ?? [];
  const [active, setActive] = useState(-1);
  const itemCount = enabled ? items.length : 0;
  useEffect(() => setActive(-1), [query, itemCount]);
  useEffect(() => {
    if (!itemCount) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive(current => (current + step + itemCount) % itemCount);
      } else if (event.key === "Enter" && active >= 0 && items[active]) {
        event.preventDefault();
        event.stopPropagation();
        onPick(items[active]);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });
  if (!enabled || !items.length) return null;
  return (
    <div
      className="suggest-list"
      role="listbox"
      aria-label="اقتراحات أسماء البلاغات"
    >
      <div className="suggest-head">
        <Sparkles size={12} />
        <span>اقتراحات Trie</span>
        <small>{suggestions.data?.indexed ?? 0} عنوان مفهرس</small>
      </div>
      {items.map((item, index) => (
        <button
          key={`${item.title}-${item.id}`}
          type="button"
          role="option"
          aria-selected={index === active}
          onMouseDown={event => {
            event.preventDefault();
            onPick(item);
          }}
        >
          <span className="suggest-title">{item.title}</span>
          <span className="suggest-meta">
            {item.kind === "lost" ? "مفقود" : "معثور عليه"} · LF-{item.id}
            {item.reports > 1 ? ` · ${item.reports} بلاغات` : ""}
          </span>
        </button>
      ))}
    </div>
  );
}

export default function Home() {
  const [path, setLocation] = useLocation();
  const route = path.split("?")[0];
  const page = usePage(route);
  const { theme, toggleTheme } = useTheme();
  const [searchTerm, setSearchTerm] = useState("");
  const [suggestOpen, setSuggestOpen] = useState<"top" | "page" | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [fromFilter, setFromFilter] = useState("");
  const [toFilter, setToFilter] = useState("");
  const [mineStatusFilter, setMineStatusFilter] = useState("");
  const [adminStatusFilter, setAdminStatusFilter] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sort, setSort] = useState("newest");
  const auth = useAuth();
  const user = auth.user;
  const signedIn = Boolean(user);
  const utils = trpc.useUtils();
  const queryKind: "lost" | "found" | undefined =
    page === "lost" ? "lost" : page === "found" ? "found" : undefined;
  const reportsQuery = trpc.report.list.useQuery(
    {
      kind: queryKind,
      query: searchTerm.trim() || undefined,
      category: categoryFilter || undefined,
      color: colorFilter || undefined,
      location: locationFilter || undefined,
      from: fromFilter || undefined,
      to: toFilter ? `${toFilter}T23:59:59.999Z` : undefined,
      sort: sort as "newest" | "oldest" | "title" | "category",
    },
    { retry: false }
  );
  const stats = trpc.report.stats.useQuery(undefined, { retry: false });
  const matchNetwork = trpc.report.network.useQuery(undefined, {
    enabled: page === "matching",
    retry: false,
  });
  const matching = trpc.report.matches.useQuery(
    {},
    { enabled: page === "matching" || page === "dashboard", retry: false }
  );
  const mine = trpc.report.mine.useQuery(undefined, {
    enabled: signedIn,
    retry: false,
  });
  const notices = trpc.notification.list.useQuery(undefined, {
    enabled: signedIn,
    retry: false,
  });
  const claims = trpc.claim.inbox.useQuery(undefined, {
    enabled: signedIn,
    retry: false,
  });
  const activity = trpc.profile.activity.useQuery(undefined, {
    enabled: signedIn && page === "dashboard",
    retry: false,
  });
  const adminOverview = trpc.admin.overview.useQuery(undefined, {
    enabled: user?.role === "admin" && page === "admin",
    retry: false,
  });
  const adminUsers = trpc.admin.users.useQuery(undefined, {
    enabled: user?.role === "admin" && page === "admin",
    retry: false,
  });
  const routeId = route.startsWith("/reports/")
    ? Number(route.split("/")[2])
    : 0;
  const detail = trpc.report.get.useQuery(
    { id: routeId },
    { enabled: routeId > 0, retry: false }
  );
  const detailMatches = trpc.report.matches.useQuery(
    { id: routeId },
    { enabled: routeId > 0, retry: false }
  );
  const createReport = trpc.report.create.useMutation({
    onSuccess: async result => {
      toast.success("تم نشر البلاغ بنجاح");
      if (result.notificationsCreated)
        toast.info(
          `أنشأنا ${result.notificationsCreated} تنبيهًا بمطابقة محتملة`
        );
      await Promise.all([
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.stats.invalidate(),
        utils.report.matches.invalidate(),
        utils.notification.list.invalidate(),
      ]);
      setLocation("/my-reports");
    },
    onError: error => toast.error(error.message),
  });
  const updateReport = trpc.report.update.useMutation({
    onSuccess: async () => {
      toast.success("تم تحديث البلاغ");
      await Promise.all([
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.matches.invalidate(),
      ]);
      setLocation("/my-reports");
    },
    onError: error => toast.error(error.message),
  });
  const closeReport = trpc.report.close.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.stats.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });
  const reopenReport = trpc.report.reopen.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.stats.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });
  const deleteReport = trpc.report.delete.useMutation({
    onSuccess: async () => {
      toast.success("تم حذف البلاغ");
      await Promise.all([
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.stats.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });
  const submitClaim = trpc.claim.submit.useMutation({
    onSuccess: async () => {
      toast.success("تم إرسال طلب الاستلام بعد التحقق");
      await Promise.all([
        utils.claim.inbox.invalidate(),
        utils.notification.list.invalidate(),
      ]);
      setLocation("/claims");
    },
    onError: error => toast.error(error.message),
  });
  const reviewClaim = trpc.claim.review.useMutation({
    onSuccess: async () => {
      toast.success("تم تحديث حالة الطلب");
      await Promise.all([
        utils.claim.inbox.invalidate(),
        utils.report.mine.invalidate(),
        utils.notification.list.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });
  const completeClaim = trpc.claim.complete.useMutation({
    onSuccess: async () => {
      toast.success("تم تأكيد إعادة الغرض");
      await Promise.all([
        utils.claim.inbox.invalidate(),
        utils.report.mine.invalidate(),
        utils.report.stats.invalidate(),
      ]);
    },
    onError: error => toast.error(error.message),
  });
  const markRead = trpc.notification.markRead.useMutation({
    onSuccess: () => utils.notification.list.invalidate(),
  });
  const markAllRead = trpc.notification.markAllRead.useMutation({
    onSuccess: () => utils.notification.list.invalidate(),
  });
  const seedDemo = trpc.admin.seedDemo.useMutation({
    onSuccess: async result => {
      if (result.created)
        toast.success(`تمت إضافة ${result.reports} بلاغًا و${result.claims} طلب استلام تجريبي`);
      else toast.info("البيانات التجريبية موجودة بالفعل");
      await utils.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const changeRole = trpc.admin.changeRole.useMutation({
    onSuccess: () => utils.admin.users.invalidate(),
    onError: e => toast.error(e.message),
  });
  const setAdminReportStatus = trpc.admin.setReportStatus.useMutation({
    onSuccess: async () => {
      toast.success("تم تحديث حالة البلاغ من لوحة الإدارة");
      await Promise.all([
        utils.admin.overview.invalidate(),
        utils.report.list.invalidate(),
        utils.report.mine.invalidate(),
        utils.notification.list.invalidate(),
      ]);
    },
    onError: e => toast.error(e.message),
  });
  const profileUpdate = trpc.profile.update.useMutation({
    onSuccess: () => {
      toast.success("تم حفظ الملف الشخصي");
      utils.auth.me.invalidate();
    },
    onError: e => toast.error(e.message),
  });
  const undoStack = useRef(new Stack<UndoEntry>());
  const redoStack = useRef(new Stack<UndoEntry>());
  const [stackVersion, setStackVersion] = useState(0);
  const pageReports = reportsQuery.data || [];
  const mineRows = (mine.data || []).filter(
    row => !mineStatusFilter || row.status === mineStatusFilter
  );
  const adminRows = (adminOverview.data?.latest || []).filter(
    row => !adminStatusFilter || row.status === adminStatusFilter
  );
  const stat = stats.data;
  const unresolvedMatchCount = (matching.data || []).length;
  const unread = notices.data?.filter(note => !note.isRead).length || 0;
  const navTo = (target: string) => {
    setLocation(target);
    setMobileNav(false);
    setSearchTerm("");
    setCategoryFilter("");
    setColorFilter("");
    setLocationFilter("");
    setFromFilter("");
    setToFilter("");
  };
  const pickSuggestion = (item: SuggestionItem) => {
    setSuggestOpen(null);
    // navTo clears the filters, so the picked title is applied after it.
    navTo("/search");
    setSearchTerm(item.title);
  };
  const searchHeader = (value: string) => {
    setSearchTerm(value);
    if (route !== "/search") setLocation("/search");
  };
  const title = route.startsWith("/new/")
    ? new URLSearchParams(window.location.search).has("edit")
      ? "تعديل البلاغ"
      : route.endsWith("found")
        ? "إبلاغ عن غرض معثور عليه"
        : "إبلاغ عن غرض مفقود"
    : route.startsWith("/reports/")
      ? "تفاصيل البلاغ"
      : pageLabels[route] || "نظرة عامة";
  const matchingRows: any[] = (matching.data as any[]) || [];
  const activeList = page === "lost" || page === "found" || page === "search";
  const editingId = new URLSearchParams(window.location.search).get("edit");
  const editItem = editingId
    ? mine.data?.find(row => row.id === Number(editingId))
    : undefined;
  const reloadPage = () => {
    reportsQuery.refetch();
    stats.refetch();
  };
  const closeWithUndo = async (id: number, itemTitle: string) => {
    try {
      await closeReport.mutateAsync({ id });
      undoStack.current.push({
        label: `إغلاق «${itemTitle}»`,
        undo: () => reopenReport.mutateAsync({ id }),
        redo: () => closeReport.mutateAsync({ id }),
      });
      redoStack.current.clear();
      setStackVersion(v => v + 1);
      toast.success("تم إغلاق البلاغ", {
        description: "يمكنك التراجع من الشريط العلوي.",
      });
    } catch {}
  };
  const runUndo = async () => {
    const action = undoStack.current.pop();
    if (!action) return;
    try {
      await action.undo();
      redoStack.current.push(action);
      setStackVersion(v => v + 1);
      toast.success(`تم التراجع: ${action.label}`);
    } catch {
      undoStack.current.push(action);
      setStackVersion(v => v + 1);
    }
  };
  const runRedo = async () => {
    const action = redoStack.current.pop();
    if (!action) return;
    try {
      await action.redo();
      undoStack.current.push(action);
      setStackVersion(v => v + 1);
      toast.success(`أُعيد التنفيذ: ${action.label}`);
    } catch {
      redoStack.current.push(action);
      setStackVersion(v => v + 1);
    }
  };

  return (
    <div
      className={`app-shell ${mobileNav ? "mobile-nav-open" : ""}`}
      dir="rtl"
    >
      <div className="sidebar-backdrop" onClick={() => setMobileNav(false)} />
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark">
            <span />
            <MapPin size={19} />
          </div>
          <div className="brand-copy">
            <strong>
              لُقيا<span>.</span>
            </strong>
            <small>LOST & FOUND PRO</small>
          </div>
          <button
            className="icon-button sidebar-close"
            onClick={() => setMobileNav(false)}
          >
            <X size={17} />
          </button>
        </div>
        <button className="workspace-select">
          <span className="workspace-avatar">LF</span>
          <span>
            <b>مساحة المجتمع</b>
            <small>القاهرة، مصر</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <nav className="side-nav">
          {navSections.map(section => (
            <div className="nav-section" key={section.title}>
              <span className="nav-section-title">{section.title}</span>
              {section.links.map(link => {
                const Icon = link.icon;
                const active =
                  route === link.path || (route === "/" && link.path === "/");
                return (
                  <button
                    key={link.id}
                    className={`nav-link ${active ? "active" : ""}`}
                    onClick={() => navTo(link.path)}
                  >
                    <Icon size={17} />
                    <span>{link.label}</span>
                    {link.id === "notifications" && unread > 0 ? (
                      <em className="nav-count">{unread}</em>
                    ) : link.badge ? (
                      <small className="ai-pill">{link.badge}</small>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
          {user?.role === "admin" && (
            <div className="nav-section">
              <span className="nav-section-title">النظام</span>
              <button
                className={`nav-link ${route === "/admin" ? "active" : ""}`}
                onClick={() => navTo("/admin")}
              >
                <ShieldCheck size={17} />
                <span>لوحة الإدارة</span>
              </button>
            </div>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="safety-card">
            <span className="safety-icon">
              <ShieldCheck size={16} />
            </span>
            <strong>الأمان أولًا</strong>
            <p>تحققي من الملكية قبل تسليم أي غرض.</p>
            <button onClick={() => navTo("/algorithms")}>
              دليل الأمان <ArrowLeft size={13} />
            </button>
          </div>
          <div className="sidebar-user">
            {user ? (
              <>
                <span className="user-avatar">
                  {(user.name || "م").slice(0, 1)}
                </span>
                <span className="user-details">
                  <b>{user.name || "مستخدم"}</b>
                  <small>
                    {user.role === "admin" ? "مدير النظام" : "عضو المجتمع"}
                  </small>
                </span>
                <button
                  className="icon-button"
                  title="تسجيل الخروج"
                  onClick={async () => {
                    try {
                      await auth.logout();
                      toast.success("تم تسجيل الخروج");
                    } catch {
                      toast.error("تعذر تسجيل الخروج");
                    }
                  }}
                >
                  <LogOut size={16} />
                </button>
              </>
            ) : (
              <>
                <span className="user-avatar visitor">ز</span>
                <span className="user-details">
                  <b>زائر</b>
                  <small>سجّلي دخولك للمشاركة</small>
                </span>
                <button
                  className="icon-button"
                  title="تسجيل الدخول"
                  onClick={() => startLogin()}
                >
                  <LogIn size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              className="icon-button mobile-menu"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={19} />
            </button>
            <div className="breadcrumb">
              <span>لُقيا</span>
              <span>/</span>
              <strong>{title}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <div className="search-wrap">
              <label className="top-search">
                <Search size={16} />
                <input
                  aria-label="ابحث عن غرض"
                  value={searchTerm}
                  onChange={e => searchHeader(e.target.value)}
                  onFocus={() => setSuggestOpen("top")}
                  onBlur={() => setSuggestOpen(null)}
                  onKeyDown={e => {
                    if (e.key !== "Enter") return;
                    setSuggestOpen(null);
                    if (route !== "/search") setLocation("/search");
                  }}
                  placeholder="ابحث عن غرض أو بلاغ..."
                />
                <kbd>⌘ K</kbd>
              </label>
              <SearchSuggestions
                value={searchTerm}
                visible={suggestOpen === "top"}
                onPick={pickSuggestion}
              />
            </div>
            <button
              className="icon-button top-icon undo-button"
              disabled={!undoStack.current.size || stackVersion < 0}
              onClick={() => void runUndo()}
              title="تراجع عن آخر إجراء"
            >
              <Undo2 size={17} />
            </button>
            <button
              className="icon-button top-icon undo-button"
              disabled={!redoStack.current.size || stackVersion < 0}
              onClick={() => void runRedo()}
              title="إعادة الإجراء"
            >
              <Redo2 size={17} />
            </button>
            <button
              className="icon-button top-icon"
              onClick={() => toggleTheme?.()}
              title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="icon-button top-icon notification-top"
              onClick={() => navTo("/notifications")}
              title="الإشعارات"
            >
              <Bell size={18} />
              {unread > 0 && <i />}
            </button>
            <button
              className="top-user"
              onClick={() => setProfileOpen(!profileOpen)}
            >
              <span className="user-avatar">
                {user ? (user.name || "م").slice(0, 1) : "ز"}
              </span>
              <ChevronDown size={13} />
            </button>
            {profileOpen && (
              <div className="profile-popover">
                <button onClick={() => navTo("/settings")}>
                  <Settings size={15} />
                  الملف الشخصي والإعدادات
                </button>
                {user ? (
                  <button
                    onClick={async () => {
                      try {
                        await auth.logout();
                        toast.success("تم تسجيل الخروج");
                      } catch {
                        toast.error("تعذر تسجيل الخروج");
                      }
                    }}
                  >
                    <LogOut size={15} />
                    تسجيل الخروج
                  </button>
                ) : (
                  <button onClick={() => startLogin()}>
                    <LogIn size={15} />
                    تسجيل الدخول
                  </button>
                )}
              </div>
            )}
          </div>
        </header>
        <div className="page-content">
          {(route === "/welcome" ||
            route === "/login" ||
            route === "/register") && (
            <AuthLanding
              mode={
                route === "/welcome"
                  ? "welcome"
                  : route === "/register"
                    ? "register"
                    : "login"
              }
              signedIn={signedIn}
              onLogin={() => startLogin()}
              onContinue={() => navTo("/")}
            />
          )}
          {route.startsWith("/new/") && (
            <NewReportForm
              kind={route.endsWith("found") ? "found" : "lost"}
              initial={editItem}
              signedIn={signedIn}
              onCancel={() =>
                navTo(
                  editingId
                    ? "/my-reports"
                    : route.endsWith("found")
                      ? "/found"
                      : "/lost"
                )
              }
              onDone={async data => {
                if (editingId)
                  await updateReport.mutateAsync({
                    id: Number(editingId),
                    ...data,
                  });
                else await createReport.mutateAsync(data);
              }}
            />
          )}
          {route.startsWith("/reports/") && (
            <>
              <PageHeading
                eyebrow="ملف الغرض"
                title={detail.data?.title || "تفاصيل البلاغ"}
                subtitle="راجعي المعلومات العامة، واطّلعي على المطابقات المحتملة."
                action={
                  <button
                    className="button secondary"
                    onClick={() => navTo("/search")}
                  >
                    <ArrowRight size={15} /> عودة للبحث
                  </button>
                }
              />
              {detail.isLoading ? (
                <div className="panel loading-panel">
                  <span className="spinner" /> جارٍ تحميل بيانات البلاغ...
                </div>
              ) : detail.error ? (
                <EmptyState
                  title="تعذر العثور على البلاغ"
                  description={detail.error.message}
                />
              ) : (
                detail.data && (
                  <div className="detail-layout">
                    <ReportCard
                      item={detail.data}
                      onOpen={() => {}}
                      onClaim={
                        detail.data.kind === "found"
                          ? () =>
                              document
                                .getElementById("claim-answer")
                                ?.scrollIntoView({ behavior: "smooth" })
                          : undefined
                      }
                    />
                    <section className="panel detail-side">
                      <span className="eyebrow">معلومات البلاغ</span>
                      <h2>تفاصيل عامة</h2>
                      <p>{detail.data.description}</p>
                      <div className="detail-pair">
                        <span>الفئة</span>
                        <strong>
                          {categoryArabic[detail.data.category] ||
                            detail.data.category}
                        </strong>
                      </div>
                      <div className="detail-pair">
                        <span>النوع</span>
                        <strong>{detail.data.itemType}</strong>
                      </div>
                      <div className="detail-pair">
                        <span>الموقع العام</span>
                        <strong>{detail.data.locationLabel}</strong>
                      </div>
                      <div className="detail-pair">
                        <span>تاريخ البلاغ</span>
                        <strong>{dateText(detail.data.occurredAt)}</strong>
                      </div>
                      {detail.data.kind === "found" && signedIn && (
                        <ClaimPanel
                          item={detail.data}
                          submit={answer => submitClaim.mutateAsync(answer)}
                          busy={submitClaim.isPending}
                        />
                      )}
                      <div className="privacy-note">
                        <ShieldCheck size={16} />
                        <span>
                          تفاصيل التحقق السرية لا تظهر هنا. أجيبي عن سؤال المالك
                          من أجل المطالبة.
                        </span>
                      </div>
                    </section>
                    <section className="panel detail-matches">
                      <div className="panel-title">
                        <div>
                          <span className="eyebrow">تحليل ذكي</span>
                          <h2>مطابقات محتملة</h2>
                        </div>
                        <Sparkles size={18} />
                      </div>
                      {detailMatches.data?.length ? (
                        detailMatches.data.map((match: any) => (
                          <MatchCard
                            key={
                              match.report?.id ||
                              match.found?.id ||
                              match.lost?.id
                            }
                            row={match}
                            open={id => navTo(`/reports/${id}`)}
                          />
                        ))
                      ) : (
                        <p className="muted">
                          لا توجد مطابقات قريبة في الوقت الحالي.
                        </p>
                      )}
                    </section>
                  </div>
                )
              )}
            </>
          )}
          {page === "dashboard" &&
            !route.startsWith("/new/") &&
            !route.startsWith("/reports/") && (
              <>
                <div className="welcome-banner">
                  <div className="welcome-copy">
                    <span className="welcome-overline">
                      <span className="live-dot" /> مجتمع يعيد الأشياء لأصحابها
                    </span>
                    <h1>
                      شيء ضاع؟
                      <br />
                      <em>لُقياه تبدأ من هنا.</em>
                    </h1>
                    <p>
                      بلاغ واحد قد يكون الحلقة التي تعيد غرضًا ثمينًا إلى صاحبه.
                    </p>
                    <div className="welcome-actions">
                      <button
                        className="button hero-button"
                        onClick={() => navTo("/new/lost")}
                      >
                        <Plus size={17} /> أبلغ عن غرض مفقود
                      </button>
                      <button
                        className="button hero-ghost"
                        onClick={() => navTo("/new/found")}
                      >
                        <HeartHandshake size={16} /> وجدت شيئًا؟
                      </button>
                    </div>
                  </div>
                  <div className="welcome-visual">
                    <div className="visual-halo halo-one" />
                    <div className="visual-halo halo-two" />
                    <div className="hero-pin">
                      <MapPin size={42} />
                      <span />
                    </div>
                    <div className="floating-chip chip-match">
                      <Sparkles size={14} />
                      <span>
                        <b>{unresolvedMatchCount || 3} تطابقات</b>
                        <small>مرشحة للمراجعة</small>
                      </span>
                    </div>
                    <div className="floating-chip chip-return">
                      <CheckCircle2 size={16} />
                      <span>
                        <b>عاد إلى صاحبه</b>
                        <small>مجتمع أكثر ترابطًا</small>
                      </span>
                    </div>
                    <div className="visual-path" />
                  </div>
                  <div className="hero-index">
                    01 <span>/</span> بلاغ · بحث · استعادة
                  </div>
                </div>
                <div className="metrics-grid">
                  <Metric
                    label="بلاغات مسجلة"
                    value={stat?.total ?? "—"}
                    hint="كل بلاغ يقربنا من الحل"
                    icon={Package}
                  />
                  <Metric
                    label="تمت استعادتها"
                    value={stat?.resolved ?? "—"}
                    hint={`${stat?.recoveryRate ?? 0}% من البلاغات`}
                    icon={CheckCheck}
                    tone="green"
                  />
                  <Metric
                    label="بلاغات مفتوحة"
                    value={stat?.open ?? "—"}
                    hint="جاهزة للمطابقة"
                    icon={Activity}
                    tone="amber"
                  />
                  <Metric
                    label="مطابقات مرشحة"
                    value={unresolvedMatchCount || "—"}
                    hint="تحتاج مراجعة بشرية"
                    icon={Sparkles}
                    tone="blue"
                  />
                </div>
                <div className="section-head">
                  <div>
                    <span className="eyebrow">الآن في المجتمع</span>
                    <h2>أحدث البلاغات</h2>
                  </div>
                  <button
                    className="text-action"
                    onClick={() => navTo("/search")}
                  >
                    عرض كل البلاغات <ArrowLeft size={15} />
                  </button>
                </div>
                {reportsQuery.isLoading ? (
                  <LoadingCards />
                ) : reportsQuery.error ? (
                  <ErrorPanel
                    message={reportsQuery.error.message}
                    retry={reloadPage}
                  />
                ) : pageReports.length ? (
                  <div className="reports-grid">
                    {pageReports.slice(0, 3).map(item => (
                      <ReportCard
                        key={item.id}
                        item={item}
                        onOpen={() => navTo(`/reports/${item.id}`)}
                        onClaim={() => navTo(`/reports/${item.id}`)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="أنتِ في بداية الحكاية"
                    description="لا توجد بلاغات مسجلة بعد. أضيفي أول بلاغ لبدء ربط المفقودات بالمعثورات."
                    action={
                      <button
                        className="button primary"
                        onClick={() => navTo("/new/lost")}
                      >
                        <Plus size={15} /> إضافة أول بلاغ
                      </button>
                    }
                  />
                )}
                <div className="home-bottom-grid">
                  <section className="panel quick-match-panel">
                    <div className="panel-title">
                      <div>
                        <span className="eyebrow">محرك لُقيا</span>
                        <h2>تطابقات قيد المراجعة</h2>
                      </div>
                      <button
                        className="icon-button"
                        onClick={() => navTo("/matching")}
                      >
                        <ArrowLeft size={16} />
                      </button>
                    </div>
                    {matchingRows.length ? (
                      matchingRows
                        .slice(0, 2)
                        .map(row => (
                          <MatchCard
                            key={`${row.lost?.id}-${row.found?.id}`}
                            row={row}
                            open={id => navTo(`/reports/${id}`)}
                          />
                        ))
                    ) : (
                      <div className="match-empty">
                        <span>
                          <Sparkles size={20} />
                        </span>
                        <p>
                          عند إضافة بلاغات، سيقارن النظام الفئة واللون والمكان
                          والتاريخ والوصف، ثم يشرح سبب كل تطابق.
                        </p>
                      </div>
                    )}
                  </section>
                  <section className="panel activity-panel">
                    <div className="panel-title">
                      <div>
                        <span className="eyebrow">سجل حديث</span>
                        <h2>آخر نشاطاتي</h2>
                      </div>
                      <Activity size={17} />
                    </div>
                    {activity.data?.length ? (
                      activity.data.slice(0, 4).map(row => (
                        <div className="activity-row" key={row.id}>
                          <span className="activity-dot" />
                          <span>{row.summary}</span>
                          <small>{dateText(row.createdAt)}</small>
                        </div>
                      ))
                    ) : (
                      <div className="activity-empty">
                        <Clock3 size={17} />
                        <span>
                          {signedIn
                            ? "سيظهر نشاطك هنا عند إضافة أو تحديث بلاغ."
                            : "سجّلي الدخول لعرض سجل نشاطك."}
                        </span>
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}
          {activeList && (
            <>
              <PageHeading
                eyebrow={
                  page === "search" ? "اكتشاف البلاغات" : "قاعدة بلاغات المجتمع"
                }
                title={
                  page === "lost"
                    ? "الأشياء المفقودة"
                    : page === "found"
                      ? "الأشياء المعثورة"
                      : "ابحثي بذكاء"
                }
                subtitle={
                  page === "search"
                    ? "استخدمي الفلاتر للعثور على بلاغ مطابق، أو ابحثي بالاسم واللون والمكان."
                    : "كل التفاصيل العامة تساعد على توصيل الغرض بصاحبه مع حماية معلومات التحقق."
                }
                action={
                  <>
                    <button
                      className="button secondary"
                      onClick={() => navTo("/new/found")}
                    >
                      <HeartHandshake size={16} /> وجدت غرضًا
                    </button>
                    <button
                      className="button primary"
                      onClick={() => navTo("/new/lost")}
                    >
                      <Plus size={16} /> بلاغ مفقود
                    </button>
                  </>
                }
              />
              <section className="panel filter-panel">
                <div className="search-wrap filter-wrap">
                  <label className="filter-search">
                    <Search size={17} />
                    <input
                      value={searchTerm}
                      onChange={e => setSearchTerm(e.target.value)}
                      onFocus={() => setSuggestOpen("page")}
                      onBlur={() => setSuggestOpen(null)}
                      placeholder="اسم الغرض، النوع أو الوصف..."
                    />
                  </label>
                  <SearchSuggestions
                    value={searchTerm}
                    visible={suggestOpen === "page"}
                    onPick={pickSuggestion}
                  />
                </div>
                <label className="filter-control">
                  <Filter size={15} />
                  <select
                    value={categoryFilter}
                    onChange={e => setCategoryFilter(e.target.value)}
                  >
                    <option value="">كل الفئات</option>
                    {categories.map(cat => (
                      <option value={cat} key={cat}>
                        {categoryArabic[cat]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="filter-control">
                  <span className="color-dot" />
                  <input
                    value={colorFilter}
                    onChange={e => setColorFilter(e.target.value)}
                    placeholder="اللون"
                  />
                </label>
                <label className="filter-control">
                  <MapPin size={15} />
                  <input
                    value={locationFilter}
                    onChange={e => setLocationFilter(e.target.value)}
                    placeholder="المكان"
                  />
                </label>
                <label className="filter-control">
                  <CalendarDays size={15} />
                  <input
                    type="date"
                    aria-label="من تاريخ"
                    value={fromFilter}
                    onChange={e => setFromFilter(e.target.value)}
                  />
                </label>
                <label className="filter-control">
                  <CalendarDays size={15} />
                  <input
                    type="date"
                    aria-label="إلى تاريخ"
                    value={toFilter}
                    onChange={e => setToFilter(e.target.value)}
                  />
                </label>
                <label className="filter-control">
                  <ArrowUpDown size={15} />
                  <select value={sort} onChange={e => setSort(e.target.value)}>
                    <option value="newest">الأحدث أولًا</option>
                    <option value="oldest">الأقدم أولًا</option>
                    <option value="title">حسب الاسم</option>
                    <option value="category">حسب الفئة</option>
                  </select>
                </label>
              </section>
              <div className="list-summary">
                <span>
                  {reportsQuery.isLoading
                    ? "جارٍ التحميل..."
                    : `${pageReports.length} بلاغ ظاهر`}
                </span>
                <span className="safe-search">
                  <ShieldCheck size={14} /> بيانات المالك الخاصة محمية
                </span>
              </div>
              {reportsQuery.isLoading ? (
                <LoadingCards />
              ) : reportsQuery.error ? (
                <ErrorPanel
                  message={reportsQuery.error.message}
                  retry={reloadPage}
                />
              ) : pageReports.length ? (
                <div className="reports-grid">
                  {pageReports.map(item => (
                    <ReportCard
                      key={item.id}
                      item={item}
                      onOpen={() => navTo(`/reports/${item.id}`)}
                      onClaim={() => navTo(`/reports/${item.id}`)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Search}
                  title="لم نعثر على نتائج"
                  description="جرّبي كلمات أو فلاتر مختلفة، أو أضيفي بلاغًا جديدًا."
                  action={
                    <button
                      className="button secondary"
                      onClick={() => {
                        setSearchTerm("");
                        setCategoryFilter("");
                        setColorFilter("");
                        setLocationFilter("");
                        setFromFilter("");
                        setToFilter("");
                      }}
                    >
                      مسح الفلاتر <RotateCcw size={14} />
                    </button>
                  }
                />
              )}
            </>
          )}
          {page === "matching" && (
            <>
              <PageHeading
                eyebrow="Weighted Scoring · Priority Queue"
                title="المطابقات الذكية"
                subtitle="يقارن النظام البلاغات ويعرض أعلى الاحتمالات، مع أسباب يمكن فهمها ومراجعتها."
                action={
                  <button
                    className="button secondary"
                    onClick={() => matching.refetch()}
                  >
                    <RotateCcw size={15} /> تحديث المطابقات
                  </button>
                }
              />
              <div className="matching-summary">
                <span className="match-spark">
                  <Sparkles size={20} />
                </span>
                <div>
                  <strong>{matchingRows.length} أزواج مرشحة</strong>
                  <p>
                    تُرتب حسب درجة التطابق — القرار النهائي لك، وليس للخوارزمية.
                  </p>
                </div>
                <button
                  className="text-action"
                  onClick={() => navTo("/algorithms")}
                >
                  كيف تعمل؟ <ArrowLeft size={14} />
                </button>
              </div>
              {matching.isLoading ? (
                <LoadingCards />
              ) : matching.error ? (
                <ErrorPanel
                  message={matching.error.message}
                  retry={() => matching.refetch()}
                />
              ) : matchingRows.length ? (
                <div className="matching-list">
                  {matchingRows.map(row => (
                    <MatchCard
                      key={`${row.lost.id}-${row.found.id}`}
                      row={row}
                      open={id => navTo(`/reports/${id}`)}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Sparkles}
                  title="لا توجد مطابقات بعد"
                  description="أضيفي بلاغًا مفقودًا وبلاغًا معثورًا عليه لتبدأ المقارنة الموزونة."
                  action={
                    <button
                      className="button primary"
                      onClick={() => navTo("/new/lost")}
                    >
                      <Plus size={15} /> إنشاء بلاغ
                    </button>
                  }
                />
              )}
            </>
          )}
          {page === "matching" && (
            <section className="panel matching-network">
              <div className="panel-title">
                <div>
                  <span className="eyebrow">Graph · BFS · DFS · Dijkstra</span>
                  <h2>شبكة البلاغات المتشابهة</h2>
                </div>
                <GitCompareArrows size={17} />
              </div>
              {matchNetwork.data?.vertices ? (
                <>
                  <p>
                    تبدأ من أقدم بلاغ مفقود، ثم تستكشف الروابط التي تجاوزت عتبة
                    التشابه. تكلفة Dijkstra هنا هي تكلفة ضعف العلاقة (وليست
                    مسافة طريق فعلية).
                  </p>
                  <div className="network-routes">
                    <div>
                      <b>BFS</b>
                      <span>{matchNetwork.data.bfs.join(" → ") || "—"}</span>
                    </div>
                    <div>
                      <b>DFS</b>
                      <span>{matchNetwork.data.dfs.join(" → ") || "—"}</span>
                    </div>
                  </div>
                  <div className="network-footer">
                    {matchNetwork.data.vertices} عقد · {matchNetwork.data.edges}{" "}
                    روابط · أقصر المسارات حسب وزن التشابه
                  </div>
                </>
              ) : (
                <p>
                  أضيفي بلاغات متقاربة لتكوين شبكة الروابط ورؤية ترتيب BFS وDFS.
                </p>
              )}
            </section>
          )}
          {page === "mine" && (
            <>
              <PageHeading
                eyebrow="حسابك"
                title="بلاغاتي"
                subtitle="تابعي البلاغات التي أضفتِها، وعدّليها أو أغلقيها عند الحل."
                action={
                  <button
                    className="button primary"
                    onClick={() => navTo("/new/lost")}
                  >
                    <Plus size={15} /> بلاغ جديد
                  </button>
                }
              />
              {signedIn && (
                <section className="panel mine-filter">
                  <label className="filter-control">
                    <Filter size={15} />
                    <select
                      value={mineStatusFilter}
                      onChange={e => setMineStatusFilter(e.target.value)}
                    >
                      <option value="">كل الحالات</option>
                      <option value="open">مفتوح</option>
                      <option value="pending">قيد التسليم</option>
                      <option value="returned">تمت الإعادة</option>
                      <option value="resolved">تم الحل</option>
                      <option value="closed">مغلق</option>
                    </select>
                  </label>
                  <span>{mineRows.length} بلاغ</span>
                </section>
              )}
              {!signedIn ? (
                <LoginPrompt onLogin={() => startLogin()} />
              ) : mine.isLoading ? (
                <LoadingCards />
              ) : mine.error ? (
                <ErrorPanel
                  message={mine.error.message}
                  retry={() => mine.refetch()}
                />
              ) : mineRows.length ? (
                <div className="reports-grid">
                  {mineRows.map(item => (
                    <ReportCard
                      key={item.id}
                      item={item}
                      onOpen={() => navTo(`/reports/${item.id}`)}
                      ownerAction={
                        <div
                          className="owner-actions"
                          onClick={e => e.stopPropagation()}
                        >
                          <span className={`status-tag ${item.status}`}>
                            {statusArabic[item.status] || item.status}
                          </span>
                          <button
                            className="text-action"
                            onClick={() =>
                              navTo(`/new/${item.kind}?edit=${item.id}`)
                            }
                          >
                            تعديل
                          </button>
                          <button
                            className="text-action danger-text"
                            onClick={() => {
                              if (
                                confirm(
                                  "حذف البلاغ وكل طلبات الاستلام المرتبطة به؟ لا يمكن التراجع عن هذا الإجراء."
                                )
                              )
                                deleteReport.mutate({ id: item.id });
                            }}
                          >
                            حذف
                          </button>
                          {item.status === "open" && (
                            <button
                              className="text-action"
                              onClick={() => {
                                if (
                                  confirm(
                                    "إغلاق البلاغ؟ لن يظهر في البحث العام."
                                  )
                                )
                                  void closeWithUndo(item.id, item.title);
                              }}
                            >
                              إغلاق
                            </button>
                          )}
                        </div>
                      }
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title={
                    mine.data?.length
                      ? "لا توجد بلاغات بهذه الحالة"
                      : "لم تضيفي بلاغات بعد"
                  }
                  description={
                    mine.data?.length
                      ? "اختاري حالة أخرى لعرض البلاغات."
                      : "ستجدين هنا كل البلاغات التي تنشئينها."
                  }
                  action={
                    <button
                      className="button primary"
                      onClick={() => navTo("/new/lost")}
                    >
                      <Plus size={15} /> أضيفي أول بلاغ
                    </button>
                  }
                />
              )}
            </>
          )}
          {page === "claims" && (
            <>
              <PageHeading
                eyebrow="تحقق وتسليم آمن"
                title="طلبات الاستلام"
                subtitle="تُعرض الطلبات التي اجتازت إجابة سؤال المالك السري فقط. القرار النهائي لصاحب الغرض."
              />
              <div className="privacy-note wide">
                <ShieldCheck size={18} />
                <span>
                  لا نخزن إجابة المطالبة؛ نتحقق منها على الخادم. لا يتم كشف سؤال
                  التحقق إلا في صفحة البلاغ الخاصة بالمطالبة.
                </span>
              </div>
              {!signedIn ? (
                <LoginPrompt onLogin={() => startLogin()} />
              ) : claims.isLoading ? (
                <LoadingCards />
              ) : claims.error ? (
                <ErrorPanel
                  message={claims.error.message}
                  retry={() => claims.refetch()}
                />
              ) : claims.data?.length ? (
                <div className="claims-list">
                  {claims.data.map(row => (
                    <article className="claim-card" key={row.id}>
                      <div className="claim-icon">
                        <HeartHandshake size={19} />
                      </div>
                      <div className="claim-content">
                        <div className="claim-heading">
                          <div>
                            <span className="eyebrow">
                              طلب #{row.id} · بلاغ #{row.reportId}
                            </span>
                            <h3>{row.report.title}</h3>
                          </div>
                          <span className={`status-tag ${row.status}`}>
                            {statusArabic[row.status] || row.status}
                          </span>
                        </div>
                        <p>
                          {row.message ||
                            "طلب استلام بعد اجتياز سؤال التحقق الخاص."}
                        </p>
                        <small>
                          {dateText(row.createdAt)} ·{" "}
                          {row.ownerId === user?.id
                            ? "أنتِ صاحبة البلاغ"
                            : "طلبك"}
                        </small>
                      </div>
                      {row.ownerId === user?.id && row.status === "pending" && (
                        <div className="claim-actions">
                          <button
                            className="button secondary"
                            onClick={() =>
                              reviewClaim.mutate({
                                claimId: row.id,
                                decision: "rejected",
                              })
                            }
                          >
                            <CircleX size={15} /> رفض
                          </button>
                          <button
                            className="button primary"
                            onClick={() =>
                              reviewClaim.mutate({
                                claimId: row.id,
                                decision: "approved",
                              })
                            }
                          >
                            <Check size={15} /> موافقة
                          </button>
                        </div>
                      )}
                      {row.ownerId === user?.id &&
                        row.status === "approved" && (
                          <button
                            className="button primary"
                            onClick={() => {
                              if (
                                confirm(
                                  "هل تم تسليم الغرض بالفعل؟ سيُغلق البلاغ ويظهر كتمت إعادته."
                                )
                              )
                                completeClaim.mutate({ claimId: row.id });
                            }}
                          >
                            <CheckCheck size={15} /> تأكيد التسليم
                          </button>
                        )}
                      {row.status === "completed" &&
                        row.requesterId === user?.id && (
                          <RatingWidget claimId={row.id} />
                        )}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={HeartHandshake}
                  title="لا توجد طلبات استلام"
                  description="عند التحقق من ملكية غرض معثور عليه، ستظهر الطلبات هنا."
                />
              )}
            </>
          )}
          {page === "notifications" && (
            <>
              <PageHeading
                eyebrow="متابعة النشاط"
                title="الإشعارات"
                subtitle="تنبيهات المطابقات وطلبات الاستلام والتحديثات المهمة."
                action={
                  signedIn && unread > 0 ? (
                    <button
                      className="button secondary"
                      onClick={() => markAllRead.mutate()}
                    >
                      تحديد الكل كمقروء <CheckCheck size={15} />
                    </button>
                  ) : undefined
                }
              />
              {!signedIn ? (
                <LoginPrompt onLogin={() => startLogin()} />
              ) : notices.isLoading ? (
                <LoadingCards />
              ) : notices.error ? (
                <ErrorPanel
                  message={notices.error.message}
                  retry={() => notices.refetch()}
                />
              ) : notices.data?.length ? (
                <div className="notifications-list">
                  {notices.data.map(note => (
                    <button
                      key={note.id}
                      className={`notification-row ${note.isRead ? "read" : "unread"}`}
                      onClick={() => {
                        if (!note.isRead) markRead.mutate({ id: note.id });
                        if (note.reportId) navTo(`/reports/${note.reportId}`);
                      }}
                    >
                      <span
                        className={`notification-icon ${note.kind.includes("match") ? "teal" : "amber"}`}
                      >
                        {note.kind.includes("match") ? (
                          <Sparkles size={17} />
                        ) : (
                          <Bell size={17} />
                        )}
                      </span>
                      <span className="notification-copy">
                        <strong>{note.message}</strong>
                        <small>{dateText(note.createdAt)}</small>
                      </span>
                      {!note.isRead && <i className="unread-dot" />}
                      <ArrowLeft size={15} />
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={Bell}
                  title="كل شيء هادئ هنا"
                  description="سنخبرك عند العثور على مطابقة محتملة أو وصول طلب استلام."
                />
              )}
            </>
          )}
          {page === "map" && (
            <>
              <PageHeading
                eyebrow="استكشاف مكاني"
                title="خريطة البلاغات"
                subtitle="المواقع العامة تقريبية لحماية الخصوصية. المسافة جزء من درجة المطابقة وليست إثبات ملكية."
              />
              <div className="map-layout">
                <section className="panel map-panel">
                  <div className="map-panel-head">
                    <span>
                      <MapPin size={16} /> خريطة المجتمع
                    </span>
                    <div>
                      <span className="legend-dot lost-dot" /> مفقود{" "}
                      <span className="legend-dot found-dot" /> معثور عليه
                    </div>
                  </div>
                  {reportsQuery.data ? (
                    <MapCanvas items={reportsQuery.data} />
                  ) : (
                    <EmptyState
                      title="تحميل بيانات الخريطة"
                      description="يتم جلب البلاغات المتاحة."
                    />
                  )}
                </section>
                <aside className="panel map-side">
                  <span className="eyebrow">في النطاق</span>
                  <h2>{pageReports.length} بلاغ مفتوح</h2>
                  <p>
                    يمكن إظهار النقاط التي أضاف أصحابها إحداثيات تقريبية. لا
                    تعرض الخريطة مواقع خاصة دقيقة.
                  </p>
                  <div className="map-side-stats">
                    <span>
                      <i className="legend-dot lost-dot" /> مفقود
                    </span>
                    <b>{stat?.lost ?? 0}</b>
                    <span>
                      <i className="legend-dot found-dot" /> معثور عليه
                    </span>
                    <b>{stat?.found ?? 0}</b>
                  </div>
                  <button
                    className="button secondary full"
                    onClick={() => navTo("/search")}
                  >
                    استكشاف البلاغات <ArrowLeft size={15} />
                  </button>
                </aside>
              </div>
            </>
          )}
          {page === "analytics" && (
            <>
              <PageHeading
                eyebrow="صورة المجتمع"
                title="التحليلات"
                subtitle="مؤشرات مجمعة عن الفئات والمناطق وحالات الاستعادة."
              />
              <div className="metrics-grid analytics-metrics">
                <Metric
                  label="إجمالي البلاغات"
                  value={stat?.total ?? "—"}
                  hint="كل البلاغات المسجلة"
                  icon={Package}
                />
                <Metric
                  label="بلاغات مفقودة"
                  value={stat?.lost ?? "—"}
                  hint="بانتظار المطابقة"
                  icon={Search}
                  tone="amber"
                />
                <Metric
                  label="بلاغات معثور عليها"
                  value={stat?.found ?? "—"}
                  hint="قد تعود إلى أصحابها"
                  icon={HeartHandshake}
                  tone="green"
                />
                <Metric
                  label="نسبة الاستعادة"
                  value={`${stat?.recoveryRate ?? 0}%`}
                  hint={`${stat?.resolved ?? 0} بلاغات محلولة`}
                  icon={TrendingUp}
                  tone="blue"
                />
              </div>
              <div className="analytics-grid">
                <section className="panel chart-panel">
                  <div className="panel-title">
                    <div>
                      <span className="eyebrow">أكثر الفئات تكرارًا</span>
                      <h2>حسب نوع الغرض</h2>
                    </div>
                    <ChartNoAxesColumnIncreasing size={17} />
                  </div>
                  {stat?.topCategories?.length ? (
                    stat.topCategories.map(row => (
                      <BarRow
                        key={row.name}
                        label={categoryArabic[row.name] || row.name}
                        value={row.count}
                        max={Math.max(...stat.topCategories.map(i => i.count))}
                      />
                    ))
                  ) : (
                    <EmptyState
                      title="لا توجد بيانات كافية"
                      description="تظهر الإحصائيات بعد تسجيل البلاغات."
                    />
                  )}
                </section>
                <section className="panel chart-panel">
                  <div className="panel-title">
                    <div>
                      <span className="eyebrow">نقاط متكررة</span>
                      <h2>حسب المكان العام</h2>
                    </div>
                    <MapPin size={17} />
                  </div>
                  {stat?.topLocations?.length ? (
                    stat.topLocations.map(row => (
                      <BarRow
                        key={row.name}
                        label={row.name}
                        value={row.count}
                        max={Math.max(...stat.topLocations.map(i => i.count))}
                        tone="blue"
                      />
                    ))
                  ) : (
                    <EmptyState
                      title="لا توجد بيانات كافية"
                      description="ستظهر المناطق الأكثر تكرارًا مع الوقت."
                    />
                  )}
                </section>
              </div>
              <div className="privacy-note wide">
                <ShieldCheck size={16} />
                <span>
                  التحليلات مجمّعة ولا تعرض هوية المستخدمين أو بيانات أسئلة
                  التحقق.
                </span>
              </div>
            </>
          )}
          {page === "algorithms" && <AlgorithmsLab />}
          {page === "admin" && (
            <>
              <PageHeading
                eyebrow="مساحة المشرفين"
                title="لوحة الإدارة"
                subtitle="إدارة البلاغات والمستخدمين من حساب يحمل صلاحية admin."
              />
              {!signedIn ? (
                <LoginPrompt onLogin={() => startLogin()} />
              ) : user?.role !== "admin" ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="صلاحية المشرف مطلوبة"
                  description="حسابك الحالي لا يملك صلاحية إدارة النظام."
                />
              ) : adminOverview.data ? (
                <>
                  <div className="seed-row">
                    <button
                      type="button"
                      className="button primary"
                      data-testid="seed-demo"
                      disabled={seedDemo.isPending}
                      onClick={() => seedDemo.mutate()}
                    >
                      {seedDemo.isPending ? "جارٍ الإضافة..." : "إضافة بيانات تجريبية للعرض"}
                    </button>
                    <span>بلاغات ومطابقات وطلبات استلام جاهزة للعرض. آمنة إذا ضغطتها مرتين.</span>
                  </div>
                  <div className="metrics-grid">
                    <Metric
                      label="المستخدمون"
                      value={adminOverview.data.users}
                      hint="حسابات مسجلة"
                      icon={Users}
                    />
                    <Metric
                      label="البلاغات"
                      value={adminOverview.data.reports}
                      hint="إجمالي البلاغات"
                      icon={Package}
                      tone="green"
                    />
                    <Metric
                      label="طلبات الاستلام"
                      value={adminOverview.data.claims}
                      hint="طلبات مسجلة"
                      icon={HeartHandshake}
                      tone="amber"
                    />
                  </div>
                  <section className="panel admin-table">
                    <div className="panel-title">
                      <div>
                        <span className="eyebrow">أحدث السجلات</span>
                        <h2>البلاغات</h2>
                      </div>
                    </div>
                    <div className="admin-filter-row">
                      <label className="filter-control">
                        <Filter size={15} />
                        <select
                          value={adminStatusFilter}
                          onChange={e => setAdminStatusFilter(e.target.value)}
                        >
                          <option value="">كل الحالات</option>
                          <option value="open">مفتوح</option>
                          <option value="pending">قيد التسليم</option>
                          <option value="returned">تمت الإعادة</option>
                          <option value="resolved">تم الحل</option>
                          <option value="closed">مغلق</option>
                        </select>
                      </label>
                      <span>{adminRows.length} بلاغ ضمن أحدث السجلات</span>
                    </div>
                    {adminRows.length ? (
                      adminRows.map(row => (
                        <div className="admin-row" key={row.id}>
                          <span className={`kind-pill ${row.kind}`}>
                            {row.kind === "lost" ? "مفقود" : "معثور"}
                          </span>
                          <strong>
                            #{row.id} · {row.title}
                          </strong>
                          <span>{row.locationLabel}</span>
                          <span className={`status-tag ${row.status}`}>
                            {statusArabic[row.status] || row.status}
                          </span>
                          {(row.status === "open" ||
                            row.status === "closed" ||
                            row.status === "resolved") && (
                            <label className="admin-report-status">
                              <span className="sr-only">تغيير حالة البلاغ</span>
                              <select
                                value={row.status}
                                disabled={setAdminReportStatus.isPending}
                                onChange={event => {
                                  const nextStatus = event.target.value as
                                    | "open"
                                    | "closed"
                                    | "resolved";
                                  if (
                                    !confirm(
                                      `تأكيد تغيير حالة البلاغ «${row.title}» إلى ${statusArabic[nextStatus]}؟`
                                    )
                                  ) {
                                    event.currentTarget.value = row.status;
                                    return;
                                  }
                                  setAdminReportStatus.mutate({
                                    reportId: row.id,
                                    status: nextStatus,
                                  });
                                }}
                              >
                                <option value="open">مفتوح</option>
                                <option value="closed">مغلق</option>
                                <option value="resolved">تم الحل</option>
                              </select>
                            </label>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="admin-empty">
                        لا توجد بلاغات بهذه الحالة ضمن أحدث السجلات.
                      </p>
                    )}
                  </section>
                  <section className="panel admin-table">
                    <div className="panel-title">
                      <div>
                        <span className="eyebrow">المجتمع</span>
                        <h2>المستخدمون</h2>
                      </div>
                      <Users size={17} />
                    </div>
                    {adminUsers.data?.map(person => (
                      <div className="admin-row" key={person.id}>
                        <span className="user-avatar small-avatar">
                          {(person.name || "م").slice(0, 1)}
                        </span>
                        <strong>{person.name || "مستخدم"}</strong>
                        <span>{person.email || "—"}</span>
                        <span className="status-tag">
                          {person.role === "admin" ? "مشرف" : "عضو"}
                        </span>
                        <select
                          aria-label="الدور"
                          value={person.role}
                          onChange={e =>
                            changeRole.mutate({
                              userId: person.id,
                              role: e.target.value as "user" | "admin",
                            })
                          }
                        >
                          <option value="user">عضو</option>
                          <option value="admin">مشرف</option>
                        </select>
                      </div>
                    ))}
                  </section>
                </>
              ) : (
                <LoadingCards />
              )}
            </>
          )}
          {page === "settings" && (
            <SettingsPage
              user={user}
              signedIn={signedIn}
              onLogin={() => startLogin()}
              save={(name, email) => profileUpdate.mutate({ name, email })}
              busy={profileUpdate.isPending}
              toggleTheme={() => toggleTheme?.()}
              theme={theme}
            />
          )}
        </div>
        <footer className="app-footer">
          <span>لُقيا — عندما تجد شيئًا، تعيد حكاية.</span>
          <span>
            <CircleHelp size={13} /> مصمم للمجتمع · {new Date().getFullYear()}
          </span>
        </footer>
      </main>
    </div>
  );
}
function LocalAuthForm({ register }: { register: boolean }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const login = trpc.auth.login.useMutation();
  const signup = trpc.auth.register.useMutation();
  const busy = login.isPending || signup.isPending;
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      if (register)
        await signup.mutateAsync({ username, password, name: name || undefined });
      else await login.mutateAsync({ username, password });
      window.location.href = "/";
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تسجيل الدخول");
    }
  };
  return (
    <form onSubmit={submit} className="local-auth-form" dir="rtl">
      {register && (
        <label className="field-label">
          الاسم
          <input
            value={name}
            maxLength={80}
            onChange={e => setName(e.target.value)}
            autoComplete="name"
          />
        </label>
      )}
      <label className="field-label">
        اسم المستخدم
        <input
          required
          value={username}
          onChange={e => setUsername(e.target.value)}
          autoComplete="username"
          dir="ltr"
        />
      </label>
      <label className="field-label">
        كلمة المرور
        <input
          required
          type="password"
          minLength={register ? 8 : 1}
          value={password}
          onChange={e => setPassword(e.target.value)}
          autoComplete={register ? "new-password" : "current-password"}
          dir="ltr"
        />
      </label>
      {error && <small role="alert">{error}</small>}
      <button className="button primary full" type="submit" disabled={busy}>
        <LogIn size={15} />
        {register ? "إنشاء حساب" : "تسجيل الدخول"}
      </button>
    </form>
  );
}
function AuthLanding({
  mode,
  signedIn,
  onLogin,
  onContinue,
}: {
  mode: "welcome" | "login" | "register";
  signedIn: boolean;
  onLogin: () => void;
  onContinue: () => void;
}) {
  const splash = mode === "welcome",
    register = mode === "register";
  return (
    <div className="auth-landing">
      <div className="auth-brand">
        <span className="brand-mark">
          <MapPin size={19} />
        </span>
        <span>
          <b>
            لُقيا<span>.</span>
          </b>
          <small>LOST & FOUND PRO</small>
        </span>
      </div>
      <div className="auth-card">
        <div className="auth-art">
          <div className="auth-art-ring" />
          <div className="auth-art-pin">
            <MapPin size={34} />
          </div>
          <span className="auth-art-chip">
            <CheckCircle2 size={13} /> وصلنا الغرض بصاحبه
          </span>
        </div>
        <span className="eyebrow">
          {splash ? "مساحة المفقودات والمعثورات" : "حساب آمن للمجتمع"}
        </span>
        <h1>
          {splash
            ? "كل غرض له طريقٌ للعودة."
            : register
              ? "انضمي إلى مجتمع لُقيا."
              : "مرحبًا بعودتك إلى لُقيا."}
        </h1>
        <p>
          {splash
            ? "منصة تساعد الناس على الإبلاغ عن المفقودات والمعثورات، وتربط البلاغات المتشابهة بذكاء وتحافظ على خصوصية تفاصيل الملكية."
            : "سجّلي الدخول باسم المستخدم وكلمة المرور لإدارة بلاغاتك وطلبات الاستلام."}
        </p>
        <div className="auth-benefits">
          <span>
            <Sparkles size={15} /> مطابقة تشرح أسبابها
          </span>
          <span>
            <ShieldCheck size={15} /> تحقق يحفظ الخصوصية
          </span>
          <span>
            <HeartHandshake size={15} /> استلام بموافقة المالك
          </span>
        </div>
        {signedIn ? (
          <button className="button primary full" onClick={onContinue}>
            الانتقال إلى لوحة المتابعة <ArrowLeft size={15} />
          </button>
        ) : (
          <LocalAuthForm register={register} />
        )}
        <div className="auth-switch">
          {register ? "لديك حساب بالفعل؟" : "مستخدمة جديدة؟"}{" "}
          <button
            onClick={() =>
              (window.location.href = register ? "/login" : "/register")
            }
          >
            {register ? "تسجيل الدخول" : "إنشاء حساب"}
          </button>
        </div>
        <small className="auth-note">
          كلمة المرور تُحفظ مشفّرة (scrypt) في قاعدة بيانات SQLite المحلية.
        </small>
      </div>
      <span className="auth-footnote">
        لُقيا · خدمة مجتمعية للحفاظ على الأشياء وإعادتها
      </span>
    </div>
  );
}
function LoadingCards() {
  return (
    <div className="reports-grid">
      <div className="skeleton-card" />
      <div className="skeleton-card" />
      <div className="skeleton-card" />
    </div>
  );
}
function ErrorPanel({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div className="panel error-panel">
      <CircleX size={19} />
      <span>{message}</span>
      <button className="text-action" onClick={retry}>
        إعادة المحاولة
      </button>
    </div>
  );
}
function LoginPrompt({ onLogin }: { onLogin: () => void }) {
  return (
    <div className="panel login-prompt">
      <span className="login-prompt-icon">
        <ShieldCheck size={24} />
      </span>
      <h2>تسجيل الدخول مطلوب</h2>
      <p>
        سجّلي الدخول للوصول إلى البيانات الخاصة وتنفيذ هذه العملية
        بأمان.
      </p>
      <button className="button primary" onClick={onLogin}>
        <LogIn size={15} /> تسجيل الدخول
      </button>
    </div>
  );
}
function ClaimPanel({
  item,
  submit,
  busy,
}: {
  item: any;
  submit: (data: any) => Promise<unknown>;
  busy: boolean;
}) {
  const [answer, setAnswer] = useState("");
  const [message, setMessage] = useState("");
  const [question, setQuestion] = useState("");
  const questionQuery = trpc.claim.question.useQuery(
    { reportId: item.id },
    { enabled: false, retry: false }
  );
  return (
    <div id="claim-answer" className="claim-form">
      <span className="eyebrow">إثبات الملكية</span>
      <h3>هل تعتقدين أن هذا الغرض لك؟</h3>
      <p>أجيبي عن سؤال التحقق الخاص دون مشاركة تفاصيلك في مكان عام.</p>
      {question ? (
        <div className="secret-question">
          <KeyRound size={16} />
          {question}
        </div>
      ) : (
        <button
          className="button secondary full"
          disabled={questionQuery.isFetching}
          onClick={async () => {
            try {
              const result = await questionQuery.refetch();
              setQuestion(result.data?.question || "");
            } catch (error) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : "تعذر تحميل سؤال التحقق"
              );
            }
          }}
        >
          إظهار سؤال المالك
        </button>
      )}
      <label className="field-label">
        الإجابة
        <input
          value={answer}
          onChange={e => setAnswer(e.target.value)}
          placeholder="الإجابة السرية"
        />
      </label>
      <label className="field-label">
        رسالة للمالك (اختياري)
        <textarea
          rows={2}
          value={message}
          onChange={e => setMessage(e.target.value)}
          placeholder="تفاصيل لترتيب الاستلام"
        />
      </label>
      <button
        className="button primary full"
        disabled={!question || !answer || busy}
        onClick={() =>
          submit({ reportId: item.id, answer, message })
            .then(() => setAnswer(""))
            .catch(() => undefined)
        }
      >
        {busy ? <span className="spinner" /> : <ShieldCheck size={15} />} إرسال
        طلب استلام موثّق
      </button>
    </div>
  );
}
function RatingWidget({ claimId }: { claimId: number }) {
  const [score, setScore] = useState(5);
  const [done, setDone] = useState(false);
  const rate = trpc.claim.rate.useMutation({
    onSuccess: () => {
      toast.success("شكرًا لتقييمك");
      setDone(true);
    },
    onError: e => toast.error(e.message),
  });
  return done ? (
    <span className="status-tag completed">تم التقييم</span>
  ) : (
    <div className="rating-widget">
      <span>قيّمي تجربة الاستلام</span>
      <select value={score} onChange={e => setScore(Number(e.target.value))}>
        <option value="5">5 — ممتازة</option>
        <option value="4">4 — جيدة جدًا</option>
        <option value="3">3 — جيدة</option>
        <option value="2">2 — مقبولة</option>
        <option value="1">1 — تحتاج تحسينًا</option>
      </select>
      <button
        className="button secondary"
        onClick={() => rate.mutate({ claimId, score })}
      >
        <Star size={14} /> إرسال
      </button>
    </div>
  );
}
function BarRow({
  label,
  value,
  max,
  tone = "teal",
}: {
  label: string;
  value: number;
  max: number;
  tone?: string;
}) {
  return (
    <div className="bar-row">
      <div>
        <span>{label}</span>
        <b>{value}</b>
      </div>
      <div className={`bar-track ${tone}`}>
        <i style={{ width: `${Math.max(4, (value / max) * 100)}%` }} />
      </div>
    </div>
  );
}
function SettingsPage({
  user,
  signedIn,
  onLogin,
  save,
  busy,
  toggleTheme,
  theme,
}: {
  user: any;
  signedIn: boolean;
  onLogin: () => void;
  save: (name: string, email: string) => void;
  busy: boolean;
  toggleTheme: () => void;
  theme: string;
}) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  useEffect(() => {
    setName(user?.name || "");
    setEmail(user?.email || "");
  }, [user?.name, user?.email]);
  return (
    <>
      <PageHeading
        eyebrow="تفضيلات الحساب"
        title="الإعدادات"
        subtitle="إدارة ملفك الشخصي وتفضيلات العرض."
      />
      {!signedIn ? (
        <LoginPrompt onLogin={onLogin} />
      ) : (
        <div className="settings-grid">
          <section className="panel settings-panel">
            <span className="eyebrow">حسابك</span>
            <h2>الملف الشخصي</h2>
            <p>بياناتك لا تظهر في البلاغات العامة.</p>
            <label className="field-label">
              الاسم
              <input value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label className="field-label">
              البريد الإلكتروني
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </label>
            <div className="settings-info">
              <span className="user-avatar">{(name || "م").slice(0, 1)}</span>
              <span>
                {user?.role === "admin" ? "مدير النظام" : "عضو المجتمع"}
              </span>
            </div>
            <button
              className="button primary"
              disabled={busy || name.trim().length < 2}
              onClick={() => save(name, email)}
            >
              {busy ? <span className="spinner" /> : <Check size={15} />} حفظ
              الملف الشخصي
            </button>
          </section>
          <section className="panel settings-panel">
            <span className="eyebrow">تخصيص</span>
            <h2>المظهر والتفضيلات</h2>
            <div className="setting-row">
              <span className="setting-icon">
                {theme === "dark" ? <Moon size={18} /> : <Sun size={18} />}
              </span>
              <span>
                <b>الوضع {theme === "dark" ? "الداكن" : "الفاتح"}</b>
                <small>اختاري المظهر المريح لعينيك</small>
              </span>
              <button
                className={`toggle ${theme === "dark" ? "on" : ""}`}
                onClick={toggleTheme}
                aria-label="تغيير المظهر"
              >
                <i />
              </button>
            </div>
            <div className="setting-row">
              <span className="setting-icon">
                <ShieldCheck size={18} />
              </span>
              <span>
                <b>حماية تفاصيل الملكية</b>
                <small>تُحفظ إجابات التحقق مشفرة ولا تُعرض علنًا</small>
              </span>
              <CheckCircle2 className="setting-check" size={17} />
            </div>
            <div className="setting-row">
              <span className="setting-icon">
                <Bell size={18} />
              </span>
              <span>
                <b>إشعارات المطابقة</b>
                <small>تظهر داخل التطبيق في صفحة الإشعارات</small>
              </span>
              <CheckCircle2 className="setting-check" size={17} />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
