const EXPLANATION_OR_QUESTION = /(?:چطور|چگونه|چجوری|آیا|چرا|یعنی|منظورم|توضیح بده|فرق(?:ش)? چیست|چه طور)/i;
const EXPLICIT_TASK_START = /^(?:لطفاً\s*)?(?:یادم\s*بنداز|یادآوری\s*کن|ثبت\s*کن(?:ید)?|اضافه\s*کن(?:ید)?|ایجاد\s*کن(?:ید)?|برای من ثبت کن|یه کار بساز|یک کار بساز)/i;
const EXPLICIT_TASK_END = /(?:ثبت\s*کن(?:ید)?|اضافه\s*کن(?:ید)?|ایجاد\s*کن(?:ید)?)\s*[.!؟?]*$/i;
const TASK_NOUN = /کار|تکلیف|تمرین|یادآور|وظیفه|مطالعه|خواندن|تحویل|ارائه/;
const ISO_DATE = /\b(20\d{2})-(\d{2})-(\d{2})\b/;

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function isValidIsoDate(value) {
  const match = value.match(ISO_DATE);
  if (!match) return false;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return date.getFullYear() === Number(y) && date.getMonth() === Number(m) - 1 && date.getDate() === Number(d);
}

export function parseTaskIntent(input, now = new Date()) {
  if (typeof input !== "string") return null;
  const message = input.trim();
  if (!message || message.length > 6000 || EXPLANATION_OR_QUESTION.test(message)) return null;
  const startsWithExplicitAction = EXPLICIT_TASK_START.test(message);
  const endsWithExplicitAction = EXPLICIT_TASK_END.test(message) && TASK_NOUN.test(message);
  if (!startsWithExplicitAction && !endsWithExplicitAction) return null;
  const dateMatch = message.match(ISO_DATE);
  if (dateMatch && !isValidIsoDate(dateMatch[0])) return null;
  const colonTitle = message.match(/[:：]\s*(.+)$/)?.[1];
  let title = (colonTitle || message.replace(EXPLICIT_TASK_START, "").replace(EXPLICIT_TASK_END, ""))
    .replace(/(?:برای\s+)?(?:پس‌فردا|پس فردا|فردا|امروز)\s*/g, "")
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, "")
    .replace(/فوری|ضروری|خیلی مهم|کم‌اهمیت|عادی/g, "")
    .replace(/^(?:یه|یک)\s*(?:کار|تکلیف|تمرین)?\s*/,"").trim()
    .replace(/^[:：،\s]+|[.!؟?\s]+$/g, "").replace(/\s+تا\s*$/,"").replace(/\s+(?:رو|را)$/,"").trim();
  if (!title || (!TASK_NOUN.test(title) && !startsWithExplicitAction)) return null;
  title = title.slice(0, 140);
  let dueDate = dateMatch?.[0] || null;
  if (!dueDate) {
    const offset = /پس‌فردا|پس فردا/.test(message) ? 2 : /فردا/.test(message) ? 1 : /امروز/.test(message) ? 0 : null;
    if (offset !== null) dueDate = localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
  }
  const priority = /فوری|ضروری|خیلی مهم/.test(message) ? "high" : /کم‌اهمیت|عادی/.test(message) ? "low" : "medium";
  return { title, dueDate, priority };
}
