const $=s=>document.querySelector(s);
const fa=n=>Number(n||0).toLocaleString('fa-IR');
async function activeTab(){const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});return tabs[0]||null;}
async function render(){
 const tab=await activeTab(),origin=tab?.url&&/^https:/.test(tab.url)?new URL(tab.url).origin:null;
 $('#site-origin').textContent=origin||'صفحهٔ HTTPS فعالی پیدا نشد';
 const allowed=origin?await chrome.permissions.contains({origins:[origin+'/*']}):false;
 $('#permission-status').textContent=allowed?'اجازهٔ این دامنه فعال است.':'برای خواندن صفحه، ابتدا اجازه بده.';
 $('#grant-site').disabled=!origin;$('#grant-site').textContent=allowed?'دسترسی فعال است':'اجازهٔ دسترسی به این سایت';
 const {pending=[]}=await chrome.storage.local.get('pending');$('#pending-count').textContent=fa(pending.length);
 $('#pending-list').innerHTML=pending.length?pending.map(x=>'<article class="request"><strong>'+escapeHtml(x.title||x.origin)+'</strong><p>'+escapeHtml(x.origin)+'<br>'+x.fields.map(f=>escapeHtml(f.key)+': '+escapeHtml(f.value)).join('<br>')+'</p><div class="request-actions"><button class="approve" data-approve="'+x.id+'">تأیید و پرکردن</button><button class="reject" data-reject="'+x.id+'">رد</button></div></article>').join(''):'<p class="empty">درخواستی وجود ندارد.</p>';
}
function escapeHtml(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
$('#grant-site').addEventListener('click',async()=>{
 const tab=await activeTab();if(!tab?.url||!/^https:/.test(tab.url))return;
 const origin=new URL(tab.url).origin;const granted=await chrome.permissions.request({origins:[origin+'/*']});
 $('#permission-status').textContent=granted?'دسترسی فعال شد.':'اجازه داده نشد.';await render();
});
$('#pending-list').addEventListener('click',async e=>{
 const approve=e.target.closest('[data-approve]'),reject=e.target.closest('[data-reject]');
 if(!approve&&!reject)return;
 const id=(approve||reject).dataset.approve||(approve||reject).dataset.reject;
 const result=await chrome.runtime.sendMessage({type:approve?'approve_fill':'reject_fill',id});
 if(approve&&result?.ok)$('#permission-status').textContent='فیلدهای قابل‌تطبیق پر شدند؛ فرم ارسال نشده است.';
 if(result?.error)$('#permission-status').textContent='انجام نشد: '+result.error;
 await render();
});
chrome.storage.onChanged.addListener(render);render();