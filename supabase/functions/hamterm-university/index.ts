import { withSupabase } from "npm:@supabase/server@1";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const MOODLE_BASE = "https://elearn.ut.ac.ir";
const MOODLE_ENDPOINT = MOODLE_BASE + "/webservice/rest/server.php";
const cors = {
  "Access-Control-Allow-Origin": "https://ehsanamn1.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

const cleanText = (value: unknown, max = 1800) =>
  String(value ?? "").replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&#39;/gi, "'").replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ").trim().slice(0, max);

const makeAdminClient = () => {
  if (!SUPABASE_URL) throw new Error("supabase_url_missing");
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (!raw) throw new Error("supabase_secret_keys_unavailable");
  let secretKeys: Record<string, string>;
  try { secretKeys = JSON.parse(raw); } catch { throw new Error("supabase_secret_keys_invalid"); }
  const key = secretKeys.default;
  if (!key) throw new Error("supabase_default_secret_missing");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
};

const moodleRequest = async (token: string, functionName: string, params: Record<string, string> = {}) => {
  const form = new URLSearchParams({
    wstoken: token,
    wsfunction: functionName,
    moodlewsrestformat: "json",
  });
  for (const [key, value] of Object.entries(params)) form.set(key, value);
  const response = await fetch(MOODLE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error("moodle_http_" + response.status);
  const data = await response.json();
  if (data?.exception || data?.errorcode) {
    const code = String(data.errorcode || "moodle_api_error").slice(0, 100);
    throw new Error(code);
  }
  return data;
};

const syncMoodleData = async (admin: ReturnType<typeof makeAdminClient>, userId: string, token: string, siteInfo: any) => {
  const coursesRaw = await moodleRequest(token, "core_enrol_get_users_courses", {
    userid: String(siteInfo.userid || 0),
  });
  const courses = Array.isArray(coursesRaw) ? coursesRaw : [];
  const courseRows = courses.filter((c: any) => c?.id && c?.fullname).map((c: any) => ({
    user_id: userId,
    name: cleanText(c.fullname, 100) || "درس بدون عنوان",
    code: cleanText(c.shortname || c.id, 30),
    teacher: "",
    note: cleanText(c.summary, 500),
    external_provider: "moodle",
    external_id: String(c.id),
    updated_at: new Date().toISOString(),
  }));
  if (courseRows.length) {
    const { error } = await admin.from("courses").upsert(courseRows, { onConflict: "user_id,external_provider,external_id" });
    if (error) throw new Error("course_sync_failed");
  }
  const { data: storedCourses, error: storedCoursesError } = await admin.from("courses")
    .select("id,external_id").eq("user_id", userId).eq("external_provider", "moodle");
  if (storedCoursesError) throw new Error("course_mapping_failed");
  const courseMap = new Map((storedCourses || []).map((c: any) => [String(c.external_id), c.id]));

  let assignments: any[] = [];
  let assignmentWarning = false;
  if (courses.length) {
    const params: Record<string, string> = {};
    courses.slice(0, 100).forEach((course: any, i: number) => { params["courseids[" + i + "]"] = String(course.id); });
    try {
      const assignRaw = await moodleRequest(token, "mod_assign_get_assignments", params);
      assignments = (assignRaw?.courses || []).flatMap((c: any) =>
        (c.assignments || []).map((a: any) => ({ ...a, moodleCourseId: c.id, courseName: c.fullname }))
      );
    } catch {
      assignmentWarning = true;
    }
  }

  const taskRows = assignments.filter(a => a?.id && a?.name).map(a => ({
    user_id: userId,
    course_id: courseMap.get(String(a.moodleCourseId)) || null,
    title: cleanText(a.name, 160) || "تکلیف بدون عنوان",
    note: cleanText(a.intro, 2000),
    due_date: Number(a.duedate) > 0 ? new Date(Number(a.duedate) * 1000).toISOString().slice(0, 10) : null,
    priority: "medium",
    status: "open",
    source: "university",
    external_provider: "moodle",
    external_id: "assignment:" + String(a.moodleCourseId) + ":" + String(a.id),
    updated_at: new Date().toISOString(),
  }));
  if (taskRows.length) {
    const { error } = await admin.from("tasks").upsert(taskRows, { onConflict: "user_id,external_provider,external_id" });
    if (error) throw new Error("assignment_sync_failed");
  }

  const assignmentEvents = assignments.filter(a => a?.id && Number(a.duedate) > 0).map(a => ({
    user_id: userId,
    course_id: courseMap.get(String(a.moodleCourseId)) || null,
    title: cleanText(a.name, 160) || "موعد تحویل تکلیف",
    description: cleanText([a.courseName, a.intro].filter(Boolean).join(" — "), 2000),
    event_type: "deadline",
    start_at: new Date(Number(a.duedate) * 1000).toISOString(),
    end_at: null,
    reminder_at: null,
    status: "scheduled",
    source: "university",
    external_provider: "moodle",
    external_id: "assignment:" + String(a.moodleCourseId) + ":" + String(a.id),
    updated_at: new Date().toISOString(),
  }));

  let calendarEvents: any[] = [];
  let calendarWarning = false;
  try {
    const now = Math.floor(Date.now() / 1000);
    const calendarRaw = await moodleRequest(token, "core_calendar_get_calendar_events", {
      "options[userevents]": "1",
      "options[siteevents]": "0",
      "options[timestart]": String(now - 30 * 86400),
      "options[timeend]": String(now + 365 * 86400),
      "options[ignorehidden]": "1",
    });
    calendarEvents = (calendarRaw?.events || []).filter((e: any) => e?.id && Number(e.timestart) > 0).map((e: any) => {
      const start = Number(e.timestart);
      const duration = Math.max(0, Number(e.timeduration) || 0);
      const type = e.eventtype === "course" ? "class" : e.eventtype === "due" ? "deadline" : "personal";
      return {
        user_id: userId,
        course_id: courseMap.get(String(e.courseid)) || null,
        title: cleanText(e.name, 160) || "رویداد دانشگاه",
        description: cleanText(e.description, 2000),
        event_type: type,
        start_at: new Date(start * 1000).toISOString(),
        end_at: duration ? new Date((start + duration) * 1000).toISOString() : null,
        reminder_at: null,
        status: "scheduled",
        source: "university",
        external_provider: "moodle",
        external_id: "event:" + String(e.id),
        updated_at: new Date().toISOString(),
      };
    });
  } catch {
    calendarWarning = true;
  }
  const eventRows = [...assignmentEvents, ...calendarEvents];
  if (eventRows.length) {
    const { error } = await admin.from("calendar_events").upsert(eventRows, { onConflict: "user_id,external_provider,external_id" });
    if (error) throw new Error("calendar_sync_failed");
  }

  const nowIso = new Date().toISOString();
  const warnings = [assignmentWarning ? "assignments_unavailable" : "", calendarWarning ? "calendar_events_unavailable" : ""].filter(Boolean);
  const { error: connectionError } = await admin.from("university_connections").upsert({
    user_id: userId, provider: "moodle", base_url: MOODLE_BASE, status: "connected",
    site_name: cleanText(siteInfo.sitename, 120), moodle_user_id: Number(siteInfo.userid) || null,
    last_checked_at: nowIso, last_synced_at: nowIso, last_error: warnings.join(", ") || null, updated_at: nowIso,
  }, { onConflict: "user_id" });
  if (connectionError) throw new Error("connection_status_update_failed");
  return { courses: courseRows.length, assignments: taskRows.length, calendarEvents: eventRows.length, warnings };
};

const handler = withSupabase({ auth: "user" }, async (req, ctx) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let body: { action?: unknown; token?: unknown };
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const userId = ctx.userClaims?.id || ctx.jwtClaims?.sub;
  if (!userId) return json({ error: "unauthorized" }, 401);
  const action = String(body.action || "");
  if (!["connect", "sync", "status", "disconnect"].includes(action)) return json({ error: "invalid_action" }, 400);

  if (action === "status") {
    const { data, error } = await ctx.supabase.from("university_connections")
      .select("provider,base_url,status,site_name,moodle_user_id,last_checked_at,last_synced_at,last_error")
      .eq("user_id", userId).maybeSingle();
    if (error) return json({ error: "connection_status_unavailable" }, 500);
    return json({ connection: data || null });
  }
  if (action === "disconnect") {
    const { data, error } = await ctx.supabase.rpc("delete_university_token");
    if (error) return json({ error: "disconnect_failed" }, 500);
    return json({ disconnected: data === true });
  }
  if (action === "connect") {
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (token.length < 20 || token.length > 512) return json({ error: "invalid_webservice_token" }, 400);
    const { error: storeError } = await ctx.supabase.rpc("store_university_token", { p_token: token });
    if (storeError) return json({ error: "secure_token_storage_failed" }, 500);
  }

  let admin: ReturnType<typeof makeAdminClient>;
  try { admin = makeAdminClient(); } catch (e) {
    return json({ error: e instanceof Error ? e.message : "admin_client_unavailable" }, 503);
  }
  const { data: token, error: tokenError } = await admin.rpc("read_university_token", { p_user_id: userId });
  if (tokenError || typeof token !== "string" || !token) return json({ error: "university_not_connected" }, 409);

  try {
    const siteInfo = await moodleRequest(token, "core_webservice_get_site_info");
    if (!siteInfo?.userid) throw new Error("moodle_site_info_incomplete");
    const result = await syncMoodleData(admin, userId, token, siteInfo);
    return json({ connected: true, siteName: cleanText(siteInfo.sitename, 120), ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "moodle_connection_failed";
    await admin.from("university_connections").upsert({
      user_id: userId, provider: "moodle", base_url: MOODLE_BASE, status: "error",
      last_checked_at: new Date().toISOString(), last_error: message.slice(0, 500), updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    return json({ error: "moodle_sync_failed", detail: message.slice(0, 160) }, 502);
  }
});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  return await handler(req);
});
