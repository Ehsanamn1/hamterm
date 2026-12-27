(() => {
  'use strict';
  const SUPABASE_URL = 'https://meumpgygyrwojcmupxec.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_gVQ2k1zob9fGV-4bxP7L5w_IoelING6';
  const STORAGE_KEY = 'hamterm-mvp-v1';
  const client = window.supabase?.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      })
    : null;
  let session = null;
  let bootstrappedUserId = null;
  let cloudReady = false;
  let syncing = false;
  let syncTimer = null;
  let activeConversationId = null;
  let bootstrapInFlight = null;
  let activeAgentRunId = null;
  let activeAgentController = null;
  const app = () => window.HamTermApp;
  const setOrb = mode => {
    const current = app();
    if (typeof current?.setOrb === 'function') {
      current.setOrb(mode);
      return true;
    }
    document.dispatchEvent(new CustomEvent('hamterm:mascot-state', { detail: { state: mode } }));
    console.warn('HamTerm mascot controller is not ready; state event was dispatched instead.');
    return false;
  };
  const $ = (selector) => document.querySelector(selector);
  const isUuid = value => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ''));
  const uuid = () => crypto.randomUUID();
  const status = (message, kind = 'neutral') => {
    const node = $('#cloud-status');
    if (node) { node.textContent = message; node.dataset.kind = kind; }
    const dot = $('#cloud-status-dot');
    if (dot) dot.dataset.kind = kind;
  };
  function setAgentBanner(message, kind = 'neutral', retryable = false) {
    const banner = $('#agent-mode-banner');
    if (!banner) return;
    banner.dataset.kind = kind;
    const icon = document.createElement('span');
    icon.textContent = kind === 'success' ? '✓' : kind === 'error' ? '!' : '…';
    const copy = document.createElement('p');
    copy.textContent = message;
    banner.replaceChildren(icon, copy);
    if (retryable) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-btn agent-retry-btn';
      button.textContent = 'تلاش دوباره';
      button.addEventListener('click', async () => {
        button.disabled = true;
        button.textContent = 'در حال تلاش...';
        const ok = await retryConnection();
        if (button.isConnected) {
          button.disabled = false;
          button.textContent = ok ? 'اتصال برقرار شد' : 'تلاش دوباره';
        }
      });
      banner.append(button);
    }
  }

  function connectionErrorMessage(error) {
    if (/anonymous|disabled|not enabled/i.test(error?.message || '')) {
      return 'ورود ناشناس Supabase فعال نیست. در تنظیمات Authentication گزینه Anonymous Sign-ins را فعال کن.';
    }
    return errorText(error);
  }
  const errorText = error => error?.message || 'عملیات انجام نشد؛ دوباره تلاش کن.';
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
  async function refreshMemories() {
    const list = $('#memory-list');
    if (!list || !session?.user) return;
    const { data, error } = await client.from('memories')
      .select('id,memory_type,content,created_at')
      .eq('user_id', session.user.id)
      .or('valid_until.is.null,valid_until.gt.' + new Date().toISOString())
      .order('updated_at', { ascending: false }).limit(30);
    if (error) {
      list.textContent = 'خواندن حافظه ممکن نشد؛ اتصال را دوباره بررسی کن.';
      return;
    }
    const count = $('#memory-count');
    if (count) count.textContent = (data || []).length.toLocaleString('fa-IR') + ' مورد';
    list.replaceChildren();
    if (!data?.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'هنوز خاطره‌ای ثبت نشده. در گفتگو بگو «یادت باشه...» تا موردهای ماندگار ذخیره شوند.';
      list.append(empty);
      return;
    }
    const labels = { preference: 'ترجیح', goal: 'هدف', course_context: 'درس', routine: 'روال', constraint: 'محدودیت', other: 'یادداشت' };
    data.forEach(item => {
      const row = document.createElement('article');
      row.className = 'memory-item';
      const copy = document.createElement('div');
      copy.className = 'memory-copy';
      const tag = document.createElement('small');
      tag.textContent = labels[item.memory_type] || 'یادداشت';
      const content = document.createElement('p');
      content.textContent = item.content;
      copy.append(tag, content);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'memory-delete';
      remove.textContent = 'حذف';
      remove.setAttribute('aria-label', 'حذف این خاطره');
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        const result = await client.from('memories').delete().eq('id', item.id).eq('user_id', session.user.id);
        if (result.error) {
          remove.disabled = false;
          status('حذف خاطره انجام نشد: ' + result.error.message, 'error');
          return;
        }
        await refreshMemories();
        status('این مورد از حافظه حذف شد.', 'success');
      });
      row.append(copy, remove);
      list.append(row);
    });
  }

  async function bootstrapCloud() {
    if (!session?.user) {
      cloudReady = false;
      setAgentBanner('نشست شخصی هنوز برقرار نشده است.', 'error', true);
      return false;
    }
    if (!app()) {
      cloudReady = false;
      setAgentBanner('برنامهٔ هم‌ترم هنوز آماده نشده است؛ صفحه را تازه‌سازی کن.', 'error', true);
      return false;
    }
    if (bootstrapInFlight) return bootstrapInFlight;

    const run = (async () => {
      const userId = session.user.id;
      let stage = 'آماده‌سازی فضای شخصی';
      syncing = true;
      cloudReady = false;
      try {
        setAgentBanner('نشست امن برقرار شد؛ در حال آماده‌سازی اطلاعات ترم...', 'neutral');
        status('در حال آماده‌سازی فضای شخصی...', 'neutral');

        stage = 'خواندن داده‌های ذخیره‌شده در این دستگاه';
        const localRaw = localStorage.getItem(STORAGE_KEY);
        const migrationKey = 'hamterm-migrated-' + userId;
        const migrated = localStorage.getItem(migrationKey) === '1';
        const localState = app().getState();

        if (localRaw && !migrated) {
          stage = 'انتقال داده‌های قبلی به فضای شخصی';
          setAgentBanner('در حال انتقال درس‌ها و کارهای قبلی به فضای شخصی...', 'neutral');
          ensureCloudIds(localState);
          await uploadState(localState);
          if (localState.chat?.length) {
            activeConversationId = uuid();
            localStorage.setItem('hamterm-conversation-' + userId, activeConversationId);
            const messages = localState.chat.slice(-60).map(item => ({
              id: uuid(),
              user_id: userId,
              conversation_id: activeConversationId,
              role: item.role === 'user' ? 'user' : 'assistant',
              content: String(item.text || '').slice(0, 12000),
              created_at: item.at || new Date().toISOString()
            })).filter(item => item.content.trim());
            if (messages.length) {
              const migratedMessages = await client.from('agent_messages').insert(messages);
              if (migratedMessages.error) throw migratedMessages.error;
            }
          }
          localStorage.setItem(migrationKey, '1');
        }

        stage = 'دریافت اطلاعات حساب از Supabase';
        setAgentBanner('اتصال پایدار شد؛ در حال دریافت درس‌ها، وظایف و تاریخچه...', 'neutral');
        await flushPendingDeletes();
        const remoteRows = await pullRows(userId);
        const remoteState = normalizeCloudRows(localState, remoteRows);
        if (migrated && localRaw) {
          remoteState.courses = mergeById(remoteState.courses, localState.courses);
          remoteState.tasks = mergeById(remoteState.tasks, localState.tasks);
          remoteState.instructions = mergeById(remoteState.instructions, localState.instructions);
          remoteState.approvals = mergeById(remoteState.approvals, localState.approvals);
        }

        stage = 'اعمال اطلاعات دریافت‌شده در برنامه';
        app().replaceState(remoteState);

        stage = 'ذخیره‌سازی نهایی اطلاعات ترم';
        setAgentBanner('اطلاعات دریافت شد؛ در حال نهایی‌کردن همگام‌سازی...', 'neutral');
        await uploadState(app().getState());

        cloudReady = true;
        document.dispatchEvent(new CustomEvent('hamterm:cloud-ready', { detail: { userId } }));
        status('حساب متصل است؛ داده‌های ترم همگام شدند و دستیار آمادهٔ ارسال پیام است.', 'success');
        setAgentBanner('اتصال برقرار شد. هم‌ترم آمادهٔ گفت‌وگو با دستیار هوشمند است.', 'success');
        app().renderAll();
        try { await refreshMemories(); }
        catch (memoryError) { console.warn('HamTerm memory refresh failed:', memoryError); }
        return true;
      } catch (error) {
        cloudReady = false;
        bootstrappedUserId = null;
        const detail = connectionErrorMessage(error);
        const message = 'راه‌اندازی دستیار در مرحلهٔ «' + stage + '» ناموفق بود: ' + detail;
        status(message, 'error');
        setAgentBanner(message, 'error', true);
        console.error('HamTerm bootstrap failed at ' + stage + ':', error);
        return false;
      } finally {
        syncing = false;
      }
    })();

    bootstrapInFlight = run;
    try {
      return await run;
    } finally {
      if (bootstrapInFlight === run) bootstrapInFlight = null;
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
  let sendingMessage = false;
  async function send(message, options = {}) {
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage || sendingMessage) return false;
    if (!cloudReady || !session?.user || !client) {
      status('اتصال دستیار هنوز آماده نیست؛ متن پیام پاک نشد. چند لحظه صبر کن و دوباره ارسال کن.', 'warning');
      setOrb('error');
      return false;
    }

    sendingMessage = true;
    const sendButton = $('#chat-form button[type="submit"]');
    if (sendButton) sendButton.disabled = true;
    let userMessageAdded = false;
    let stage = 'آماده‌سازی پیام';
    try {
      const currentApp = app();
      if (!currentApp) throw new Error('بخش گفت‌وگو هنوز بارگذاری نشده است.');
      stage = 'ثبت پیام در صفحه';
      currentApp.addChat('user', cleanMessage);
      userMessageAdded = true;

      stage = 'ساخت شناسه گفت‌وگو';
      const userId = session.user.id;
      activeConversationId = activeConversationId || localStorage.getItem('hamterm-conversation-' + userId);
      if (!activeConversationId) activeConversationId = uuid();
      if (!isUuid(activeConversationId)) activeConversationId = uuid();
      localStorage.setItem('hamterm-conversation-' + userId, activeConversationId);

      setOrb('thinking');
      stage = 'ارتباط با سرور هوش مصنوعی';
      const runId = uuid();
      activeAgentRunId = runId;
      const controller = new AbortController();
      activeAgentController = controller;
      window.dispatchEvent(new CustomEvent('hamterm:agent-run-started', { detail: { runId } }));
      const authResult = await client.auth.getSession();
      const accessToken = authResult?.data?.session?.access_token || session?.access_token;
      if (authResult?.error || !accessToken) throw new Error('نشست امن برای اجرای دستیار در دسترس نیست.');
      if (controller.signal.aborted) {
        const stopped = new Error('درخواست پیش از شروع متوقف شد.');
        stopped.name = 'AbortError';
        throw stopped;
      }
      const response = await fetch(SUPABASE_URL + '/functions/v1/hamterm-agent', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + accessToken,
          apikey: SUPABASE_PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
          'x-client-info': 'hamterm-web/0.6.0'
        },
        body: JSON.stringify({
          message: cleanMessage,
          conversationId: activeConversationId,
          runId,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
          attachment: options?.attachment || null,
          mode: options?.mode === 'multi_agent' ? 'multi_agent' : 'single'
        }),
        signal: controller.signal
      });
      let data = null;
      try { data = await response.json(); } catch { data = null; }
      if (!response.ok) {
        const detail = data?.error || 'درخواست سرور ناموفق بود.';
        const requestError = new Error(detail + ' (HTTP ' + response.status + ')');
        requestError.context = { status: response.status };
        throw requestError;
      }
      if (!data || typeof data.reply !== 'string' || !data.reply.trim()) {
        throw new Error(data?.error || data?.message || 'پاسخ معتبر از سرور دریافت نشد.');
      }

      stage = 'نمایش پاسخ';
      currentApp.addChat('agent', data.reply.trim(), data.tool || null);
      setOrb('success');
      status(data.multiAgent?.agents?.length ? 'پاسخ با همکاری سه همیار تخصصی آماده شد.' : data.tool?.status === 'failed' ? 'پاسخ دریافت شد، اما اجرای عملیات در سامانه ناموفق بود.' : data.tool?.status === 'completed' ? 'پاسخ دریافت شد؛ عملیات مربوط هم با موفقیت اجرا شد.' : data.memorySaved ? 'پاسخ دریافت شد؛ حافظه‌ی جدید هم ذخیره شد.' : 'پاسخ مدل دریافت و در تاریخچه ذخیره شد.', data.tool?.status === 'failed' ? 'warning' : 'success');
      if (data.multiAgent?.agents?.length) document.dispatchEvent(new CustomEvent('hamterm:multi-agent-complete', { detail: { agents: data.multiAgent.agents } }));
      await refreshMemories();
      if (data.tool?.status === 'completed') {
        if (data.tool.name === 'tasks.complete' && data.toolResult?.task?.id && app()) {
          const localState = app().getState();
          const matchingTask = localState.tasks.find(item => item.id === data.toolResult.task.id);
          if (matchingTask) { matchingTask.status = 'done'; app().replaceState(localState); }
        }
        if (['tasks.create','tasks.complete','instructions.create'].includes(data.tool.name)) await refreshCloud();
        document.dispatchEvent(new CustomEvent('hamterm:tool-executed', {
          detail: { name: data.tool.name, status: data.tool.status, result: data.toolResult || null }
        }));
      }
      if (data.taskCreated) status('کار جدید به فهرست تمرین‌ها اضافه شد.', 'success');
      else if (data.instructionSaved) status('دستور دائمی ذخیره شد و فقط با درخواست تو اجرا می‌شود.', 'success');
      return true;
    } catch (error) {
      const stopped = error?.name === 'AbortError' || error?.context?.status === 409;
      const detail = error?.message || String(error || 'خطای نامشخص');
      const message = stopped
        ? 'درخواست توسط تو متوقف شد. هم‌ترم پیش از شروع عملیات نوشتنی، وضعیت لغو را بررسی می‌کند.'
        : error?.context?.status === 503
          ? 'کلید Token Harbor در Secrets پیدا نشد یا هنوز فعال نشده است.'
          : stage + ' ناموفق بود: ' + detail;
      try {
        if (userMessageAdded && app()) {
          app().addChat('agent', message + '\n\nپیام اولیه در تاریخچه باقی مانده است.');
          setOrb(stopped ? 'ready' : 'error');
        }
      } catch (uiError) {
        console.error('HamTerm chat rendering failed:', uiError);
      }
      status(message, stopped ? 'warning' : 'error');
      if (!stopped) console.error('HamTerm send failed at ' + stage + ':', error);
      return false;
    } finally {
      if (sendButton) sendButton.disabled = false;
      if (activeAgentRunId) window.dispatchEvent(new CustomEvent('hamterm:agent-run-finished', { detail: { runId: activeAgentRunId } }));
      activeAgentRunId = null;
      activeAgentController = null;
      sendingMessage = false;
    }
  }
  async function handleSession(nextSession) {
    const nextUserId = nextSession?.user?.id || null;
    session = nextSession;
    if (nextUserId) {
      if (bootstrappedUserId !== nextUserId || !cloudReady) {
        bootstrappedUserId = nextUserId;
        const ready = await bootstrapCloud();
        if (!ready && bootstrappedUserId === nextUserId) bootstrappedUserId = null;
        return ready;
      }
      return true;
    }

    bootstrappedUserId = null;
    cloudReady = false;
    activeConversationId = null;
    status('نشست شخصی فعال نیست؛ برای شروع، اتصال ناشناس Supabase را بررسی کن.', 'warning');
    setAgentBanner('برای فعال‌شدن دستیار، نشست ناشناس Supabase باید برقرار شود.', 'error', true);
    return false;
  }

  async function retryConnection() {
    if (!client) {
      const message = 'کتابخانهٔ اتصال ابری بارگذاری نشده است؛ اتصال اینترنت یا CDN را بررسی کن.';
      status(message, 'error');
      setAgentBanner(message, 'error', true);
      return false;
    }

    setAgentBanner('در حال بررسی دوبارهٔ نشست امن...', 'neutral');
    status('در حال بررسی نشست و اتصال Supabase...', 'neutral');
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      let nextSession = data?.session || null;
      if (!nextSession?.user) {
        const guestResult = await client.auth.signInAnonymously({
          options: { data: { display_name: 'دانشجو' } }
        });
        if (guestResult.error) throw guestResult.error;
        nextSession = guestResult.data?.session || null;
      }
      if (!nextSession?.user) throw new Error('Supabase نشست کاربر را برنگرداند.');
      bootstrappedUserId = null;
      return await handleSession(nextSession);
    } catch (error) {
      cloudReady = false;
      bootstrappedUserId = null;
      const message = 'اتصال دوباره ناموفق بود: ' + connectionErrorMessage(error);
      status(message, 'error');
      setAgentBanner(message, 'error', true);
      console.error('HamTerm retry connection failed:', error);
      return false;
    }
  }

  async function init() {
    if (!client) {
      const message = 'کتابخانهٔ اتصال ابری بارگذاری نشد؛ اتصال اینترنت یا CDN را بررسی کن.';
      status(message, 'error');
      setAgentBanner(message, 'error', true);
      return;
    }

    setAgentBanner('در حال بررسی نشست امن و اتصال Supabase...', 'neutral');
    status('در حال بررسی نشست امن...', 'neutral');
    $('#cloud-sync-now')?.addEventListener('click', retryConnection);
    window.addEventListener('focus', refreshCloud);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        refreshCloud();
        refreshMemories();
      }
    });
    setInterval(refreshCloud, 60000);
    client.auth.onAuthStateChange((_event, nextSession) => {
      if (nextSession?.user?.id !== session?.user?.id) {
        session = nextSession;
        setTimeout(() => handleSession(nextSession), 0);
      }
    });

    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data?.session) {
        await handleSession(data.session);
        return;
      }

      status('در حال ساخت فضای شخصی بدون ثبت‌نام...', 'neutral');
      setAgentBanner('در حال ساخت نشست ناشناس و امن؛ ثبت‌نام لازم نیست...', 'neutral');
      const { data: guestData, error: guestError } = await client.auth.signInAnonymously({
        options: { data: { display_name: 'دانشجو' } }
      });
      if (guestError) throw guestError;
      if (!guestData?.session?.user) throw new Error('نشست ناشناس ساخته شد اما اطلاعات کاربر برنگشت.');
      await handleSession(guestData.session);
    } catch (error) {
      cloudReady = false;
      bootstrappedUserId = null;
      const message = 'شروع اتصال ناموفق بود: ' + connectionErrorMessage(error);
      status(message, 'error');
      setAgentBanner(message, 'error', true);
      console.error('HamTerm initialization failed:', error);
    }
  }
  async function cancelRun(runId = activeAgentRunId) {
    if (!cloudReady || !session?.user || !client || !isUuid(runId)) return false;
    const { data, error } = await client.functions.invoke('hamterm-agent', {
      body: { action: 'cancel', runId }
    });
    if (error) {
      status(error?.context?.status === 409 ? 'عملیات وارد مرحلهٔ ثبت شده یا قبلاً پایان یافته و دیگر قابل توقف نیست.' : 'توقف عملیات ثبت نشد: ' + errorText(error), error?.context?.status === 409 ? 'warning' : 'error');
      return false;
    }
    if (data?.status === 'cancelled') {
      if (activeAgentRunId === runId) activeAgentController?.abort();
      status('درخواست لغو ثبت شد و اتصال جاری برای توقف تولید قطع شد.', 'warning');
      return true;
    }
    return false;
  }
  async function listMemories() {
    if (!session?.user) return [];
    const { data, error } = await client.from('memories')
      .select('id,memory_type,content,source,confidence,valid_from,valid_until,created_at,updated_at')
      .eq('user_id', session.user.id)
      .or('valid_until.is.null,valid_until.gt.' + new Date().toISOString())
      .order('updated_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  }
  async function saveMemory(content, memoryType = 'preference', id = null) {
    if (!session?.user) throw new Error('نشست امن فعال نیست.');
    const clean = String(content || '').trim().slice(0, 1500);
    if (clean.length < 3) throw new Error('متن حافظه خیلی کوتاه است.');
    const allowed = ['preference','goal','course_context','routine','constraint','other'];
    const payload = {
      memory_type: allowed.includes(memoryType) ? memoryType : 'preference',
      content: clean, source: 'explicit_user_request', confidence: 1,
      updated_at: new Date().toISOString()
    };
    let query;
    if (id && isUuid(id)) query = client.from('memories').update(payload).eq('id', id).eq('user_id', session.user.id);
    else query = client.from('memories').insert({ ...payload, user_id: session.user.id });
    const { data, error } = await query.select('id,memory_type,content,updated_at').single();
    if (error) throw error;
    return data;
  }
  async function deleteMemory(id) {
    if (!session?.user || !isUuid(id)) return false;
    const { error } = await client.from('memories').delete().eq('id', id).eq('user_id', session.user.id);
    if (error) throw error;
    return true;
  }
  async function listAgentRuns(limit = 40) {
    if (!session?.user) return [];
    const staleBefore = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const stale = await client.from('agent_runs').update({
      status: 'failed', error: 'stale_run_timeout', finished_at: new Date().toISOString()
    }).eq('user_id', session.user.id).in('status', ['running','executing']).lt('started_at', staleBefore);
    if (stale.error) console.warn('Stale Agent run reconciliation failed:', stale.error.message);
    const { data, error } = await client.from('agent_runs')
      .select('id,status,input,plan,result,error,started_at,finished_at')
      .eq('user_id', session.user.id)
      .order('started_at', { ascending: false }).limit(Math.min(100, Math.max(1, limit)));
    if (error) throw error;
    return data || [];
  }
  async function listApprovals() {
    if (!session?.user) return [];
    const { data, error } = await client.from('approvals')
      .select('id,run_id,title,detail,status,created_at,decided_at')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  }
  async function decideApproval(id, approved) {
    if (!session?.user || !isUuid(id)) throw new Error('درخواست تأیید معتبر نیست.');
    const statusValue = approved ? 'approved' : 'rejected';
    const { data, error } = await client.from('approvals')
      .update({ status: statusValue, decided_at: new Date().toISOString() })
      .eq('id', id).eq('user_id', session.user.id).eq('status', 'pending')
      .select('id,status,title').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('این درخواست دیگر در انتظار تصمیم نیست.');
    await client.from('audit_events').insert({
      user_id: session.user.id, actor: 'user', action: approved ? 'approval.approved' : 'approval.rejected',
      resource_type: 'approval', resource_id: id, outcome: 'success',
      metadata: { note: 'تصمیم کاربر ثبت شد؛ این عمل به‌خودی‌خود اقدام بیرونی را اجرا نمی‌کند.' }
    });
    return data;
  }
  async function listCalendarEvents(fromDate, toDate) {
    if (!session?.user) return [];
    let query = client.from('calendar_events')
      .select('id,course_id,task_id,title,description,event_type,start_at,end_at,reminder_at,status,source,created_at')
      .eq('user_id', session.user.id).order('start_at', { ascending: true }).limit(300);
    if (fromDate) query = query.gte('start_at', fromDate);
    if (toDate) query = query.lt('start_at', toDate);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }
  async function saveCalendarEvent(event) {
    if (!session?.user) throw new Error('نشست امن فعال نیست.');
    const payload = {
      user_id: session.user.id,
      title: String(event.title || '').trim().slice(0, 160),
      description: String(event.description || '').slice(0, 2000),
      event_type: ['class','exam','deadline','study','reminder','personal'].includes(event.event_type) ? event.event_type : 'study',
      start_at: event.start_at,
      end_at: event.end_at || null,
      reminder_at: event.reminder_at || null,
      course_id: isUuid(event.course_id) ? event.course_id : null,
      task_id: isUuid(event.task_id) ? event.task_id : null,
      source: ['manual','agent','study_planner','university'].includes(event.source) ? event.source : 'manual',
      status: 'scheduled',
      updated_at: new Date().toISOString()
    };
    if (!payload.title || !payload.start_at || Number.isNaN(Date.parse(payload.start_at))) throw new Error('عنوان و زمان شروع معتبر لازم است.');
    if (payload.end_at && Date.parse(payload.end_at) < Date.parse(payload.start_at)) throw new Error('زمان پایان نمی‌تواند قبل از شروع باشد.');
    const { data, error } = await client.from('calendar_events').insert(payload)
      .select('id,title,description,event_type,start_at,end_at,reminder_at,status,source,course_id,task_id').single();
    if (error) throw error;
    return data;
  }
  async function deleteCalendarEvent(id) {
    if (!session?.user || !isUuid(id)) return false;
    const { error } = await client.from('calendar_events').delete().eq('id', id).eq('user_id', session.user.id);
    if (error) throw error;
    return true;
  }
  async function listDocuments() {
    if (!session?.user) return [];
    const { data, error } = await client.from('documents')
      .select('id,file_name,mime_type,file_size,summary,status,created_at')
      .eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    return data || [];
  }
  async function saveDocument(fileName, mimeType, fileSize, extractedText, summary = '') {
    if (!session?.user) throw new Error('نشست امن فعال نیست.');
    const text = String(extractedText || '').slice(0, 40000);
    if (!text.trim()) throw new Error('متن قابل استخراجی از فایل پیدا نشد.');
    const { data, error } = await client.from('documents').insert({
      user_id: session.user.id, file_name: String(fileName || 'document.pdf').slice(0,240),
      mime_type: String(mimeType || 'application/pdf').slice(0,120),
      file_size: Math.max(0, Math.min(10485760, Number(fileSize) || 0)),
      extracted_text: text, summary: String(summary || '').slice(0,12000), status: 'processing'
    }).select('id,file_name,mime_type,file_size,status,created_at').single();
    if (error) throw error;
    return data;
  }
  async function updateDocumentSummary(id, summary, statusValue = 'ready') {
    if (!session?.user || !isUuid(id)) throw new Error('شناسهٔ سند معتبر نیست.');
    const { error } = await client.from('documents').update({
      summary: String(summary || '').slice(0,12000), status: statusValue, updated_at: new Date().toISOString()
    }).eq('id', id).eq('user_id', session.user.id);
    if (error) throw error;
    return true;
  }
  async function deleteDocument(id) {
    if (!session?.user || !isUuid(id)) return false;
    const { error } = await client.from('documents').delete().eq('id', id).eq('user_id', session.user.id);
    if (error) throw error;
    return true;
  }
  async function listConversations() {
    if (!session?.user) return [];
    const { data, error } = await client.from('agent_messages')
      .select('conversation_id,role,content,created_at')
      .eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(1200);
    if (error) throw error;
    const conversations = new Map();
    for (const message of data || []) {
      if (!conversations.has(message.conversation_id)) conversations.set(message.conversation_id, {
        id: message.conversation_id, title: '', preview: message.content || '',
        searchText: '', updatedAt: message.created_at, count: 0
      });
      const item = conversations.get(message.conversation_id);
      item.count += 1;
      if (!item.title && message.role === 'user') item.title = String(message.content || '').slice(0, 72);
      item.searchText = (item.searchText + ' ' + String(message.content || '')).slice(0, 10000);
    }
    return [...conversations.values()];
  }
  async function switchConversation(conversationId) {
    if (!session?.user || !isUuid(conversationId)) throw new Error('شناسهٔ مکالمه معتبر نیست.');
    const { data, error } = await client.from('agent_messages')
      .select('id,role,content,created_at')
      .eq('user_id', session.user.id).eq('conversation_id', conversationId)
      .order('created_at', { ascending: true }).limit(60);
    if (error) throw error;
    activeConversationId = conversationId;
    localStorage.setItem('hamterm-conversation-' + session.user.id, conversationId);
    const localState = app()?.getState();
    if (localState) {
      localState.chat = (data || []).map(m => ({
        id: m.id, role: m.role === 'user' ? 'user' : 'agent', text: m.content, at: m.created_at
      }));
      app().replaceState(localState);
    }
    return true;
  }
  function createConversation() {
    if (!session?.user) throw new Error('نشست امن فعال نیست.');
    activeConversationId = uuid();
    localStorage.setItem('hamterm-conversation-' + session.user.id, activeConversationId);
    const localState = app()?.getState();
    if (localState) { localState.chat = []; app().replaceState(localState); }
    return activeConversationId;
  }

  const socialUserId = () => session?.user?.id || null;
  const requireSocialUser = () => {
    if (!cloudReady || !session?.user || !client) throw new Error('نشست امن هم‌ترم هنوز آماده نیست.');
    return session.user.id;
  };
  async function getMySocialProfile() {
    const uid = requireSocialUser();
    const { data, error } = await client.from('profiles')
      .select('id,display_name,university,handle,major,study_level,bio,vibe,interests,discoverable')
      .eq('id', uid).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function saveMySocialProfile(input = {}) {
    const uid = requireSocialUser();
    const cleanHandle = String(input.handle || '').trim().replace(/^@/, '');
    if (cleanHandle && !/^[a-zA-Z0-9_]{3,24}$/.test(cleanHandle)) throw new Error('شناسه باید ۳ تا ۲۴ حرف انگلیسی، عدد یا زیرخط باشد.');
    const allowedVibes = ['آرام','متعادل','رقابتی','گروهی','سحرخیز','شب‌زنده‌دار'];
    const interests = [...new Set((Array.isArray(input.interests) ? input.interests : String(input.interests || '').split(/[،,]/))
      .map(x => String(x).trim().slice(0,40)).filter(Boolean))].slice(0,12);
    const payload = {
      id: uid,
      display_name: String(input.display_name || 'دانشجو').trim().slice(0,40) || 'دانشجو',
      university: String(input.university || 'دانشگاه تهران').trim().slice(0,100),
      handle: cleanHandle || null,
      major: String(input.major || '').trim().slice(0,100),
      study_level: String(input.study_level || '').trim().slice(0,60),
      bio: String(input.bio || '').trim().slice(0,240),
      vibe: allowedVibes.includes(input.vibe) ? input.vibe : 'متعادل',
      interests,
      discoverable: input.discoverable === true,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await client.from('profiles').upsert(payload, { onConflict:'id' })
      .select('id,display_name,university,handle,major,study_level,bio,vibe,interests,discoverable').single();
    if (error) throw error;
    return data;
  }
  async function getSocialPreferences() {
    const uid = requireSocialUser();
    const [prefs, availability] = await Promise.all([
      client.from('student_preferences').select('share_presence,speech_enabled,agent_name,agent_tone').eq('user_id',uid).maybeSingle(),
      client.from('student_availability').select('share_enabled,weekly_windows').eq('user_id',uid).maybeSingle()
    ]);
    if (prefs.error) throw prefs.error;
    if (availability.error) throw availability.error;
    return {
      share_presence: prefs.data?.share_presence === true,
      speech_enabled: prefs.data?.speech_enabled === true,
      agent_name: prefs.data?.agent_name || 'هم‌ترم',
      agent_tone: prefs.data?.agent_tone || 'دوستانه',
      share_busy_hours: availability.data?.share_enabled === true,
      weekly_windows: availability.data?.weekly_windows || []
    };
  }
  async function saveSocialPreferences(input = {}) {
    const uid = requireSocialUser();
    const allowedTones = ['دوستانه','رسمی','مستقیم','آرام'];
    const prefsPayload = {
      user_id: uid,
      share_presence: input.share_presence === true,
      speech_enabled: input.speech_enabled === true,
      agent_name: String(input.agent_name || 'هم‌ترم').trim().slice(0,40) || 'هم‌ترم',
      agent_tone: allowedTones.includes(input.agent_tone) ? input.agent_tone : 'دوستانه',
      updated_at: new Date().toISOString()
    };
    const windows = Array.isArray(input.weekly_windows) ? input.weekly_windows.slice(0,28) : [];
    const availabilityPayload = {
      user_id: uid,
      share_enabled: input.share_busy_hours === true,
      weekly_windows: windows,
      updated_at: new Date().toISOString()
    };
    const [p,a] = await Promise.all([
      client.from('student_preferences').upsert(prefsPayload,{onConflict:'user_id'}),
      client.from('student_availability').upsert(availabilityPayload,{onConflict:'user_id'})
    ]);
    if (p.error) throw p.error;
    if (a.error) throw a.error;
    return { ...prefsPayload, share_busy_hours: availabilityPayload.share_enabled, weekly_windows: windows };
  }
  async function listStudentDirectory(filters = {}) {
    const uid = requireSocialUser();
    let q = client.from('profiles')
      .select('id,display_name,university,handle,major,study_level,bio,vibe,interests,discoverable')
      .eq('discoverable',true).neq('id',uid).order('updated_at',{ascending:false}).limit(80);
    if (filters.query) {
      const term = String(filters.query).trim().replace(/[,%()]/g,' ').slice(0,60);
      if (term) q = q.or('display_name.ilike.%'+term+'%,major.ilike.%'+term+'%,handle.ilike.%'+term+'%');
    }
    if (filters.vibe && ['آرام','متعادل','رقابتی','گروهی','سحرخیز','شب‌زنده‌دار'].includes(filters.vibe)) q=q.eq('vibe',filters.vibe);
    const {data,error}=await q;
    if(error)throw error;
    return data||[];
  }
  async function fetchProfiles(ids) {
    const unique=[...new Set((ids||[]).filter(Boolean))];
    if(!unique.length)return {};
    const {data,error}=await client.from('profiles').select('id,display_name,university,handle,major,study_level,bio,vibe,interests,discoverable').in('id',unique);
    if(error)throw error;
    return Object.fromEntries((data||[]).map(x=>[x.id,x]));
  }
  async function sendFriendRequest(receiverId,note='') {
    const uid=requireSocialUser();
    const {data,error}=await client.from('friend_requests').insert({sender_id:uid,receiver_id:receiverId,note:String(note||'').slice(0,240)})
      .select('id,sender_id,receiver_id,status,note,created_at').single();
    if(error)throw error;
    return data;
  }
  async function listFriendRequests() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('friend_requests').select('id,sender_id,receiver_id,status,note,created_at')
      .or('sender_id.eq.'+uid+',receiver_id.eq.'+uid).order('created_at',{ascending:false}).limit(80);
    if(error)throw error;
    const profiles=await fetchProfiles((data||[]).flatMap(x=>[x.sender_id,x.receiver_id]));
    return (data||[]).map(x=>({...x,sender:profiles[x.sender_id]||null,receiver:profiles[x.receiver_id]||null,incoming:x.receiver_id===uid}));
  }
  async function respondFriendRequest(id,status) {
    const uid=requireSocialUser();
    if(!['accepted','declined','cancelled'].includes(status))throw new Error('وضعیت درخواست معتبر نیست.');
    const {data,error}=await client.from('friend_requests').update({status,updated_at:new Date().toISOString()})
      .eq('id',id).eq('status','pending').select('id,status').maybeSingle();
    if(error)throw error;
    if(!data)throw new Error('درخواست دیگر در انتظار تصمیم نیست.');
    return data;
  }
  async function listFriends() {
    const uid=requireSocialUser();
    const [low,high]=await Promise.all([
      client.from('friendships').select('user_low,user_high,created_at').eq('user_low',uid),
      client.from('friendships').select('user_low,user_high,created_at').eq('user_high',uid)
    ]);
    if(low.error)throw low.error;if(high.error)throw high.error;
    const rows=[...(low.data||[]),...(high.data||[])];
    const profiles=await fetchProfiles(rows.map(x=>x.user_low===uid?x.user_high:x.user_low));
    return rows.map(x=>({ ...x, profile:profiles[x.user_low===uid?x.user_high:x.user_low]||null }));
  }
  async function removeFriend(otherId) {
    const uid=requireSocialUser();
    const {error}=await client.from('friendships').delete().or('and(user_low.eq.'+uid+',user_high.eq.'+otherId+'),and(user_low.eq.'+otherId+',user_high.eq.'+uid+')');
    if(error)throw error;return true;
  }
  async function blockStudent(otherId) {
    const uid=requireSocialUser();
    const {error}=await client.from('user_blocks').insert({blocker_id:uid,blocked_id:otherId});
    if(error && error.code!=='23505')throw error;
    await removeFriend(otherId).catch(()=>{});
    return true;
  }
  async function reportStudent(otherId,reason,details='') {
    const uid=requireSocialUser();
    const {data,error}=await client.from('user_reports').insert({reporter_id:uid,target_user_id:otherId,reason,details:String(details||'').slice(0,1000)})
      .select('id,status,created_at').single();
    if(error)throw error;return data;
  }
  async function listStudyRooms() {
    requireSocialUser();
    const {data,error}=await client.from('study_rooms').select('id,owner_id,title,description,subject,vibe,visibility,max_members,status,created_at')
      .order('created_at',{ascending:false}).limit(100);
    if(error)throw error;
    return data||[];
  }
  async function listMyStudyRoomIds() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('room_members').select('room_id').eq('user_id',uid).limit(100);
    if(error)throw error;return (data||[]).map(x=>x.room_id);
  }
  async function createStudyRoom(input={}) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('study_rooms').insert({
      owner_id:uid,title:String(input.title||'').trim().slice(0,80),description:String(input.description||'').slice(0,400),
      subject:String(input.subject||'').slice(0,80),vibe:String(input.vibe||'متعادل'),
      visibility:input.visibility==='private'?'private':'public',
      max_members:Math.max(2,Math.min(12,Number(input.max_members)||6))
    }).select('id,owner_id,title,description,subject,vibe,visibility,max_members,status,created_at').single();
    if(error)throw error;return data;
  }
  async function joinStudyRoom(roomId) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('room_members').insert({room_id:roomId,user_id:uid}).select('room_id,user_id,role').single();
    if(error)throw error;return data;
  }
  async function leaveStudyRoom(roomId) {
    const uid=requireSocialUser();
    const {data:room,error:roomError}=await client.from('study_rooms').select('owner_id').eq('id',roomId).maybeSingle();
    if(roomError)throw roomError;
    if(room?.owner_id===uid){
      const closed=await client.from('study_rooms').update({status:'closed',updated_at:new Date().toISOString()}).eq('id',roomId).eq('owner_id',uid);
      if(closed.error)throw closed.error;
    }
    const {error}=await client.from('room_members').delete().eq('room_id',roomId).eq('user_id',uid);
    if(error)throw error;return true;
  }
  async function listRoomMembers(roomId) {
    requireSocialUser();
    const {data,error}=await client.from('room_members').select('room_id,user_id,role,presence_state,joined_at,last_seen_at')
      .eq('room_id',roomId).order('joined_at',{ascending:true});
    if(error)throw error;
    const profiles=await fetchProfiles((data||[]).map(x=>x.user_id));
    return (data||[]).map(x=>({...x,profile:profiles[x.user_id]||null}));
  }
  async function listRoomMessages(roomId) {
    requireSocialUser();
    const {data,error}=await client.from('room_messages').select('id,room_id,user_id,content,created_at')
      .eq('room_id',roomId).order('created_at',{ascending:false}).limit(80);
    if(error)throw error;
    const profiles=await fetchProfiles((data||[]).map(x=>x.user_id));
    return (data||[]).reverse().map(x=>({...x,profile:profiles[x.user_id]||null}));
  }
  async function sendRoomMessage(roomId,content) {
    const uid=requireSocialUser();
    const text=String(content||'').trim();
    if(!text||text.length>1000)throw new Error('پیام اتاق باید بین ۱ تا ۱۰۰۰ نویسه باشد.');
    const {data,error}=await client.from('room_messages').insert({room_id:roomId,user_id:uid,content:text})
      .select('id,room_id,user_id,content,created_at').single();
    if(error)throw error;return data;
  }
  async function inviteStudentToRoom(roomId,inviteeId) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('room_invites').insert({room_id:roomId,inviter_id:uid,invitee_id:inviteeId})
      .select('id,room_id,inviter_id,invitee_id,status,created_at').single();
    if(error)throw error;return data;
  }
  async function listRoomInvites() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('room_invites').select('id,room_id,inviter_id,invitee_id,status,created_at')
      .or('inviter_id.eq.'+uid+',invitee_id.eq.'+uid).eq('status','pending').order('created_at',{ascending:false}).limit(60);
    if(error)throw error;return data||[];
  }
  async function respondRoomInvite(id,status) {
    requireSocialUser();
    if(!['accepted','declined','cancelled'].includes(status))throw new Error('وضعیت دعوت معتبر نیست.');
    const {data,error}=await client.from('room_invites').update({status,updated_at:new Date().toISOString()})
      .eq('id',id).eq('status','pending').select('id,room_id,status').maybeSingle();
    if(error)throw error;if(!data)throw new Error('دعوت دیگر در انتظار تصمیم نیست.');return data;
  }
  async function listStudyFeed() {
    requireSocialUser();
    const {data,error}=await client.from('study_posts').select('id,user_id,content,visibility,created_at')
      .order('created_at',{ascending:false}).limit(60);
    if(error)throw error;
    const rows=data||[], profiles=await fetchProfiles(rows.map(x=>x.user_id));
    let reactions=[];
    if(rows.length){
      const res=await client.from('post_reactions').select('post_id,user_id,reaction').in('post_id',rows.map(x=>x.id));
      if(res.error)throw res.error;reactions=res.data||[];
    }
    return rows.map(x=>({...x,profile:profiles[x.user_id]||null,reactions:reactions.filter(r=>r.post_id===x.id)}));
  }
  async function createStudyPost(content,visibility='public') {
    const uid=requireSocialUser(),text=String(content||'').trim();
    if(!text||text.length>1200)throw new Error('متن پست باید بین ۱ تا ۱۲۰۰ نویسه باشد.');
    const {data,error}=await client.from('study_posts').insert({user_id:uid,content:text,visibility:['public','friends','private'].includes(visibility)?visibility:'public'})
      .select('id,user_id,content,visibility,created_at').single();
    if(error)throw error;return data;
  }
  async function togglePostReaction(postId,reaction) {
    const uid=requireSocialUser(),allowed=['❤️','👏','🔥','💡','🤝','😂'];
    if(!allowed.includes(reaction))throw new Error('واکنش معتبر نیست.');
    const existing=await client.from('post_reactions').select('post_id').eq('post_id',postId).eq('user_id',uid).eq('reaction',reaction).maybeSingle();
    if(existing.error)throw existing.error;
    if(existing.data){
      const removed=await client.from('post_reactions').delete().eq('post_id',postId).eq('user_id',uid).eq('reaction',reaction);
      if(removed.error)throw removed.error;return false;
    }
    const added=await client.from('post_reactions').insert({post_id:postId,user_id:uid,reaction});
    if(added.error)throw added.error;return true;
  }
  async function listStudyGoals() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('study_goals').select('id,title,target_count,progress_count,term_label,created_at,updated_at')
      .eq('user_id',uid).order('created_at',{ascending:true}).limit(100);
    if(error)throw error;return data||[];
  }
  async function saveStudyGoal(goal) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('study_goals').upsert({
      id:isUuid(goal.id)?goal.id:uuid(),user_id:uid,title:String(goal.title||'').trim().slice(0,100),
      target_count:Math.max(1,Math.min(500,Number(goal.target_count??goal.target)||1)),
      progress_count:Math.max(0,Math.min(Number(goal.target_count??goal.target)||1,Number(goal.progress_count??goal.progress)||0)),
      term_label:String(goal.term_label||'').slice(0,40),updated_at:new Date().toISOString()
    },{onConflict:'id'}).select('id,title,target_count,progress_count,term_label,created_at,updated_at').single();
    if(error)throw error;return data;
  }
  async function deleteStudyGoal(id) {
    const uid=requireSocialUser();const {error}=await client.from('study_goals').delete().eq('id',id).eq('user_id',uid);
    if(error)throw error;return true;
  }
  async function listStudySessions(fromDate=null) {
    const uid=requireSocialUser();let q=client.from('study_sessions').select('id,subject,started_at,ended_at,duration_seconds,source,created_at')
      .eq('user_id',uid).order('started_at',{ascending:false}).limit(500);
    if(fromDate)q=q.gte('started_at',fromDate);
    const {data,error}=await q;if(error)throw error;return data||[];
  }
  async function saveStudySession(item) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('study_sessions').upsert({
      id:isUuid(item.id)?item.id:uuid(),user_id:uid,subject:String(item.subject||'مطالعهٔ آزاد').slice(0,100),
      started_at:item.started_at||item.startedAt,ended_at:item.ended_at||item.finishedAt,
      duration_seconds:Math.max(60,Math.min(14400,Number(item.duration_seconds??item.seconds)||60)),source:'focus_timer'
    },{onConflict:'id'}).select('id,subject,started_at,ended_at,duration_seconds,source').single();
    if(error)throw error;return data;
  }
  async function updateRoomPresence(roomId,presenceState='idle') {
    const uid=requireSocialUser();
    if(!['idle','studying','break'].includes(presenceState))throw new Error('وضعیت حضور معتبر نیست.');
    const {error}=await client.from('room_members').update({presence_state:presenceState,last_seen_at:new Date().toISOString()}).eq('room_id',roomId).eq('user_id',uid);
    if(error)throw error;return true;
  }
  async function subscribeRoomPresence(roomId,onChange,onMessage) {
    const uid=requireSocialUser();
    const profile=await getMySocialProfile();
    const prefs=await getSocialPreferences();
    const channel=client.channel('room:'+roomId+':presence',{
      config:{private:true,presence:{key:uid}}
    });
    channel.on('presence',{event:'sync'},()=>onChange?.(channel.presenceState()));
    channel.on('presence',{event:'join'},()=>onChange?.(channel.presenceState()));
    channel.on('presence',{event:'leave'},()=>onChange?.(channel.presenceState()));
    channel.on('postgres_changes',{event:'INSERT',schema:'public',table:'room_messages',filter:'room_id=eq.'+roomId},payload=>onMessage?.(payload.new));
    await new Promise((resolve,reject)=>{
      channel.subscribe(async status=>{
        if(status==='SUBSCRIBED'){
          if(prefs.share_presence){
            const tracked=await channel.track({
              user_id:uid,display_name:profile?.display_name||'دانشجو',
              presence_state:'studying',joined_at:new Date().toISOString()
            });
            if(tracked?.error)console.warn('Presence track rejected:',tracked.error);
          }
          resolve(true);
        } else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED') reject(new Error('اتصال زندهٔ اتاق برقرار نشد.'));
      });
    });
    return {channel,unsubscribe:()=>client.removeChannel(channel)};
  }

  async function scheduleAgentJob(input={}) {
    const uid=requireSocialUser();
    const scheduled=new Date(input.scheduled_for||input.scheduledFor||'');
    if(Number.isNaN(scheduled.getTime()))throw new Error('زمان یادآوری معتبر نیست.');
    if(scheduled.getTime()<Date.now()-60000)throw new Error('زمان یادآوری باید در آینده باشد.');
    if(scheduled.getTime()>Date.now()+365*86400000)throw new Error('یادآوری را حداکثر تا یک سال آینده تنظیم کن.');
    const title=String(input.title||'یادآوری هم‌ترم').trim().slice(0,120);
    const body=String(input.body||'').trim().slice(0,500);
    if(!title)throw new Error('عنوان یادآوری را وارد کن.');
    const {data,error}=await client.from('agent_jobs').insert({
      user_id:uid,job_type:'reminder',payload:{title,body},scheduled_for:scheduled.toISOString()
    }).select('id,job_type,payload,scheduled_for,status,created_at').single();
    if(error)throw error;return data;
  }
  async function listNotifications() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('notifications').select('id,kind,title,body,data,source_job_id,read_at,created_at')
      .eq('user_id',uid).order('created_at',{ascending:false}).limit(100);
    if(error)throw error;return data||[];
  }
  async function markNotificationRead(id) {
    const uid=requireSocialUser();
    const {data,error}=await client.from('notifications').update({read_at:new Date().toISOString()})
      .eq('id',id).eq('user_id',uid).is('read_at',null).select('id,read_at').maybeSingle();
    if(error)throw error;return data;
  }
  async function deleteNotification(id) {
    const uid=requireSocialUser();const {error}=await client.from('notifications').delete().eq('id',id).eq('user_id',uid);
    if(error)throw error;return true;
  }
  async function listAgentJobs() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('agent_jobs').select('id,job_type,payload,scheduled_for,status,created_at')
      .eq('user_id',uid).in('status',['queued','running']).order('scheduled_for',{ascending:true}).limit(100);
    if(error)throw error;return data||[];
  }
  async function cancelAgentJob(id) {
    requireSocialUser();
    const {data,error}=await client.rpc('cancel_agent_job',{p_job_id:id});
    if(error)throw error;return data===true;
  }


  async function connectUniversity(token) {
    requireSocialUser();
    const clean=String(token||'').trim();
    if(clean.length<20||clean.length>512)throw new Error('توکن وب‌سرویس معتبر نیست.');
    const {data,error}=await client.functions.invoke('hamterm-university',{body:{action:'connect',token:clean}});
    if(error)throw new Error(data?.detail||error.message||'اتصال به ایلرن ناموفق بود.');
    return data;
  }
  async function syncUniversity() {
    requireSocialUser();
    const {data,error}=await client.functions.invoke('hamterm-university',{body:{action:'sync'}});
    if(error)throw new Error(data?.detail||error.message||'همگام‌سازی ایلرن ناموفق بود.');
    return data;
  }
  async function disconnectUniversity() {
    requireSocialUser();
    const {data,error}=await client.functions.invoke('hamterm-university',{body:{action:'disconnect'}});
    if(error)throw new Error(error.message||'قطع اتصال ناموفق بود.');
    return data;
  }
  async function getUniversityStatus() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('university_connections')
      .select('provider,base_url,status,site_name,moodle_user_id,last_checked_at,last_synced_at,last_error')
      .eq('user_id',uid).maybeSingle();
    if(error)throw error;return data;
  }
  async function listMoodleCourses() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('courses').select('id,name,code,note,updated_at')
      .eq('user_id',uid).eq('external_provider','moodle').order('name',{ascending:true}).limit(150);
    if(error)throw error;return data||[];
  }
  async function listMoodleTasks() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('tasks').select('id,title,note,due_date,status,course_id,updated_at')
      .eq('user_id',uid).eq('external_provider','moodle').order('due_date',{ascending:true,nullsFirst:false}).limit(250);
    if(error)throw error;return data||[];
  }
  async function listMoodleEvents() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('calendar_events').select('id,title,description,event_type,start_at,end_at,status,updated_at')
      .eq('user_id',uid).eq('external_provider','moodle').order('start_at',{ascending:true}).limit(250);
    if(error)throw error;return data||[];
  }


  async function listStudentIdeas() {
    const uid=requireSocialUser();
    const {data,error}=await client.from('student_ideas').select('id,title,content,status,created_at,updated_at')
      .eq('user_id',uid).order('updated_at',{ascending:false}).limit(100);
    if(error)throw error;return data||[];
  }
  async function createStudentIdea(input={}) {
    const uid=requireSocialUser();
    const title=String(input.title||'').trim().slice(0,120),content=String(input.content||'').trim().slice(0,3000);
    if(!title)throw new Error('عنوان ایده را وارد کن.');
    const {data,error}=await client.from('student_ideas').insert({user_id:uid,title,content,status:'saved'})
      .select('id,title,content,status,created_at,updated_at').single();
    if(error)throw error;return data;
  }
  async function updateStudentIdea(id,input={}) {
    const uid=requireSocialUser(),payload={updated_at:new Date().toISOString()};
    if(input.title!==undefined)payload.title=String(input.title||'').trim().slice(0,120);
    if(input.content!==undefined)payload.content=String(input.content||'').trim().slice(0,3000);
    if(input.status!==undefined&&['saved','working','done'].includes(input.status))payload.status=input.status;
    const {data,error}=await client.from('student_ideas').update(payload).eq('id',id).eq('user_id',uid)
      .select('id,title,content,status,created_at,updated_at').maybeSingle();
    if(error)throw error;return data;
  }
  async function deleteStudentIdea(id) {
    const uid=requireSocialUser();const {error}=await client.from('student_ideas').delete().eq('id',id).eq('user_id',uid);
    if(error)throw error;return true;
  }

  window.HamTermCloud = {
    isAuthenticated: () => Boolean(session?.user),
    listStudentIdeas,
    createStudentIdea,
    updateStudentIdea,
    deleteStudentIdea,
    connectUniversity,
    syncUniversity,
    disconnectUniversity,
    getUniversityStatus,
    listMoodleCourses,
    listMoodleTasks,
    listMoodleEvents,

    getUserId: socialUserId,
    scheduleAgentJob,
    listNotifications,
    markNotificationRead,
    deleteNotification,
    listAgentJobs,
    cancelAgentJob,
    getMySocialProfile,
    saveMySocialProfile,
    getSocialPreferences,
    saveSocialPreferences,
    listStudentDirectory,
    sendFriendRequest,
    listFriendRequests,
    respondFriendRequest,
    listFriends,
    removeFriend,
    blockStudent,
    reportStudent,
    listStudyRooms,
    listMyStudyRoomIds,
    createStudyRoom,
    joinStudyRoom,
    leaveStudyRoom,
    listRoomMembers,
    listRoomMessages,
    sendRoomMessage,
    inviteStudentToRoom,
    listRoomInvites,
    respondRoomInvite,
    listStudyFeed,
    createStudyPost,
    togglePostReaction,
    listStudyGoals,
    saveStudyGoal,
    deleteStudyGoal,
    listStudySessions,
    saveStudySession,
    subscribeRoomPresence,
    updateRoomPresence,
    refreshMemories,
    listMemories,
    saveMemory,
    deleteMemory,
    queueSync,
    send,
    cancelRun,
    listAgentRuns,
    listApprovals,
    decideApproval,
    listCalendarEvents,
    saveCalendarEvent,
    deleteCalendarEvent,
    listDocuments,
    saveDocument,
    updateDocumentSummary,
    deleteDocument,
    listConversations,
    switchConversation,
    createConversation,
    deleteRemote,
    refreshCloud,
    init
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();