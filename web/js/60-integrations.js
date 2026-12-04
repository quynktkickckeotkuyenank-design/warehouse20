/* ---------- Tích hợp thật: Zalo Bot + AppSheet (cần chạy qua máy chủ Flask) ---------- */
const API={on:false,authed:false,csrf:"",s:null};
let ROLE="manager";   /* quản lý hoặc nhân viên; chạy mở file (không có máy chủ) thì coi là quản lý */
async function api(path,body){
  const o={method:body===undefined?"GET":"POST",credentials:"same-origin",headers:{}};
  if(body!==undefined){o.headers["Content-Type"]="application/json";o.headers["X-CSRF"]=API.csrf;o.body=JSON.stringify(body)}
  const r=await fetch(path,o);let d={};try{d=await r.json()}catch(e){}return Object.assign({status:r.status},d)}
const say=(id,t)=>{const e=$("#"+id);if(e)e.textContent=t};
async function refreshStatus(){
  try{const s=await api("/api/status");API.on=s.status===200;API.authed=!!s.authed;API.s=s;if(s.csrf)API.csrf=s.csrf;if(s.role)ROLE=s.role;API.user=s.user||"";rMe()}catch(e){API.on=false}
  rHub()}
function rMe(){const e=$("#me");if(e)e.innerHTML=API.authed&&API.user?"<b>"+esc(API.user)+"</b> · "+(ROLE==="manager"?"Quản lý":"Admin")+' <button class="b alt" id="lo" style="padding:2px 10px;font-size:13px">Đăng xuất</button>':"";const b=$("#lo");if(b)b.onclick=async()=>{await api("/api/logout",{});location.reload()}}
function rHub(){
  const h=$("#hub");if(!h)return;
  if(!API.on){h.innerHTML='<div class="card"><h3>Chưa có máy chủ</h3><p class="mute">Trang đang mở trực tiếp từ file nên chỉ chạy được phần mô phỏng. Để nhập token Zalo, key AppSheet và nhận tin thật, hãy chạy <b>app.py</b> (xem README) rồi mở web qua địa chỉ của máy chủ.</p></div>';return}
  if(!API.authed){h.innerHTML='<div class="card"><h3>Đăng nhập quản trị</h3><p class="mute">Nhập tên đăng nhập (ADMIN_USER) và mật khẩu (ADMIN_PASSWORD) đã đặt trên máy chủ.</p><div class="row"><input id="lu" autocomplete="username" placeholder="Tên đăng nhập"><input id="lp" type="password" autocomplete="current-password" placeholder="Mật khẩu"><button class="b" data-act="login">Đăng nhập</button></div><p class="mute" id="lm"></p></div>';return}
  if(API.s.role!=="manager"){h.innerHTML='<div class="card"><h3>Chỉ quản lý được cấu hình tích hợp</h3><p class="mute">Bạn đang đăng nhập với vai trò admin.</p><p><button class="b alt" data-act="logout">Đăng xuất</button></p></div>';return}
  const z=API.s.zalo,a=API.s.appsheet,sel=r=>' value="'+r+'"'+(a.region===r?" selected":"");
  h.innerHTML='<div class="grid"><div class="card"><h3>Zalo Bot</h3><p class="mute">Trạng thái: '+(z.configured?"đã lưu token "+esc(z.token)+(z.hook?", webhook đã đặt":", chưa đặt webhook"):"chưa có token")+'</p>'
  +'<label class="mute">Bot Token (lấy ở bot.zaloplatforms.com)</label><input id="zt" type="password" autocomplete="off" style="width:100%" placeholder="'+(z.configured?"Để trống nếu giữ token cũ":"Dán token")+'">'
  +'<div class="row" style="margin-top:8px"><button class="b" data-act="zsave">Lưu và kiểm tra</button><button class="b alt" data-act="ztest">Kiểm tra kết nối</button><button class="b alt" data-act="zhook">Đặt webhook tự động</button><button class="b alt" data-act="zunhook">Gỡ webhook</button></div><p class="mute" id="zm"></p></div>'
  +'<div class="card"><h3>AppSheet</h3><p class="mute">Trạng thái: '+(a.configured?"đã lưu App ID "+esc(a.app_id)+", key "+esc(a.key):"chưa cấu hình")+'</p>'
  +'<label class="mute">App ID</label><input id="aid" autocomplete="off" style="width:100%" placeholder="'+(a.configured?"Để trống nếu giữ cũ":"")+'"><label class="mute">Application Access Key</label><input id="ak" type="password" autocomplete="off" style="width:100%" placeholder="'+(a.configured?"Để trống nếu giữ cũ":"")+'">'
  +'<label class="mute">Tên bảng đơn hàng trong AppSheet</label><input id="atb" value="'+esc(a.table)+'" style="width:100%"><label class="mute">Vùng</label><select id="arg"><option'+sel("global")+'>global</option><option'+sel("eu")+'>eu</option><option'+sel("asia")+'>asia</option></select>'
  +'<label class="mute">Tên cột trong bảng (JSON, chỉ ghi các cột khác mặc định)</label><textarea id="acl" rows="2" placeholder=\'{"code":"MaDon","customer":"KhachHang"}\'>'+esc(Object.keys(a.cols).length?JSON.stringify(a.cols):"")+'</textarea>'
  +'<div class="row" style="margin-top:8px"><button class="b" data-act="asave">Lưu và kiểm tra</button><button class="b alt" data-act="apush">Đồng bộ đơn đã xác nhận</button></div><p class="mute" id="am"></p></div></div>'
  +'<div class="card mute">Token và key được gửi lên máy chủ, cất phía máy chủ và chỉ hiện lại 4 ký tự cuối. Cột mặc định gửi sang AppSheet: code=OrderCode, customer=Customer, phone=Phone, address=Address, items=Items, status=Status, source=Source, date=Date. Bảng AppSheet của bạn phải có đúng các cột này, hoặc khai tên cột thật ở ô JSON.</div><p><button class="b alt" data-act="logout">Đăng xuất</button></p><div id="usr"></div>';rUsers()}
document.addEventListener("click",async e=>{
  const act=e.target.dataset&&e.target.dataset.act;if(!act)return;e.target.disabled=true;
  try{
    if(act==="login"){const r=await api("/api/login",{username:$("#lu").value,password:$("#lp").value});if(r.ok)await refreshStatus();else say("lm",r.error||"Lỗi")}
    else if(act==="logout"){await api("/api/logout",{});await refreshStatus()}
    else if(act==="zsave"){const t=$("#zt").value.trim();if(!t){say("zm","Dán token trước khi lưu.")}else{const r=await api("/api/zalo/config",{token:t});if(r.ok){await refreshStatus();say("zm","Đã lưu. Bot: "+r.bot)}else say("zm",r.error||"Lỗi")}}
    else if(act==="ztest"){const r=await api("/api/zalo/test",{});say("zm",r.ok?"Kết nối tốt. Bot: "+r.bot+". Webhook: "+r.webhook:r.error)}
    else if(act==="zhook"){const r=await api("/api/zalo/webhook",{action:"set"});await refreshStatus();say("zm",r.ok?"Đã đặt webhook "+r.url+" (kiểm tra: "+(r.verify||"không rõ")+")":r.error)}
    else if(act==="zunhook"){const r=await api("/api/zalo/webhook",{action:"delete"});await refreshStatus();say("zm",r.ok?r.note:r.error)}
    else if(act==="asave"){let cols={};try{cols=$("#acl").value.trim()?JSON.parse($("#acl").value):{}}catch(x){say("am","Ô tên cột không phải JSON hợp lệ.");return}
      const r=await api("/api/appsheet/config",{app_id:$("#aid").value.trim(),key:$("#ak").value.trim(),table:$("#atb").value.trim(),region:$("#arg").value,cols});
      if(r.ok){await refreshStatus();say("am","Kết nối được, bảng có "+r.rows+" dòng (đã thử đọc tối đa 1 dòng).")}else say("am",r.error||"Lỗi")}
    else if(act==="apush"){const os=ORD.filter(o=>o.st==="Đã xác nhận"||o.st==="Đã hoàn thành").map(o=>({code:o.c,customer:o.who,phone:o.ph||"",address:o.ad||"",items:Object.entries(o.it).map(([k,v])=>k+" x"+v).join("; "),status:o.st,source:o.src||"Website",date:o.d||""}));
      const r=await api("/api/appsheet/push",{orders:os});say("am",r.ok?"Đã thêm "+r.added+" đơn, bỏ qua "+r.skipped+" đơn đã đồng bộ.":r.error)}
  }catch(x){say(act[0]==="a"?"am":act[0]==="z"?"zm":"lm","Không gọi được máy chủ.")}
  e.target.disabled=false});

/* Bot chạy trên máy chủ (xem 65-livechat.js). LIVE giữ lại để tương thích với phần lưu trạng thái. */
const LIVE={after:0,chat:"",sent:MSG.length,busy:false};
refreshStatus();
