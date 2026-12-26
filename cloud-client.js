(() => {
  'use strict';
  const SUPABASE_URL = 'https://meumpgygyrwojcmupxec.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_gVQ2k1zob9fGV-4bxP7L5w_IoelING6';
  const STORAGE_KEY = 'hamterm-mvp-v1';
  const client = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      })
    : null;
  let session = null;
  let bootstrappedUserId = null;
  let cloudReady = false;
  let syncing = false;
  let syncTimer = null;
  let authMode = 'signin';
  let activeConversationId = null;
  const app = () => window.HamTermApp;
  const $ = (selector) => document.querySelector(selector);
  const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
  const uuid = () => crypto.randomUUID();
  const status = (message, kind = 'neutral') => {
    const node = $('#cloud-status');
    if (node) { node.textContent = message; node.dataset.kind = kind; }
    const dot = $('#cloud-status-dot');
    if (dot) dot.dataset.kind = kind;
  };
  const errorText = error => {
    const code = error?.code || error?.name || '';
    if (code === 'Invalid login credentials') return 'ایمیل یا رمز عبور درست نیست.';
    if (/Email not confirmed/i.test(error?.message || '')) return 'ابتدا ایمیلت را از لینک ارسال‌شده تأیید کن.';
    return error?.message || 'عملیات انجام نشد؛ دوباره تلاش کن.';
  };
  function renderAuth() {
    const form = $('#cloud-auth-form');
    const userState = $('#cloud-user-state');
    const nameWrap = $('#cloud-name-wrap');
    const submit = $('#cloud-auth-submit');
    const toggle = $('#cloud-auth-toggle');
    const password = $('#cloud-password');
    if (!form) return;
    if (session?.user) {
      form.hidden = true;
      userState.hidden = false;
      $('#cloud-user-email').textContent = session.user.email || 'حساب متصل';
      if (submit) submit.disabled = true;
    } else {
      form.hidden = false;
      userState.hidden = true;
      if (nameWrap) nameWrap.hidden = authMode !== 'signup';
      if (submit) { submit.disabled = !client; submit.textContent = authMode === 'signup' ? 'ساخت حساب و ورود' : 'ورود به هم‌ترم'; }
      if (toggle) toggle.textContent = authMode === 'signup' ? 'قبلاً حساب دارم؛ ورود' : 'ساخت حساب جدید';
      if (password) password.autocomplete = authMode === 'signup' ? 'new-password' : 'current-password';
    }
  }
  function normalizeCloudRows(local, rows) {
    const profile = rows.profile || {};
    const courses = (rows.courses || []).map(c => ({
      id: c.id, name: c.name, code: c.code || '', teacher: c.teacher || '',
      note: c.note || '', color: c.color || '#7197c4', soft: c.soft || '#edf3fb', symbol: c.symbol || '▤'
    }));
    const courseIds = new Set(courses.map(c => c.id));
    const tasks = (rows.tasks || []).map(t => ({
      id: t.id, title: t.title, courseId: courseIds.has(t.course_id) ? t.course_id : '',
      due: t.due_date || '', priority: t.priority || 'medium', status: t.status || 'open', note: t.note || ''
    }));
    const instructions = (rows.instructions || []).map(i => ({
      id: i.id, title: i.title, body: i.body || '', trigger: i.trigger_text || 'فقط با درخواست من',
      enabled: i.enabled !== false, createdAt: i.created_at
    }));
    const approvals = (rows.approvals || []).map(a => ({
      id: a.id, title: a.title, detail: a.detail || '', status: a.status,
      createdAt: a.created_at, resolvedAt: a.decided_at || ''
    }));
    const messages = (rows.messages || []).map(m => ({
      id: m.id, role: m.role === 'user' ? 'user' : 'agent', text: m.content, at: m.created_at
    }));
    return {
      ...local,
      profile: { name: profile.display_name || local.profile.name || 'دانشجو', university: profile.university || local.profile.university || 'دانشگاه تهران' },
      courses, tasks, instructions, approvals,
      chat: messages.slice(-60)
    };
  }
  function ensureCloudIds(state) {
    const courseMap = new Map();
    state.courses.forEach(course => {
      const previous = course.id;
      if (!isUuid(course.id)) course.id = uuid();
      courseMap.set(previous, course.id);
    });
    state.tasks.forEach(task => {
      if (!isUuid(task.id)) task.id = uuid();
      task.courseId = courseMap.get(task.courseId) || (isUuid(task.courseId) ? task.courseId : '');
    });
    state.instructions.forEach(item => { if (!isUuid(item.id)) item.id = uuid(); });
    state.approvals.forEach(item => { if (!isUuid(item.id)) item.id = uuid(); });
    return state;
  }
  function mergeById(remote, local) {
    const map = new Map((remote || []).map(item => [item.id, item]));
    (local || []).forEach(item => { if (!map.has(item.id)) map.set(item.id, item); });
    return [...map.values()];
  }
  async function pullRows(userId) {
    const names = ['profiles','courses','tasks','standing_instructions','approvals','agent_messages'];
    const requests = names.map(name => name === 'profiles'
      ? client.from(name).select('*').eq('id', userId).maybeSingle()
      : client.from(name).select('*').eq('user_id', userId).order('created_at', { ascending: name !== 'agent_messages' }).limit(name === 'agent_messages' ? 100 : 1000));
    const results = await Promise.all(requests);
    const failed = results.find(result => result.error);
    if (failed) throw failed.error;
    const rows = {};
    names.forEach((name, index) => {
      rows[name] = results[index].data;
    });
    const allMessages = rows.agent_messages || [];
    if (allMessages.length) {
      const latestConversation = allMessages[0].conversation_id;
      rows.agent_messages = allMessages.filter(m => m.conversation_id === latestConversation).slice(0,60).reverse();
      activeConversationId = latestConversation;
      localStorage.setItem('hamterm-conversation-' + userId, latestConversation);
    }
    return {
      profile: rows.profiles,
      courses: rows.courses || [],
      tasks: rows.tasks || [],
      instructions: rows.standing_instructions || [],
      approvals: rows.approvals || [],
      messages: rows.agent_messages || []
    };
  }
  async function uploadState(state) {
    if (!session?.user) return;
    const userId = session.user.id;
    ensureCloudIds(state);
    const profile = {
      id: userId,
      display_name: String(state.profile.name || 'دانشجو').slice(0,40),
      university: String(state.profile.university || 'دانشگاه تهران').slice(0,100),
      updated_at: new Date().toISOString()
    };
    const courses = state.courses.map(c => ({
      id: c.id, user_id: userId, name: c.name, code: c.code || '',
      teacher: c.teacher || '', note: c.note || '', color: c.color || '#7197c4',
      soft: c.soft || '#edf3fb', symbol: c.symbol || '▤', updated_at: new Date().toISOString()
    }));
    const tasks = state.tasks.map(t => ({
      id: t.id, user_id: userId, course_id: t.courseId || null, title: t.title,
      note: t.note || '', due_date: t.due || null, priority: t.priority || 'medium',
      status: t.status || 'open', updated_at: new Date().toISOString()
    }));
    const instructions = state.instructions.map(i => ({
      id: i.id, user_id: userId, title: i.title, body: i.body || '',
      trigger_text: i.trigger || 'فقط با درخواست من', enabled: i.enabled !== false,
      execution_policy: 'manual', updated_at: new Date().toISOString()
    }));
    const approvals = state.approvals.map(a => ({
      id: a.id, user_id: userId, title: a.title, detail: a.detail || '',
      status: a.status || 'pending', decided_at: a.resolvedAt || null
    }));
    const operations = [
      client.from('profiles').upsert(profile, { onConflict: 'id' }),
      courses.length ? client.from('courses').upsert(courses, { onConflict: 'id' }) : Promise.resolve({ error: null }),
      tasks.length ? client.from('tasks').upsert(tasks, { onConflict: 'id' }) : Promise.resolve({ error: null }),
      instructions.length ? client.from('standing_instructions').upsert(instructions, { onConflict: 'id' }) : Promise.resolve({ error: null }),
      approvals.length ? client.from('approvals').upsert(approvals, { onConflict: 'id' }) : Promise.resolve({ error: null })
    ];
    const results = await Promise.all(operations);
    const failed = results.find(result => result.error);
    if (failed) throw failed.error;
  }
  async function bootstrapCloud() {
    if (!session?.user || !app()) return;
    const userId = session.user.id;
    activeConversationId = null;
    const localRaw = localStorage.getItem(STORAGE_KEY);
    const migrationKey = 'hamterm-migrated-' + userId;
    const migrated = localStorage.getItem(migrationKey) === '1';
    const localState = app().getState();
    syncing = true;
    try {
      if (localRaw && !migrated) {
        const accepted = window.confirm('اطلاعات موجود روی این دستگاه به حساب ابری‌ات اضافه شود؟\\n\\nاین کار داده‌های محلی را حذف نمی‌کند و اطلاعات ابری موجود را بازنویسی نمی‌کند.');
        if (!accepted) {
          cloudReady = false;
          status('ورود انجام شد؛ انتقال داده‌های این دستگاه فعلاً متوقف است. برای شروع همگام‌سازی دوباره را بزن.', 'warning');
          return;
        }
        ensureCloudIds(localState);
        await uploadState(localState);
        localStorage.setItem(migrationKey, '1');
      }
      await flushPendingDeletes();
      const remoteRows = await pullRows(userId);
      const remoteState = normalizeCloudRows(localState, remoteRows);
      if (migrated && localRaw) {
        remoteState.courses = mergeById(remoteState.courses, localState.courses);
        remoteState.tasks = mergeById(remoteState.tasks, localState.tasks);
        remoteState.instructions = mergeById(remoteState.instructions, localState.instructions);
        remoteState.approvals = mergeById(remoteState.approvals, localState.approvals);
      }
      app().replaceState(remoteState);
      cloudReady = true;
      await uploadState(app().getState());
      status('حساب متصل است؛ داده‌های ترم و گفت‌وگو همگام می‌شوند.', 'success');
      const banner = $('#agent-mode-banner');
      if (banner) banner.innerHTML = '<span>✓</span><p>دستیار هوش مصنوعی فعال است. گفت‌وگو با مدل از مسیر امن سرور انجام می‌شود و تاریخچه به حساب تو متصل است.</p>';
      app().renderAll();
    } catch (error) {
      cloudReady = false;
      status('اتصال برقرار شد، اما همگام‌سازی کامل نشد: ' + (error.message || 'خطای نامشخص'), 'error');
    } finally {
      syncing = false;
      renderAuth();
    }
  }

  async function refreshCloud() {
    if (!cloudReady || !session?.user || syncing || !app()) return;
    try {
      syncing = true;
      const local = app().getState();
      const remote = await pullRows(session.user.id);
      const next = normalizeCloudRows(local, remote);
      next.courses = mergeById(next.courses, local.courses);
      next.tasks = mergeById(next.tasks, local.tasks);
      next.instructions = mergeById(next.instructions, local.instructions);
      next.approvals = mergeById(next.approvals, local.approvals);
      app().replaceState(next);
    } catch (error) {
      status('همگام‌سازی پس‌زمینه کامل نشد؛ داده‌های محلی حفظ شده‌اند. ' + (error.message || ''), 'warning');
    } finally { syncing = false; }
  }

  function queueSync() {
    if (!cloudReady || !session?.user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      if (syncing) { queueSync(); return; }
      try {
        syncing = true;
        await uploadState(app().getState());
        status('تغییرات در فضای ابری ذخیره شد.', 'success');
      } catch (error) {
        status('ذخیره ابری ناموفق بود؛ نسخه محلی حفظ شده است. ' + (error.message || ''), 'error');
      } finally { syncing = false; }
    }, 900);
  }
  async function flushPendingDeletes() {
    if (!session?.user) return;
    const allowed = new Set(['tasks','standing_instructions']);
    let pending = [];
    try { pending = JSON.parse(localStorage.getItem('hamterm-pending-cloud-deletes') || '[]'); } catch { pending = []; }
    const remaining = [];
    for (const item of pending) {
      if (!allowed.has(item.table) || !isUuid(item.id)) continue;
      const result = await client.from(item.table).delete().eq('id', item.id).eq('user_id', session.user.id);
      if (result.error) remaining.push(item);
    }
    localStorage.setItem('hamterm-pending-cloud-deletes', JSON.stringify(remaining));
  }
  async function deleteRemote(table, id) {
    if (!session?.user || !['tasks','standing_instructions'].includes(table) || !isUuid(id)) return;
    let pending = [];
    try { pending = JSON.parse(localStorage.getItem('hamterm-pending-cloud-deletes') || '[]'); } catch { pending = []; }
    if (!pending.some(item => item.table === table && item.id === id)) pending.push({ table, id });
    localStorage.setItem('hamterm-pending-cloud-deletes', JSON.stringify(pending));
    if (cloudReady) await flushPendingDeletes();
  }
  async function send(message) {
    app().addChat('user', message);
    if (!cloudReady || !session?.user) {
      app().addChat('agent', 'حساب تو وارد شده، اما همگام‌سازی هنوز کامل نشده است. ابتدا از بخش تنظیمات «همگام‌سازی دوباره» را اجرا کن.');
      app().setOrb('error');
      return;
    }
    const userId = session.user.id;
    activeConversationId = activeConversationId || localStorage.getItem('hamterm-conversation-' + userId) || uuid();
    localStorage.setItem('hamterm-conversation-' + userId, activeConversationId);
    app().setOrb('thinking');
    const sendButton = $('#chat-form button[type="submit"]');
    if (sendButton) sendButton.disabled = true;
    try {
      const { data, error } = await client.functions.invoke('hamterm-agent', {
        body: { message, conversationId: activeConversationId }
      });
      if (error) throw error;
      if (!data || typeof data.reply !== 'string') throw new Error(data?.message || 'پاسخ مدل معتبر نبود.');
      app().addChat('agent', data.reply);
      app().setOrb('success');
      status('پاسخ مدل دریافت و در تاریخچه ذخیره شد.', 'success');
    } catch (error) {
      const message = error?.context?.status === 503
        ? 'کلید Token Harbor در Secrets پیدا نشد یا هنوز فعال نشده است.'
        : 'ارتباط با دستیار برقرار نشد: ' + (error.message || 'خطای نامشخص');
      app().addChat('agent', message + '\\n\\nپیام تو در این دستگاه باقی مانده؛ می‌توانی دوباره تلاش کنی.');
      app().setOrb('error');
      status(message, 'error');
    } finally {
      if (sendButton) sendButton.disabled = false;
    }
  }
  async function handleSession(nextSession) {
    const nextUserId = nextSession?.user?.id || null;
    session = nextSession;
    renderAuth();
    if (nextUserId) {
      if (bootstrappedUserId !== nextUserId) {
        bootstrappedUserId = nextUserId;
        await bootstrapCloud();
      }
    } else {
      bootstrappedUserId = null;
      cloudReady = false;
      activeConversationId = null;
      status('برای فعال‌کردن فضای ابری و دستیار هوشمند وارد حساب شو.');
      const banner = $('#agent-mode-banner');
      if (banner) banner.innerHTML = '<span>ⓘ</span><p>در حالت بدون ورود، اطلاعات فقط روی همین دستگاه ذخیره می‌شود و پاسخ‌های دستیار آزمایشی هستند.</p>';
    }
  }
  async function init() {
    if (!client) {
      status('کتابخانه اتصال ابری بارگذاری نشد؛ اتصال اینترنت یا CDN را بررسی کن.', 'error');
      renderAuth();
      return;
    }
    $('#cloud-auth-toggle')?.addEventListener('click', () => {
      authMode = authMode === 'signin' ? 'signup' : 'signin';
      renderAuth();
    });
    $('#cloud-auth-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const email = $('#cloud-email').value.trim();
      const password = $('#cloud-password').value;
      const displayName = $('#cloud-name').value.trim() || 'دانشجو';
      const submit = $('#cloud-auth-submit');
      submit.disabled = true;
      status('در حال بررسی اطلاعات حساب...');
      try {
        if (authMode === 'signup') {
          const { data, error } = await client.auth.signUp({
            email, password, options: { data: { display_name: displayName } }
          });
          if (error) throw error;
          if (!data.session) {
            status('حساب ساخته شد. ایمیلت را تأیید کن؛ سپس وارد هم‌ترم شو.', 'success');
          } else {
            await handleSession(data.session);
            status('حساب ساخته شد و وارد شدی.', 'success');
          }
        } else {
          const { data, error } = await client.auth.signInWithPassword({ email, password });
          if (error) throw error;
          await handleSession(data.session);
        }
      } catch (error) {
        status(errorText(error), 'error');
      } finally { renderAuth(); }
    });
    $('#cloud-reset-password')?.addEventListener('click', async () => {
      const email = $('#cloud-email').value.trim();
      if (!email) { status('ابتدا ایمیلت را وارد کن.', 'warning'); return; }
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      status(error ? errorText(error) : 'لینک بازیابی رمز به ایمیلت ارسال شد.', error ? 'error' : 'success');
    });
    $('#cloud-signout')?.addEventListener('click', async () => {
      const { error } = await client.auth.signOut();
      if (error) status(errorText(error), 'error');
      else await handleSession(null);
    });
    $('#cloud-sync-now')?.addEventListener('click', bootstrapCloud);
    window.addEventListener('focus', refreshCloud);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshCloud(); });
    setInterval(refreshCloud, 60000);
    client.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.user?.id !== session?.user?.id) {
        session = nextSession;
        setTimeout(() => handleSession(nextSession), 0);
      }
    });
    const { data, error } = await client.auth.getSession();
    if (error) status(errorText(error), 'error');
    await handleSession(data?.session || null);
    renderAuth();
  }
  window.HamTermCloud = {
    isAuthenticated: () => Boolean(session?.user),
    queueSync,
    send,
    deleteRemote,
    refreshCloud,
    init
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();