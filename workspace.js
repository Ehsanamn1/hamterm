(() => {
  'use strict';
  const Cloud = () => window.HamTermCloud;
  const App = () => window.HamTermApp;
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => [...root.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fa = value => Number(value || 0).toLocaleString('fa-IR');
  const dateOnly = (d=new Date()) => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const dt = value => value ? new Intl.DateTimeFormat('fa-IR',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(new Date(value)) : 'بدون زمان';
  const toast = (message,type='success') => App()?.toast?.(message,type);
  const labels = {running:'در حال اجرا',executing:'در حال ثبت عملیات',queued:'در صف',completed:'تکمیل‌شده',failed:'ناموفق',cancelled:'متوقف‌شده',pending:'در انتظار'};
  const glyph = path => '<svg viewBox="0 0 24 24" aria-hidden="true">'+path+'</svg>';
  const navViews = [
    ['calendar','تقویم','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4m8-4v4M3 10h18"/>'],
    ['agent-tasks','عملیات ایجنت','<path d="M12 3 14 9l6 3-6 3-2 6-2-6-6-3 6-3 2-6Z"/>'],
    ['memory','حافظه','<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>'],
    ['documents','اسناد','<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>'],
    ['university','اتصال دانشگاه','<path d="m3 9 9-6 9 6M5 10v9m4-9v9m6-9v9m4-9v9M3 21h18"/>']
  ];
  let ready = false;
  let activeRunId = null;
  let conversationItems = [];

  function addNavigation() {
    const nav = $('.main-nav');
    if (!nav) return;
    if (!$('.nav-section-caption',nav)) {
      const caption = document.createElement('div');
      caption.className = 'nav-section-caption';
      caption.textContent = 'ابزارهای دانشجویی';
      nav.append(caption);
    }
    navViews.forEach(([id,label,path]) => {
      if ($('[data-view="'+id+'"]',nav)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'nav-item';
      button.dataset.view = id;
      button.innerHTML = '<span class="nav-icon">'+glyph(path)+'</span><span>'+label+'</span>';
      nav.append(button);
    });
  }

  function addWorkspaceViews() {
    const footer = $('.app-footer');
    if (!footer) return;
    const markup = [
      '<section class="view workspace-view" id="view-calendar">',
      '<div class="page-heading"><div><div class="eyebrow">برنامه‌ریزی ترم</div><h1 tabindex="-1">تقویم و یادآورها</h1><p>رویدادها، کلاس‌ها و زمان‌های مطالعه در یک نمای واحد.</p></div><div class="page-heading-actions"><button class="subtle-btn" id="ws-enable-notifications">فعال‌سازی اعلان‌ها</button><button class="primary-btn" id="ws-add-event">＋ رویداد جدید</button></div></div><p class="form-hint">یادآورها در این نسخه فقط هنگام باز بودن هم‌ترم و صفحهٔ تقویم بررسی می‌شوند؛ اعلان پس‌زمینه یا Push هنوز فعال نیست.</p>',
      '<div class="workspace-grid">',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>افزودن رویداد</h3><p>زمان و نوع رویداد را مشخص کن.</p></div></div>',
      '<form id="ws-event-form" class="workspace-form">',
      '<label>عنوان رویداد<input name="title" required maxlength="160" placeholder="مثلاً کلاس حسابداری یا مطالعه فصل دوم"/></label>',
      '<div class="form-row"><label>نوع رویداد<select name="event_type"><option value="study">مطالعه</option><option value="class">کلاس</option><option value="exam">امتحان</option><option value="deadline">موعد تحویل</option><option value="reminder">یادآور</option><option value="personal">شخصی</option></select></label><label>درس مرتبط<select name="course_id"><option value="">بدون درس</option></select></label></div>',
      '<div class="form-row"><label>تاریخ<input name="date" type="date" required/></label><label>شروع<input name="time" type="time" required value="18:00"/></label></div>',
      '<div class="form-row"><label>مدت<select name="duration"><option value="30">۳۰ دقیقه</option><option value="50" selected>۵۰ دقیقه</option><option value="60">۱ ساعت</option><option value="90">۹۰ دقیقه</option><option value="120">۲ ساعت</option></select></label><label>یادآوری<select name="reminder"><option value="0">بدون یادآوری</option><option value="5">۵ دقیقه قبل</option><option value="15" selected>۱۵ دقیقه قبل</option><option value="30">۳۰ دقیقه قبل</option><option value="60">۱ ساعت قبل</option></select></label></div>',
      '<label>توضیحات<textarea name="description" rows="2" maxlength="2000" placeholder="توضیحات اختیاری"></textarea></label><button class="primary-btn" type="submit">ذخیره در تقویم</button></form></section>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>برنامهٔ مطالعه</h3><p>از کارهای باز، بلوک‌های مطالعه بساز.</p></div><span class="soft-badge">برنامهٔ پیشنهادی</span></div>',
      '<form id="ws-study-plan-form" class="workspace-form"><div class="form-row"><label>ساعت مطالعه در روز<select name="hours"><option value="1">۱ ساعت</option><option value="2" selected>۲ ساعت</option><option value="3">۳ ساعت</option><option value="4">۴ ساعت</option></select></label><label>شروع مطالعه<select name="startTime"><option value="08:00">۸ صبح</option><option value="14:00">۲ بعدازظهر</option><option value="18:00" selected>۶ عصر</option><option value="20:00">۸ شب</option></select></label></div>',
      '<fieldset class="weekday-fieldset"><legend>روزهای در دسترس</legend><div class="weekday-options">',
      '<label><input type="checkbox" name="days" value="6" checked/> شنبه</label><label><input type="checkbox" name="days" value="0" checked/> یکشنبه</label><label><input type="checkbox" name="days" value="1" checked/> دوشنبه</label><label><input type="checkbox" name="days" value="2" checked/> سه‌شنبه</label><label><input type="checkbox" name="days" value="3" checked/> چهارشنبه</label><label><input type="checkbox" name="days" value="4" checked/> پنجشنبه</label><label><input type="checkbox" name="days" value="5"/> جمعه</label>',
      '</div></fieldset><p class="form-hint">برنامه از کارهای باز و موعدهای ثبت‌شده ساخته می‌شود؛ رویدادها پیش از ذخیره قابل ویرایش‌اند.</p><button class="outline-btn" type="submit">ساخت و ذخیرهٔ برنامهٔ ۷ روز آینده</button></form></section></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>رویدادهای پیش رو</h3><p id="ws-calendar-range">اطلاعات ذخیره‌شده در فضای ابری تو.</p></div><button class="subtle-btn" id="ws-refresh-calendar">به‌روزرسانی</button></div><div id="ws-calendar-events" class="workspace-list"><div class="empty-state">در حال بارگذاری تقویم...</div></div></section>',
      '</section>',
      '<section class="view workspace-view" id="view-agent-tasks">',
      '<div class="page-heading"><div><div class="eyebrow">شفافیت و کنترل</div><h1 tabindex="-1">عملیات ایجنت</h1><p>اجراها، نتیجه‌ها و تصمیم‌های تأیید را مرور کن.</p></div><button class="primary-btn" id="ws-new-conversation">گفت‌وگوی جدید</button></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>عملیات جاری</h3><p id="ws-active-run-label">در حال حاضر عملیات فعالی ثبت نشده است.</p></div><button class="danger-btn" id="ws-stop-run" disabled>توقف عملیات</button></div><div id="ws-active-run-progress" class="run-progress-track"><span></span></div></section>',
      '<div class="workspace-grid"><section class="panel workspace-panel"><div class="panel-heading"><div><h3>تاریخچهٔ اجرا</h3><p>وضعیت واقعی هر درخواست در Backend.</p></div><button class="subtle-btn" id="ws-refresh-runs">به‌روزرسانی</button></div><div id="ws-agent-runs" class="workspace-list">در حال بارگذاری...</div></section>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>صف تأییدها</h3><p>تأیید یا رد درخواست‌ها؛ بدون ارسال خودکار اقدام بیرونی.</p></div><span class="soft-badge" id="ws-approval-count">۰ مورد</span></div><div id="ws-approvals" class="workspace-list">در حال بارگذاری...</div></section></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>گفت‌وگوهای قبلی</h3><p>بازکردن دوبارهٔ مکالمه‌های ذخیره‌شده.</p></div></div><label class="conversation-search-label" for="ws-conversation-search">جست‌وجو در مکالمه‌ها</label><input id="ws-conversation-search" class="conversation-search-input" type="search" placeholder="عنوان یا متن پیام را جست‌وجو کن..." autocomplete="off"/><div id="ws-conversations" class="workspace-list">در حال بارگذاری...</div></section>',
      '</section>',
      '<section class="view workspace-view" id="view-memory"><div class="page-heading"><div><div class="eyebrow">شخصی‌سازی دستیار</div><h1 tabindex="-1">حافظهٔ هم‌ترم</h1><p>هر نکته‌ای که ذخیره می‌کنی قابل مشاهده، ویرایش و حذف است.</p></div></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>افزودن حافظه</h3><p>فقط اطلاعاتی را ذخیره کن که برای کمک‌های آینده مفید است.</p></div></div><form id="ws-memory-form" class="workspace-form">',
      '<label>نوع حافظه<select name="memory_type"><option value="preference">ترجیحات</option><option value="goal">هدف</option><option value="course_context">زمینهٔ درسی</option><option value="routine">روال</option><option value="constraint">محدودیت</option><option value="other">یادداشت</option></select></label>',
      '<label>متن حافظه<textarea name="content" required maxlength="1500" rows="3" placeholder="مثلاً: ترجیح می‌دهم توضیحات درسی مرحله‌به‌مرحله و به فارسی باشد."></textarea></label><button class="primary-btn" type="submit">ذخیرهٔ حافظه</button></form></section>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>حافظه‌های ثبت‌شده</h3><p>منبع و تاریخ ثبت را هم می‌توانی ببینی.</p></div><button class="subtle-btn" id="ws-refresh-memory">به‌روزرسانی</button></div><div id="ws-memory-list" class="workspace-list"><div class="empty-state">در حال بارگذاری حافظه...</div></div></section></section>',
      '<section class="view workspace-view" id="view-documents"><div class="page-heading"><div><div class="eyebrow">مطالعه و تحلیل</div><h1 tabindex="-1">اسناد و فایل‌ها</h1><p>PDF را در مرورگر استخراج کن و برای تحلیل به هم‌ترم بده.</p></div><button class="primary-btn" id="ws-upload-pdf">بارگذاری PDF</button></div>',
      '<input id="ws-pdf-input" type="file" accept="application/pdf,.pdf" hidden/><div class="document-note"><strong>حریم خصوصی فایل</strong><span>متن استخراج‌شده برای تحلیل به سرویس هوش مصنوعی ارسال و در فضای ابری شخصی تو ذخیره می‌شود. فایل اصلی به‌صورت باینری در هم‌ترم بارگذاری نمی‌شود.</span></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>فایل‌های من</h3><p>متن استخراج‌شده و خلاصهٔ هر فایل در فضای شخصی تو نگهداری می‌شود.</p></div><button class="subtle-btn" id="ws-refresh-documents">به‌روزرسانی</button></div><div id="ws-documents-list" class="workspace-list">هنوز فایلی ثبت نشده است.</div></section></section>',
      '<section class="view workspace-view" id="view-university"><div class="page-heading"><div><div class="eyebrow">اتصال رسمی دانشگاه</div><h1 tabindex="-1">سامانه‌های دانشگاه تهران</h1><p>هم‌ترم فقط از مسیرهای مجاز و با مجوز خود دانشگاه متصل می‌شود.</p></div></div>',
      '<div class="workspace-grid"><article class="panel connector-card"><div class="connector-heading"><strong>بهستان</strong><small>سامانهٔ آموزشی دانشگاه تهران</small></div><span class="connection-state disconnected">متصل نیست</span><p>تا این بررسی، API عمومی یا مجوز سرویس برای هم‌ترم تأیید نشده است. باید از مرکز فناوری/مسئول سامانه، مستندات API، OAuth یا روش دسترسی مجاز و محیط آزمایشی دریافت شود. ورود مرکزی دانشگاه را دور نمی‌زنیم و رمز یا Cookie تو را ذخیره نمی‌کنیم.</p><a href="https://ems.ut.ac.ir/" target="_blank" rel="noopener noreferrer" class="outline-btn">بازکردن سامانهٔ رسمی</a><small class="form-hint">دروس، برنامه، امتحان و نمرات فقط پس از دریافت API یا مجوز رسمی قابل همگام‌سازی خواهند بود.</small></article>',
      '<article class="panel connector-card"><div class="connector-heading"><strong>iLearn</strong><small>محیط یادگیری الکترونیکی</small></div><span class="connection-state disconnected">متصل نیست</span><p>سامانه بر پایهٔ Moodle است؛ اما فعال‌بودن Web Services و REST برای نصب دانشگاه تهران تأیید نشده است. طبق راهنمای Moodle، مدیر سایت باید Web Services و پروتکل لازم را فعال کند، سرویس محدود با توابع مجاز بسازد و روش صدور Token یا OAuth مورد تأیید را مشخص کند.</p><a href="https://elearn.ut.ac.ir/" target="_blank" rel="noopener noreferrer" class="outline-btn">بازکردن iLearn</a><a href="https://docs.moodle.org/503/en/Using_web_services" target="_blank" rel="noopener noreferrer" class="text-link">راهنمای رسمی Moodle Web Services</a><small class="form-hint">پس از تأیید مدیر سامانه و صدور مجوز کاربرمحور: درس‌ها، منابع، اطلاعیه‌ها و موعد تکالیف قابل همگام‌سازی خواهند بود.</small></article></div>',
      '<section class="panel workspace-panel"><div class="panel-heading"><div><h3>پیش‌نیاز فعال‌سازی</h3><p>پیش از ساخت Connector عملیاتی، این موارد باید از مسئول سامانه دریافت شوند.</p></div></div><ul class="connector-checklist"><li>مستندات API یا Web Services رسمی و نشانی محیط آزمایشی</li><li>روش احراز هویت مورد تأیید دانشگاه و Scopeهای مجاز</li><li>حساب آزمایشی یا تأییدیهٔ کتبی برای آزمون همگام‌سازی</li><li>محدودیت‌های نرخ درخواست، نگهداری داده و قطع دسترسی</li></ul></section></section>'
    ].join('');
    const holder = document.createElement('div');
    holder.innerHTML = markup;
    [...holder.children].forEach(view => { if (!$('#'+view.id)) footer.before(view); });
    const dateInput = $('#ws-event-form [name="date"]');
    if (dateInput) dateInput.value = dateOnly();
  }

  function setText(selector, text, kind) {
    const node = $(selector);
    if (!node) return;
    node.textContent = text;
    if (kind) node.dataset.kind = kind;
  }

  function fillCourseOptions() {
    const select = $('#ws-event-form [name="course_id"]');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">بدون درس</option>' + (App()?.getState()?.courses || []).map(course =>
      '<option value="'+esc(course.id)+'">'+esc(course.name)+'</option>'
    ).join('');
    if (current) select.value = current;
  }

  function renderCalendar(events) {
    const box = $('#ws-calendar-events');
    if (!box) return;
    if (!events.length) {
      box.innerHTML = '<div class="empty-state">در این بازه رویدادی ثبت نشده است. می‌توانی رویداد دستی یا برنامهٔ مطالعه بسازی.</div>';
      return;
    }
    const names = {class:'کلاس',exam:'امتحان',deadline:'موعد تحویل',study:'مطالعه',reminder:'یادآور',personal:'شخصی'};
    box.innerHTML = events.map(item =>
      '<article class="workspace-list-item"><span class="calendar-event-marker type-'+esc(item.event_type)+'"></span><div class="workspace-item-copy"><strong>'+esc(item.title)+'</strong><small>'+esc(names[item.event_type]||'رویداد')+' · '+esc(dt(item.start_at))+'</small>'+(item.description?'<p>'+esc(item.description)+'</p>':'')+'</div><button class="mini-action danger" data-delete-event="'+esc(item.id)+'">حذف</button></article>'
    ).join('');
  }

  async function refreshCalendar() {
    const cloud = Cloud();
    if (!cloud?.isAuthenticated?.()) return;
    const start = new Date(); start.setHours(0,0,0,0);
    const end = new Date(start); end.setDate(end.getDate()+14);
    try {
      const events = await cloud.listCalendarEvents(start.toISOString(),end.toISOString());
      renderCalendar(events);
      setText('#ws-calendar-range',fa(events.length)+' رویداد در ۱۴ روز آینده');
      checkReminders(events);
    } catch (error) {
      setText('#ws-calendar-events','خواندن تقویم ناموفق بود: '+(error.message||'خطای نامشخص'),'error');
    }
  }

  function checkReminders(events) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const now = Date.now();
    events.forEach(item => {
      if (!item.reminder_at || item.status !== 'scheduled') return;
      const reminder = Date.parse(item.reminder_at);
      if (!Number.isFinite(reminder) || reminder > now || now-reminder > 30*60*1000) return;
      const key = 'hamterm-event-reminder-'+item.id;
      if (localStorage.getItem(key)) return;
      try {
        new Notification('یادآور هم‌ترم',{body:item.title+' · '+dt(item.start_at)});
        localStorage.setItem(key,'1');
      } catch {}
    });
  }

  async function saveEvent(formData, source='manual') {
    const data = Object.fromEntries(formData.entries());
    const start = new Date(data.date+'T'+data.time+':00');
    if (Number.isNaN(start.getTime())) throw new Error('تاریخ یا ساعت معتبر نیست.');
    const duration = Math.max(15,Math.min(480,Number(data.duration)||50));
    const reminder = Number(data.reminder)||0;
    await Cloud().saveCalendarEvent({
      title:data.title,description:data.description,event_type:data.event_type,
      course_id:data.course_id||null,start_at:start.toISOString(),
      end_at:new Date(start.getTime()+duration*60000).toISOString(),
      reminder_at:reminder?new Date(start.getTime()-reminder*60000).toISOString():null,
      source
    });
  }

  async function submitEvent(event) {
    event.preventDefault();
    try {
      await saveEvent(new FormData(event.currentTarget));
      event.currentTarget.reset();
      event.currentTarget.querySelector('[name="date"]').value=dateOnly();
      event.currentTarget.querySelector('[name="time"]').value='18:00';
      fillCourseOptions();
      await refreshCalendar();
      toast('رویداد در تقویم ذخیره شد.');
    } catch (error) { toast('ذخیرهٔ رویداد ناموفق بود: '+(error.message||''),'error'); }
  }

  async function createStudyPlan(event) {
    event.preventDefault();
    const state = App()?.getState?.();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());
    const availableDays = $$('input[name="days"]:checked',form).map(item=>Number(item.value));
    if (!availableDays.length) return toast('حداقل یک روز در دسترس انتخاب کن.','warning');
    const tasks = [...(state?.tasks||[])].filter(item=>item.status==='open').sort((a,b)=>{
      const priority={high:0,medium:1,low:2};
      return (priority[a.priority]??1)-(priority[b.priority]??1)||String(a.due||'9999').localeCompare(String(b.due||'9999'));
    });
    if (!tasks.length) return toast('برای برنامه‌ریزی ابتدا چند کار باز ثبت کن.','warning');
    const count = Math.max(1,Math.min(4,Number(data.hours)||2));
    const [hour,minute] = (data.startTime||'18:00').split(':').map(Number);
    const today = new Date(); today.setHours(0,0,0,0);
    const horizon = new Date(today); horizon.setDate(horizon.getDate()+9);
    const busy = await Cloud().listCalendarEvents(today.toISOString(),horizon.toISOString());
    const slots = [];
    let index = 0;
    for(let offset=1;offset<=7 && index<tasks.length;offset++){
      const d=new Date(today); d.setDate(today.getDate()+offset);
      if(!availableDays.includes(d.getDay())) continue;
      for(let block=0;block<count && index<tasks.length;block++){
        const start=new Date(d); start.setHours(hour+block,minute,0,0);
        const end=new Date(start.getTime()+50*60000);
        const overlaps = busy.some(item=>{
          const busyStart=Date.parse(item.start_at);
          const busyEnd=Date.parse(item.end_at||new Date(busyStart+60*60000).toISOString());
          return Number.isFinite(busyStart)&&Number.isFinite(busyEnd)&&start.getTime()<busyEnd&&end.getTime()>busyStart;
        });
        if(overlaps) continue;
        const task=tasks[index];
        const course=(state.courses||[]).find(item=>item.id===task.courseId);
        slots.push({task,start,course});
        index++;
      }
    }
    if(!slots.length) return toast('زمانی برای برنامه پیدا نشد.','warning');
    const preview = slots.map((slot,i)=>'<label class="study-plan-preview-row"><input type="checkbox" name="slot" value="'+i+'" checked/><span><strong>'+esc(slot.task.title)+'</strong><small>'+esc(dt(slot.start.toISOString()))+(slot.course?' · '+esc(slot.course.name):'')+'</small></span></label>').join('');
    const content = '<form id="ws-plan-review" class="workspace-form"><p>جلسه‌های زیر بر اساس اولویت و موعد کارها پیشنهاد شده‌اند. پیش از ذخیره می‌توانی هرکدام را برداری.</p>'+preview+'<div class="form-actions"><button type="button" class="outline-btn" data-close-modal>لغو</button><button type="submit" class="primary-btn">ذخیرهٔ جلسه‌های انتخاب‌شده</button></div></form>';
    const cloud = Cloud();
    const open = document.querySelector('#modal-backdrop');
    $('#modal-title').textContent='بازبینی برنامهٔ مطالعه';
    $('#modal-eyebrow').textContent='برنامه‌ریز هم‌ترم';
    $('#modal-content').innerHTML=content;
    open.classList.add('open'); open.setAttribute('aria-hidden','false'); document.body.classList.add('modal-open');
    $('#ws-plan-review').addEventListener('submit',async e=>{
      e.preventDefault();
      const selected=new Set(new FormData(e.currentTarget).getAll('slot').map(Number));
      const submit=e.currentTarget.querySelector('[type="submit"]'); submit.disabled=true;
      let saved=0;
      for(let i=0;i<slots.length;i++){
        if(!selected.has(i)) continue;
        const slot=slots[i],start=slot.start,end=new Date(start.getTime()+50*60000);
        try{
          await cloud.saveCalendarEvent({
            title:'مطالعه: '+slot.task.title,
            description:'جلسهٔ پیشنهادی برای '+slot.task.title+(slot.course?' · '+slot.course.name:''),
            event_type:'study',course_id:slot.task.courseId||null,task_id:slot.task.id,
            start_at:start.toISOString(),end_at:end.toISOString(),
            reminder_at:new Date(start.getTime()-15*60000).toISOString(),source:'study_planner'
          });
          saved++;
        }catch(error){console.warn('Study plan event failed',error);}
      }
      App()?.closeModal?.();
      await refreshCalendar();
      toast(fa(saved)+' جلسهٔ مطالعه ذخیره شد.',saved?'success':'error');
    });
    const close=$('#modal-close');
    close?.addEventListener('click',()=>App()?.closeModal?.(),{once:true});
  }

  async function renderAgentCenter() {
    if (!Cloud()?.isAuthenticated?.()) return;
    try {
      const [runs,approvals,conversations]=await Promise.all([Cloud().listAgentRuns(40),Cloud().listApprovals(),Cloud().listConversations()]);
      renderRuns(runs); renderApprovals(approvals); renderConversations(conversations);
    } catch(error){setText('#ws-agent-runs','دریافت وضعیت عملیات ناموفق بود: '+(error.message||''),'error');}
  }

  function renderRuns(runs) {
    const box=$('#ws-agent-runs'); if(!box)return;
    if(!runs.length){box.innerHTML='<div class="empty-state">هنوز اجرای ثبت‌شده‌ای وجود ندارد.</div>';return;}
    box.innerHTML=runs.map(run=>{
      const plan=Array.isArray(run.plan)?run.plan:[];
      const names=plan.filter(step=>step.type==='tool_execution').map(step=>step.name).filter(Boolean);
      return '<article class="workspace-list-item run-item"><span class="run-status-dot status-'+esc(run.status)+'"></span><div class="workspace-item-copy"><strong>'+esc(String(run.input||'درخواست دستیار').slice(0,120))+'</strong><small>'+esc(labels[run.status]||run.status)+' · '+esc(dt(run.started_at))+(names.length?' · '+esc(names.join('، ')):'')+'</small>'+(run.error?'<p class="error-copy">'+esc(run.error)+'</p>':'')+(run.result?'<p>'+esc(String(run.result).slice(0,240))+'</p>':'')+'</div>'+(run.status==='running'?'<button class="mini-action danger" data-cancel-run="'+esc(run.id)+'">توقف</button>':'')+'</article>';
    }).join('');
  }

  function renderApprovals(items) {
    const box=$('#ws-approvals'); if(!box)return;
    const pending=items.filter(item=>item.status==='pending');
    setText('#ws-approval-count',fa(pending.length)+' مورد');
    if(!pending.length){box.innerHTML='<div class="empty-state">درخواستی برای تأیید باقی نمانده است.</div>';return;}
    box.innerHTML=pending.map(item=>'<article class="workspace-list-item"><div class="workspace-item-copy"><strong>'+esc(item.title)+'</strong><small>'+esc(dt(item.created_at))+'</small><p>'+esc(item.detail||'')+'</p></div><div class="inline-actions"><button class="mini-action primary" data-approve-record="'+esc(item.id)+'">تأیید</button><button class="mini-action danger" data-reject-record="'+esc(item.id)+'">رد</button></div></article>').join('');
  }

  function renderConversations(items) {
    const box=$('#ws-conversations'); if(!box)return;
    conversationItems=Array.isArray(items)?items:[];
    const query=String($('#ws-conversation-search')?.value||'').trim().toLocaleLowerCase();
    const filtered=conversationItems.filter(item=>
      !query || (String(item.title||'')+' '+String(item.preview||'')+' '+String(item.searchText||'')).toLocaleLowerCase().includes(query)
    );
    if(!conversationItems.length){box.innerHTML='<div class="empty-state">هنوز گفت‌وگوی قبلی ثبت نشده است.</div>';return;}
    if(!filtered.length){box.innerHTML='<div class="empty-state">مکالمه‌ای با این عبارت پیدا نشد.</div>';return;}
    box.innerHTML=filtered.map(item=>'<button type="button" class="conversation-history-item" data-open-conversation="'+esc(item.id)+'"><strong>'+esc(item.title||'گفت‌وگوی بدون عنوان')+'</strong><small>'+esc(String(item.preview||'').slice(0,100))+'</small><span>'+fa(item.count)+' پیام · '+esc(dt(item.updatedAt))+'</span></button>').join('');
  }

  async function renderMemoryPage() {
    if(!Cloud()?.isAuthenticated?.())return;
    const box=$('#ws-memory-list'); if(!box)return;
    try{
      const data=await Cloud().listMemories();
      const names={preference:'ترجیح',goal:'هدف',course_context:'زمینهٔ درسی',routine:'روال',constraint:'محدودیت',other:'یادداشت'};
      if(!data.length){box.innerHTML='<div class="empty-state">هنوز حافظه‌ای ثبت نشده است.</div>';return;}
      box.innerHTML=data.map(item=>'<article class="workspace-list-item"><div class="workspace-item-copy"><span class="memory-type-label">'+esc(names[item.memory_type]||'یادداشت')+'</span><p>'+esc(item.content)+'</p><small>ثبت: '+esc(dt(item.created_at))+(item.source?' · منبع: '+esc(item.source):'')+'</small></div><div class="inline-actions"><button class="mini-action" data-edit-memory="'+esc(item.id)+'">ویرایش</button><button class="mini-action danger" data-delete-memory="'+esc(item.id)+'">حذف</button></div></article>').join('');
    }catch(error){setText('#ws-memory-list','دریافت حافظه ناموفق بود: '+(error.message||''),'error');}
  }

  async function renderDocuments() {
    if(!Cloud()?.isAuthenticated?.())return;
    const box=$('#ws-documents-list'); if(!box)return;
    try{
      const docs=await Cloud().listDocuments();
      if(!docs.length){box.innerHTML='<div class="empty-state">هنوز سندی ثبت نشده است. از «بارگذاری PDF» شروع کن.</div>';return;}
      box.innerHTML=docs.map(doc=>'<article class="workspace-list-item"><div class="workspace-item-copy"><strong>'+esc(doc.file_name)+'</strong><small>'+fa(Math.ceil((doc.file_size||0)/1024))+' کیلوبایت · '+esc(dt(doc.created_at))+' · '+esc(doc.status)+'</small>'+(doc.summary?'<p>'+esc(doc.summary.slice(0,400))+'</p>':'')+'</div><div class="inline-actions"><button class="mini-action" data-export-summary="'+esc(doc.id)+'">خروجی</button><button class="mini-action danger" data-delete-document="'+esc(doc.id)+'">حذف</button></div></article>').join('');
    }catch(error){setText('#ws-documents-list','خواندن اسناد ناموفق بود: '+(error.message||''),'error');}
  }

  function exportFile(name,text) {
    const blob=new Blob([String(text||'')],{type:'text/markdown;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1200);
  }

  async function extractPdf(file) {
    if(!file || (file.type!=='application/pdf' && !file.name.toLowerCase().endsWith('.pdf')))throw new Error('فعلاً فقط PDF پشتیبانی می‌شود.');
    if(file.size>10*1024*1024)throw new Error('حجم فایل باید حداکثر ۱۰ مگابایت باشد.');
    if(!window.pdfjsLib)throw new Error('کتابخانهٔ خواندن PDF بارگذاری نشده است.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const pdf=await window.pdfjsLib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    const pages=[];
    for(let pageNumber=1;pageNumber<=Math.min(pdf.numPages,30);pageNumber++){
      const page=await pdf.getPage(pageNumber),content=await page.getTextContent();
      pages.push('صفحهٔ '+pageNumber+': '+content.items.map(item=>item.str||'').join(' '));
      if(pages.join('\n').length>18000)break;
    }
    const text=pages.join('\n\n').slice(0,18000).trim();
    if(!text)throw new Error('متن قابل استخراجی پیدا نشد؛ ممکن است PDF تصویری یا اسکن‌شده باشد.');
    return text;
  }

  async function analyzePdf(file) {
    const cloud=Cloud(),button=$('#ws-upload-pdf');
    if(!cloud?.isAuthenticated?.())return toast('برای تحلیل فایل اتصال امن هم‌ترم لازم است.','error');
    let documentId=null;
    button.disabled=true;button.textContent='در حال استخراج و تحلیل...';
    try{
      const text=await extractPdf(file);
      const doc=await cloud.saveDocument(file.name,file.type||'application/pdf',file.size,text,'');
      documentId=doc.id;
      const sent=await cloud.send('لطفاً فایل پیوست را بخوان، خلاصهٔ ساختاریافته، مفاهیم کلیدی، اصطلاحات، فرمول‌ها و پرسش‌های احتمالی مطالعه را استخراج کن.',{attachment:{name:file.name,text}});
      if(!sent)throw new Error('درخواست تحلیل فایل کامل نشد.');
      const latest=[...(App()?.getState()?.chat||[])].reverse().find(item=>item.role==='agent');
      await cloud.updateDocumentSummary(doc.id,latest?.text||'تحلیل در تاریخچهٔ گفت‌وگو ثبت شد.','ready');
      await renderDocuments();
      toast('PDF استخراج و تحلیل شد؛ خلاصه در اسناد ذخیره شد.');
    }catch(error){
      if(documentId)try{await cloud.updateDocumentSummary(documentId,'تحلیل انجام نشد؛ می‌توانی دوباره تلاش کنی.','failed');}catch{}
      await renderDocuments();
      toast('تحلیل PDF ناموفق بود: '+(error.message||''),'error');
    }finally{button.disabled=false;button.textContent='بارگذاری PDF';}
  }

  async function refreshVisibleView() {
    if(!Cloud()?.isAuthenticated?.())return;
    const view=document.body.dataset.activeView;
    if(view==='calendar')await refreshCalendar();
    if(view==='agent-tasks')await renderAgentCenter();
    if(view==='memory')await renderMemoryPage();
    if(view==='documents')await renderDocuments();
  }

  function bind() {
    $('#ws-event-form')?.addEventListener('submit',async event=>{
      event.preventDefault();
      try{
        const data=Object.fromEntries(new FormData(event.currentTarget).entries());
        const start=new Date(data.date+'T'+data.time+':00');
        if(Number.isNaN(start.getTime()))throw new Error('تاریخ یا ساعت معتبر نیست.');
        const duration=Math.max(15,Math.min(480,Number(data.duration)||50)),reminder=Number(data.reminder)||0;
        await Cloud().saveCalendarEvent({
          title:data.title,description:data.description,event_type:data.event_type,course_id:data.course_id||null,
          start_at:start.toISOString(),end_at:new Date(start.getTime()+duration*60000).toISOString(),
          reminder_at:reminder?new Date(start.getTime()-reminder*60000).toISOString():null,source:'manual'
        });
        event.currentTarget.reset();event.currentTarget.querySelector('[name="date"]').value=dateOnly();
        fillCourses();await refreshCalendar();toast('رویداد در تقویم ذخیره شد.');
      }catch(error){toast('ذخیرهٔ رویداد ناموفق بود: '+(error.message||''),'error');}
    });
    $('#ws-study-plan-form')?.addEventListener('submit',async event=>{
      event.preventDefault();
      const state=App()?.getState?.(),data=Object.fromEntries(new FormData(event.currentTarget).entries());
      const days=$$('input[name="days"]:checked',event.currentTarget).map(item=>Number(item.value));
      if(!days.length)return toast('حداقل یک روز انتخاب کن.','warning');
      const tasks=[...(state?.tasks||[])].filter(item=>item.status==='open').sort((a,b)=>{
        const rank={high:0,medium:1,low:2};
        return (rank[a.priority]??1)-(rank[b.priority]??1)||String(a.due||'9999').localeCompare(String(b.due||'9999'));
      });
      if(!tasks.length)return toast('ابتدا چند کار باز ثبت کن.','warning');
      const [hour,minute]=(data.startTime||'18:00').split(':').map(Number);
      const perDay=Math.max(1,Math.min(4,Number(data.hours)||2)),slots=[],today=new Date();today.setHours(0,0,0,0);
      let index=0;
      for(let offset=1;offset<=7&&index<tasks.length;offset++){
        const d=new Date(today);d.setDate(today.getDate()+offset);if(!days.includes(d.getDay()))continue;
        for(let block=0;block<perDay&&index<tasks.length;block++){
          const start=new Date(d);start.setHours(hour+block,minute,0,0);
          slots.push({task:tasks[index++],start});
        }
      }
      const content='<p>جلسه‌های پیشنهادی بر اساس اولویت و موعد کارها ساخته شده‌اند. موارد دلخواه را انتخاب کن.</p><form id="ws-plan-review" class="workspace-form">'+slots.map((slot,i)=>'<label class="study-plan-preview-row"><input type="checkbox" name="slot" value="'+i+'" checked/><span><strong>'+esc(slot.task.title)+'</strong><small>'+esc(dt(slot.start.toISOString()))+'</small></span></label>').join('')+'<div class="form-actions"><button type="button" class="outline-btn" data-close-modal>لغو</button><button type="submit" class="primary-btn">ذخیرهٔ جلسه‌های انتخاب‌شده</button></div></form>';
      App()?.openModal?.('بازبینی برنامهٔ مطالعه',content,'برنامه‌ریز هم‌ترم');
      $('#ws-plan-review')?.addEventListener('submit',async e=>{
        e.preventDefault();const selected=new Set(new FormData(e.currentTarget).getAll('slot').map(Number));
        const submit=e.currentTarget.querySelector('[type="submit"]');submit.disabled=true;
        let saved=0;
        for(let i=0;i<slots.length;i++){
          if(!selected.has(i))continue;
          const slot=slots[i],start=slot.start;
          try{
            await Cloud().saveCalendarEvent({
              title:'مطالعه: '+slot.task.title,description:'جلسهٔ پیشنهادی برای '+slot.task.title,
              event_type:'study',task_id:slot.task.id,course_id:slot.task.courseId||null,
              start_at:start.toISOString(),end_at:new Date(start.getTime()+50*60000).toISOString(),
              reminder_at:new Date(start.getTime()-15*60000).toISOString(),source:'study_planner'
            });saved++;
          }catch(error){console.warn('Study session failed',error);}
        }
        App()?.closeModal?.();await refreshCalendar();toast(fa(saved)+' جلسهٔ مطالعه ذخیره شد.',saved?'success':'error');
      });
    });
    $('#ws-enable-notifications')?.addEventListener('click',async()=>{
      if(!('Notification' in window))return toast('این مرورگر از اعلان سیستم پشتیبانی نمی‌کند.','warning');
      const permission=await Notification.requestPermission();
      toast(permission==='granted'?'اعلان‌های تقویم فعال شد.':'اجازهٔ اعلان داده نشد.',permission==='granted'?'success':'warning');
      if(permission==='granted')refreshCalendar();
    });
    $('#ws-refresh-calendar')?.addEventListener('click',refreshCalendar);
    $('#ws-refresh-runs')?.addEventListener('click',renderAgentCenter);
    $('#ws-conversation-search')?.addEventListener('input',()=>renderConversations(conversationItems));
    $('#ws-refresh-memory')?.addEventListener('click',renderMemoryPage);
    $('#ws-refresh-documents')?.addEventListener('click',renderDocuments);
    $('#ws-memory-form')?.addEventListener('submit',async event=>{
      event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget).entries());
      try{await Cloud().saveMemory(data.content,data.memory_type);event.currentTarget.reset();await renderMemoryPage();await Cloud().refreshMemories();toast('حافظه ذخیره شد.');}
      catch(error){toast('ذخیرهٔ حافظه ناموفق بود: '+(error.message||''),'error');}
    });
    $('#ws-upload-pdf')?.addEventListener('click',()=>$('#ws-pdf-input')?.click());
    $('#ws-pdf-input')?.addEventListener('change',event=>{const file=event.target.files?.[0];if(file)analyzePdf(file);event.target.value='';});
    $('#ws-new-conversation')?.addEventListener('click',async()=>{
      try{Cloud().createConversation();App()?.switchView?.('assistant');await renderAgentCenter();toast('گفت‌وگوی تازه ساخته شد.');}
      catch(error){toast(error.message||'ساخت مکالمه ناموفق بود.','error');}
    });
    $('#ws-stop-run')?.addEventListener('click',async()=>{
      if(!activeRunId)return;
      const button=$('#ws-stop-run');button.disabled=true;button.textContent='در حال توقف...';
      const ok=await Cloud().cancelRun(activeRunId);button.textContent='توقف عملیات';button.disabled=true;
      if(ok)await renderAgentCenter();
    });
    document.addEventListener('click',async event=>{
      const cancel=event.target.closest('[data-cancel-run]');
      if(cancel){cancel.disabled=true;try{const ok=await Cloud().cancelRun(cancel.dataset.cancelRun);if(ok)await renderAgentCenter();}catch(error){toast(error.message||'توقف عملیات انجام نشد.','error');}return;}
      const decision=event.target.closest('[data-approve-record],[data-reject-record]');
      if(decision){
        const approved=decision.hasAttribute('data-approve-record'),id=decision.dataset.approveRecord||decision.dataset.rejectRecord;
        decision.disabled=true;
        try{await Cloud().decideApproval(id,approved);await renderAgentCenter();toast(approved?'تصمیم تأیید ثبت شد؛ هیچ اقدام بیرونی اجرا نشده است.':'درخواست رد شد.');}
        catch(error){decision.disabled=false;toast(error.message||'ثبت تصمیم ناموفق بود.','error');}
        return;
      }
      const conversation=event.target.closest('[data-open-conversation]');
      if(conversation){
        try{await Cloud().switchConversation(conversation.dataset.openConversation);App()?.switchView?.('assistant');toast('گفت‌وگو بازیابی شد.');}
        catch(error){toast(error.message||'بازیابی مکالمه ناموفق بود.','error');}
        return;
      }
      const removeMemory=event.target.closest('[data-delete-memory]');
      if(removeMemory){
        if(!confirm('این مورد از حافظه حذف شود؟'))return;
        try{await Cloud().deleteMemory(removeMemory.dataset.deleteMemory);await renderMemoryPage();await Cloud().refreshMemories();toast('حافظه حذف شد.');}
        catch(error){toast(error.message||'حذف حافظه ناموفق بود.','error');}
        return;
      }
      const editMemory=event.target.closest('[data-edit-memory]');
      if(editMemory){
        const item=(await Cloud().listMemories()).find(memory=>memory.id===editMemory.dataset.editMemory);if(!item)return;
        const content=prompt('متن جدید حافظه:',item.content);if(content===null)return;
        try{await Cloud().saveMemory(content,item.memory_type,item.id);await renderMemoryPage();await Cloud().refreshMemories();toast('حافظه ویرایش شد.');}
        catch(error){toast(error.message||'ویرایش حافظه ناموفق بود.','error');}
        return;
      }
      const removeEvent=event.target.closest('[data-delete-event]');
      if(removeEvent){
        if(!confirm('این رویداد حذف شود؟'))return;
        try{await Cloud().deleteCalendarEvent(removeEvent.dataset.deleteEvent);await refreshCalendar();toast('رویداد حذف شد.');}
        catch(error){toast(error.message||'حذف رویداد ناموفق بود.','error');}
        return;
      }
      const removeDocument=event.target.closest('[data-delete-document]');
      if(removeDocument){
        if(!confirm('سند و متن استخراج‌شدهٔ آن حذف شود؟'))return;
        try{await Cloud().deleteDocument(removeDocument.dataset.deleteDocument);await renderDocuments();toast('سند حذف شد.');}
        catch(error){toast(error.message||'حذف سند ناموفق بود.','error');}
        return;
      }
      const exportSummary=event.target.closest('[data-export-summary]');
      if(exportSummary){
        try{
          const docs=await Cloud().listDocuments(),doc=docs.find(item=>item.id===exportSummary.dataset.exportSummary);
          exportFile('hamterm-summary.md',doc?.summary||'خلاصه‌ای ثبت نشده است.');
        }catch(error){toast(error.message||'خروجی سند ناموفق بود.','error');}
        return;
      }
    });
  }

  function fillCourses() {
    const select=$('#ws-event-form [name="course_id"]');if(!select)return;
    const state=App()?.getState?.(),current=select.value;
    select.innerHTML='<option value="">بدون درس</option>'+(state?.courses||[]).map(course=>'<option value="'+esc(course.id)+'">'+esc(course.name)+'</option>').join('');
    if(current)select.value=current;
  }

  async function refreshVisible() {
    if(!Cloud()?.isAuthenticated?.())return;
    const view=document.body.dataset.activeView;
    if(view==='calendar')await refreshCalendar();
    if(view==='agent-tasks')await renderAgentCenter();
    if(view==='memory')await renderMemoryPage();
    if(view==='documents')await renderDocuments();
  }

  function bindRunSignals() {
    document.addEventListener('hamterm:agent-run-started',event=>{
      activeRunId=event.detail?.runId||null;
      $('#ws-stop-run') && ($('#ws-stop-run').disabled=!activeRunId);
      setText('#ws-active-run-label',activeRunId?'در حال اجرای درخواست تو؛ می‌توانی آن را متوقف کنی.':'در حال آماده‌سازی...','running');
      $('#ws-active-run-progress')?.classList.toggle('is-running',Boolean(activeRunId));
      if(document.body.dataset.activeView==='agent-tasks')renderAgentCenter();
    });
    document.addEventListener('hamterm:agent-run-finished',event=>{
      if(event.detail?.runId===activeRunId)activeRunId=null;
      if($('#ws-stop-run'))$('#ws-stop-run').disabled=true;
      setText('#ws-active-run-label','اجرای درخواست پایان یافت؛ نتیجه در تاریخچه ثبت شد.');
      $('#ws-active-run-progress')?.classList.remove('is-running');
      renderAgentCenter();
    });
  }

  function init() {
    if(ready)return;ready=true;
    addNavigation();addWorkspaceViews();bind();bindRunSignals();fillCourses();
    const hash=location.hash.replace('#','');
    if(['calendar','agent-tasks','memory','documents','university'].includes(hash))App()?.switchView?.(hash,false);
    document.addEventListener('hamterm:cloud-ready',refreshVisible);
    document.addEventListener('hamterm:tool-executed',refreshVisible);
    window.addEventListener('focus',refreshVisible);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshVisible();});
    setInterval(()=>{
      if(document.body.dataset.activeView==='calendar')refreshCalendar();
      if(document.body.dataset.activeView==='agent-tasks')renderAgentCenter();
    },20000);
    setInterval(async()=>{
      if(document.body.dataset.activeView!=='calendar'||!Cloud()?.isAuthenticated?.())return;
      try{
        const now=new Date();now.setHours(0,0,0,0);const end=new Date(now);end.setDate(end.getDate()+2);
        const events=await Cloud().listCalendarEvents(now.toISOString(),end.toISOString());checkReminders(events);
      }catch{}
    },30000);
    refreshVisible();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();