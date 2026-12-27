import { parseTaskIntent } from "./agent-intent.mjs";

const MAX_MESSAGE_LENGTH = 6000;
const TOOL_DEFINITIONS = [
  { name: "tasks.create", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "tasks.list", access: "read", confirmation: "none" },
  { name: "courses.list", access: "read", confirmation: "none" },
  { name: "memories.save", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "memories.list", access: "read", confirmation: "none" },
  { name: "instructions.create", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "calendar.create", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "calendar.list", access: "read", confirmation: "none" },
  { name: "tasks.complete", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "approvals.create", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "approvals.list", access: "read", confirmation: "none" },
  { name: "documents.list", access: "read", confirmation: "none" },
];

function normalizeText(value) {
  return String(value || "")
    .replace(/[\u064A]/g, "ی")
    .replace(/[\u0643]/g, "ک")
    .replace(/\s+/g, " ")
    .trim();
}

function parseMemoryIntent(message) {
  const match = message.match(/^(?:لطفاً\s*)?(?:یادت\s*باشه|به\s*خاطر\s*بسپار|از\s*این\s*به\s*بعد|ترجیحم\s*اینه|هدفم\s*اینه|محدودیتم\s*اینه)\s*[:،-]?\s*([\s\S]{3,1500})$/i);
  if (!match?.[1]) return null;
  const content = normalizeText(match[1]).slice(0, 1500);
  const memoryType = /هدف/.test(message) ? "goal"
    : /هر روز|هر هفته|روال|برنامه ثابت/.test(message) ? "routine"
    : /محدودیت|نباید|نکن/.test(message) ? "constraint" : "preference";
  return { content, memoryType };
}

function parseInstructionIntent(message) {
  if (!/دستور\s*دائمی|قانون\s*دائمی/.test(message)) return null;
  if (/(?:چطور|چگونه|چجوری|آیا|چرا|توضیح بده)/.test(message)) return null;
  const explicit = /^(?:لطفاً\s*)?(?:(?:یه|یک)\s*)?(?:دستور|قانون)\s*دائمی\s*(?:بساز|ایجاد\s*کن|ثبت\s*کن|ذخیره\s*کن)?\s*[:：،-]?\s*([\s\S]{3,2000})$/;
  const match = message.match(explicit);
  if (!match?.[1]) return null;
  const body = normalizeText(match[1]).slice(0, 2000);
  const title = (body.split(/[.!؟?\n]/)[0] || "دستور دائمی").slice(0, 100);
  return { body, title, triggerText: "فقط با درخواست من", executionPolicy: "manual" };
}

function isTaskListRequest(message) {
  const hasTaskEntity = /کارها|کارهای من|وظایف|وظیفه‌هام|تکالیف|تکلیف‌هام|موعدها|موعد تکالیف/.test(message);
  const hasReadAction = /لیست|فهرست|نشون بده|نشان بده|نمایش بده|بررسی کن|چی دارم|چیه|کدام|کدوما|نزدیک|مانده/.test(message);
  return hasTaskEntity && hasReadAction && !/(چطور|چگونه|چجوری|چرا|توضیح بده)/.test(message);
}

function isCourseListRequest(message) {
  const hasCourseEntity = /درس‌ها|درس‌های|درس‌هایی|درسهای|درس‌هام|درسهای من|کلاس‌ها|کلاس‌های|کلاسهای من/.test(message);
  const hasReadAction = /لیست|فهرست|نشون بده|نشان بده|نمایش بده|بررسی کن|چی دارم|چیه|کدام|کدوما|دارم/.test(message);
  return hasCourseEntity && hasReadAction && !/(چطور|چگونه|چجوری|چرا|توضیح بده)/.test(message);
}

function isMemoryListRequest(message) {
  return /(?:چی|چه چیزهایی|چه اطلاعاتی).{0,30}(?:از من|درباره من).{0,30}(?:یادت|حافظه)|حافظه(?:‌ی|ی)?\s*هم‌ترم|چیزهایی که از من یادت مونده/.test(message);
}
function toLatinDigits(value) {
  return String(value || "").replace(/[۰-۹٠-٩]/g, digit => {
    const fa = "۰۱۲۳۴۵۶۷۸۹";
    const ar = "٠١٢٣٤٥٦٧٨٩";
    const index = fa.indexOf(digit);
    return String(index >= 0 ? index : ar.indexOf(digit));
  });
}

function zonedDateParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.filter(part => part.type !== "literal").map(part => [part.type, Number(part.value)]));
}

function zonedLocalToUtc(date, hour, minute, timeZone) {
  const [year, month, day] = date.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute, 0);
  let candidate = target;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = zonedDateParts(new Date(candidate), timeZone);
    const represented = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
    const delta = target - represented;
    candidate += delta;
    if (delta === 0) break;
  }
  const finalParts = zonedDateParts(new Date(candidate), timeZone);
  if (finalParts.year !== year || finalParts.month !== month || finalParts.day !== day
    || finalParts.hour !== hour || finalParts.minute !== minute) return null;
  return new Date(candidate);
}

function parseCalendarDateTime(input, now = new Date(), timeZone = "UTC") {
  const message = toLatinDigits(input);
  let date = message.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/)?.[0] || null;
  if (!date) {
    const offset = /پس‌فردا|پس فردا/.test(message) ? 2 : /فردا/.test(message) ? 1 : /امروز/.test(message) ? 0 : null;
    if (offset === null) return null;
    const localNow = zonedDateParts(now, timeZone);
    const next = new Date(Date.UTC(localNow.year, localNow.month - 1, localNow.day + offset, 12));
    date = next.toISOString().slice(0, 10);
  }
  const time = message.match(/(?:ساعت|راس)\s*(\d{1,2})(?::(\d{2}))?/);
  if (!time) return null;
  const hour = Number(time[1]);
  const minute = Number(time[2] || 0);
  if (hour > 23 || minute > 59) return null;
  const parsed = zonedLocalToUtc(date, hour, minute, timeZone);
  if (!parsed) return null;
  return { startAt: parsed.toISOString(), endAt: new Date(parsed.getTime() + 60 * 60 * 1000).toISOString(), date, hour, minute, timeZone };
}

function parseCalendarCreateIntent(message, now = new Date(), timeZone = "UTC") {
  const hasAction = /ثبت کن|اضافه کن|قرار بده|بذار(?:ش)?|یادآوری کن|یادم بنداز/.test(message);
  const hasCalendar = /تقویم|یادآور|یادآوری|برنامه/.test(message);
  if (!hasAction || !hasCalendar || /(?:چطور|چگونه|چجوری|آیا|چرا|توضیح بده)/.test(message)) return null;
  const when = parseCalendarDateTime(message, now, timeZone);
  if (!when) return null;
  const normalizedMessage = toLatinDigits(message);
  let title = normalizedMessage.match(/[:：]\s*(.+)$/)?.[1] || normalizedMessage;
  title = title
    .replace(/^(?:لطفاً\s*)?/, "")
    .replace(/(?:لطفاً\s*)?(?:در\s*)?تقویم(?:م)?\s*(?:ثبت کن|اضافه کن|قرار بده)?/g, "")
    .replace(/(?:یادآوری کن|یادم بنداز|ثبت کن|اضافه کن|قرار بده|بذار(?:ش)?)/g, "")
    .replace(/(?:پس‌فردا|پس فردا|فردا|امروز)\s*/g, "")
    .replace(/(?:ساعت|راس)\s*\d{1,2}(?::\d{2})?/g, "")
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, "")
    .replace(/[:：،\s]+$/g, "").replace(/\s+(?:رو|را)$/,"").trim();
  if (title.length < 2) title = "یادآوری شخصی";
  const eventType = /امتحان/.test(title) ? "exam"
    : /کلاس|جلسه/.test(title) ? "class"
    : /تحویل|موعد|ددلاین/.test(title) ? "deadline"
    : /یادآوری|یادآور/.test(message) ? "reminder" : "study";
  return { title: title.slice(0, 160), eventType, ...when, description: "ثبت‌شده با درخواست صریح دانشجو" };
}

function isCalendarListRequest(message) {
  return /(?:تقویم|برنامه).*(?:نشون بده|نشان بده|نمایش بده|بررسی کن|این هفته|امروز|فردا)|(?:رویدادها|برنامه‌های من)/.test(message)
    && !/(?:چطور|چگونه|چجوری|چرا|توضیح بده)/.test(message);
}

function parseTaskCompletionIntent(message) {
  const explicit = /^(?:لطفاً\s*)?(?:کار|تکلیف|تمرین)\s+(.+?)\s+(?:رو|را)\s+(?:انجام‌شده|تکمیل‌شده|تمام‌شده)\s*(?:علامت بزن|ثبت کن|کن)$/;
  const match = message.match(explicit);
  return match?.[1] ? { title: match[1].trim().slice(0, 140) } : null;
}

function parseApprovalCreateIntent(message) {
  if (!/(?:درخواست تأیید|درخواست تایید|برای تأیید|برای تایید|تأیید نهایی|تایید نهایی)/.test(message)) return null;
  if (/(?:چطور|چگونه|چجوری|آیا|چرا|توضیح بده)/.test(message)) return null;
  if (!/(?:بساز|ایجاد کن|ثبت کن|درخواست بده)\s*[.!؟?]*$/.test(message)) return null;
  const detail = message.trim().slice(0, 1600);
  const title = (detail.split(/[.!؟?\n]/)[0] || "درخواست تأیید").slice(0, 160);
  return { title, detail };
}


export function getAgentToolRegistry() {
  return TOOL_DEFINITIONS.map((tool) => ({ ...tool }));
}

export function resolveAgentToolIntent(input, now = new Date(), timeZone = "UTC") {
  if (typeof input !== "string") return null;
  const message = normalizeText(input);
  if (!message || message.length > MAX_MESSAGE_LENGTH) return null;
  let taskNow = now;
  try {
    const local = zonedDateParts(now, timeZone);
    taskNow = new Date(Date.UTC(local.year, local.month - 1, local.day, 12));
  } catch { taskNow = now; }

  const calendarCreate = parseCalendarCreateIntent(message, now, timeZone);
  if (calendarCreate) return { name: "calendar.create", access: "write-reversible", args: calendarCreate };
  const malformedCalendarRequest = /(?:تقویم|یادآوری|یادآور)/.test(message)
    && /(?:ساعت|راس)/.test(message)
    && /(?:ثبت کن|اضافه کن|قرار بده|بذار|یادم بنداز|یادآوری کن)/.test(message);
  if (malformedCalendarRequest) return null;

  const task = parseTaskIntent(message, taskNow);
  if (task) return { name: "tasks.create", access: "write-reversible", args: task };

  const instruction = parseInstructionIntent(message);
  if (instruction) return { name: "instructions.create", access: "write-reversible", args: instruction };

  const completion = parseTaskCompletionIntent(message);
  if (completion) return { name: "tasks.complete", access: "write-reversible", args: completion };

  const approval = parseApprovalCreateIntent(message);
  if (approval) return { name: "approvals.create", access: "write-reversible", args: approval };

  const memory = parseMemoryIntent(message);
  if (memory) return { name: "memories.save", access: "write-reversible", args: memory };

  if (isTaskListRequest(message)) return { name: "tasks.list", access: "read", args: {} };
  if (isCourseListRequest(message)) return { name: "courses.list", access: "read", args: {} };
  if (isMemoryListRequest(message)) return { name: "memories.list", access: "read", args: {} };
  if (isCalendarListRequest(message)) return { name: "calendar.list", access: "read", args: {} };
  if (/تأییدها|تاییدها|در انتظار تأیید|در انتظار تایید/.test(message)) return { name: "approvals.list", access: "read", args: {} };
  if (/فایل‌ها|فایل‌های|فایلهای|فایل‌های من|اسناد|سندهای من/.test(message)) return { name: "documents.list", access: "read", args: {} };

  return null;
}
