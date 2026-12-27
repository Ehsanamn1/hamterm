import { parseTaskIntent } from "./agent-intent.mjs";

const MAX_MESSAGE_LENGTH = 6000;
const TOOL_DEFINITIONS = [
  { name: "tasks.create", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "tasks.list", access: "read", confirmation: "none" },
  { name: "courses.list", access: "read", confirmation: "none" },
  { name: "memories.save", access: "write-reversible", confirmation: "explicit-user-request" },
  { name: "memories.list", access: "read", confirmation: "none" },
  { name: "instructions.create", access: "write-reversible", confirmation: "explicit-user-request" },
];

function normalizeText(value) {
  return String(value || "")
    .replace(/[\u064A]/g, "ی")
    .replace(/[\u0643]/g, "ک")
    .replace(/[\u200c\s]+/g, " ")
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
  const hasCourseEntity = /درس‌ها|درس‌هایی|درس‌های من|درسهای|درس‌هام|درسهای من|کلاس‌ها|کلاس‌های من|کلاسهای من/.test(message);
  const hasReadAction = /لیست|فهرست|نشون بده|نشان بده|نمایش بده|بررسی کن|چی دارم|چیه|کدام|کدوما/.test(message);
  return hasCourseEntity && hasReadAction && !/(چطور|چگونه|چجوری|چرا|توضیح بده)/.test(message);
}

function isMemoryListRequest(message) {
  return /(?:چی|چه چیزهایی|چه اطلاعاتی).{0,30}(?:از من|درباره من).{0,30}(?:یادت|حافظه)|حافظه(?:‌ی|ی)?\s*هم‌ترم|چیزهایی که از من یادت مونده/.test(message);
}

export function getAgentToolRegistry() {
  return TOOL_DEFINITIONS.map((tool) => ({ ...tool }));
}

export function resolveAgentToolIntent(input, now = new Date()) {
  if (typeof input !== "string") return null;
  const message = normalizeText(input);
  if (!message || message.length > MAX_MESSAGE_LENGTH) return null;

  const task = parseTaskIntent(message, now);
  if (task) return { name: "tasks.create", access: "write-reversible", args: task };

  const instruction = parseInstructionIntent(message);
  if (instruction) return { name: "instructions.create", access: "write-reversible", args: instruction };

  const memory = parseMemoryIntent(message);
  if (memory) return { name: "memories.save", access: "write-reversible", args: memory };

  if (isTaskListRequest(message)) return { name: "tasks.list", access: "read", args: {} };
  if (isCourseListRequest(message)) return { name: "courses.list", access: "read", args: {} };
  if (isMemoryListRequest(message)) return { name: "memories.list", access: "read", args: {} };

  return null;
}
