import assert from "node:assert/strict";
import { getAgentToolRegistry, resolveAgentToolIntent } from "../supabase/functions/_shared/agent-tools.mjs";

const now = new Date(2026, 11, 27, 0, 30);
assert.deepEqual(getAgentToolRegistry().map((tool) => tool.name), [
  "tasks.create",
  "tasks.list",
  "courses.list",
  "memories.save",
  "memories.list",
  "instructions.create",
  "calendar.create",
  "calendar.list",
  "tasks.complete",
  "approvals.create",
  "approvals.list",
  "documents.list",
]);

assert.deepEqual(resolveAgentToolIntent("یادم بنداز فردا تمرین حسابداری رو انجام بدم", now), {
  name: "tasks.create",
  access: "write-reversible",
  args: { title: "تمرین حسابداری رو انجام بدم", dueDate: "2026-12-28", priority: "medium" },
});
assert.equal(resolveAgentToolIntent("یادم بنداز چطور تکلیف حسابداری رو حل کنم", now), null);
assert.equal(resolveAgentToolIntent("کارهای من رو نشون بده")?.name, "tasks.list");
assert.equal(resolveAgentToolIntent("تکالیفم چیه؟")?.name, "tasks.list");
assert.equal(resolveAgentToolIntent("موعد تکالیفم رو بررسی کن")?.name, "tasks.list");
assert.equal(resolveAgentToolIntent("درس‌های این ترمم رو نشون بده")?.name, "courses.list");
assert.equal(resolveAgentToolIntent("چه درس‌هایی دارم؟")?.name, "courses.list");
assert.equal(resolveAgentToolIntent("چی از من یادت مونده؟")?.name, "memories.list");
assert.deepEqual(resolveAgentToolIntent("یادت باشه: ترجیحم اینه که جواب‌ها فارسی و دقیق باشند"), {
  name: "memories.save",
  access: "write-reversible",
  args: { content: "ترجیحم اینه که جواب‌ها فارسی و دقیق باشند", memoryType: "preference" },
});
assert.equal(resolveAgentToolIntent("چطور دستور دائمی بسازم؟"), null);
assert.equal(resolveAgentToolIntent("یه دستور دائمی بساز که قبل از موعد تکالیف یادآوری کنم")?.name, "instructions.create");
assert.equal(resolveAgentToolIntent("سلام، درباره درس‌ها حرف بزنیم"), null);
assert.equal(resolveAgentToolIntent(""), null);
assert.equal(resolveAgentToolIntent("x".repeat(6001)), null);

assert.equal(resolveAgentToolIntent("فردا ساعت ۹ مطالعه مدیریت مالی رو در تقویم ثبت کن", now)?.name, "calendar.create");
assert.equal(resolveAgentToolIntent("برای فردا ساعت ۲۵ یادآوری ثبت کن", now), null);
assert.equal(resolveAgentToolIntent("تقویم این هفته‌ام رو نشون بده")?.name, "calendar.list");
const tehranIntent = resolveAgentToolIntent(
  "فردا ساعت ۹ مطالعه مدیریت مالی رو در تقویم ثبت کن",
  new Date("2026-12-27T12:00:00.000Z"),
  "Asia/Tehran"
);
assert.equal(tehranIntent?.name, "calendar.create");
assert.equal(tehranIntent?.args.startAt, "2026-12-28T05:30:00.000Z");
assert.equal(tehranIntent?.args.title, "مطالعه مدیریت مالی");
assert.equal(resolveAgentToolIntent("تکلیف آمار رو انجام‌شده علامت بزن")?.name, "tasks.complete");
assert.equal(resolveAgentToolIntent("برای ارسال این ایمیل به استاد درخواست تأیید بساز")?.name, "approvals.create");
assert.equal(resolveAgentToolIntent("چه چیزهایی در انتظار تأیید هستند؟")?.name, "approvals.list");
assert.equal(resolveAgentToolIntent("فایل‌های من رو نشون بده")?.name, "documents.list");
console.log("Agent tool registry tests passed.");
