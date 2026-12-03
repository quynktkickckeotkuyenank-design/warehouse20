/* ============================================================================
   CHẾ ĐỘ MÁY CHỦ (chỉ chạy khi trang do Flask phục vụ, tức là có window.SW).
   Mở file index.html trực tiếp thì file này không làm gì cả, web vẫn chạy bản demo trong trình duyệt.
   Gồm: lưu/nạp đơn và kho (không mất khi F5) · tài khoản picker · Zalo thật · AppSheet / Google Sheet.
   ============================================================================ */
(function(){
if(!window.SW)return;
const ADMIN=SW.vai_tro==="admin";
const api=async(m,u,b)=>{try{const r=await fetch(u,{method:m,credentials:"same-origin",headers:{"Content-Type":"application/json","X-CSRF":SW.csrf},body:b===undefined?undefined:JSON.stringify(b)});
  let d={};try{d=await r.json()}catch(e){}if(r.status===401&&!/dang-nhap/.test(location.pathname)){location.href="/dang-nhap"}return Object.assign({ok:r.ok,status:r.status},d)}
  catch(e){return{ok:false,status:0,loi:"Không kết nối được máy chủ."}}};
const gio=s=>String(s||"").slice(11,16),ngayS=s=>String(s||"").slice(0,10);
const rnd=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,"0")).join("");
$("#who").textContent=SW.ten+" · "+(ADMIN?"quản trị":"picker");$("#lo").style.display="";$("#lo-c").value=SW.csrf;

/* ---- thay danh sách picker bằng tài khoản thật ---- */
function setPickers(list){
  PKN.forEach(p=>{if(p.f)sc.remove(p.f)});PKN.length=0;Object.keys(PS).forEach(k=>delete PS[k]);
  list.forEach(x=>{const ci=((x.ci|0)%6+6)%6,p={n:x.n,id:x.id,u:x.u,ci,c:PAL[ci][0],h:PAL[ci][1]};p.f=fig(p);PKN.push(p);psInit(p.n)});
  if(!PKN.length){const ci=0,p={n:"(chưa có picker)",id:0,ci,c:PAL[0][0],h:PAL[0][1]};p.f=fig(p);PKN.push(p);psInit(p.n)}
  rPkl();rPkT();rKpi()}

/* =================== PICKER (nhân viên lấy hàng) =================== */
if(!ADMIN){
  const v=SW.viec,ok=v&&Object.keys(v.s).some(k=>P.some(p=>p[0]===k));
  document.body.classList.add("pk");$$("section").forEach(s=>s.classList.toggle("on",s.id==="p-route"));
  PKN.forEach(p=>{if(p.f)sc.remove(p.f)});PKN.length=0;Object.keys(PS).forEach(k=>delete PS[k]);
  const ci=((SW.ci|0)%6+6)%6,p={n:SW.ten,ci,c:PAL[ci][0],h:PAL[ci][1]};p.f=fig(p);PKN.push(p);psInit(p.n);rPkl();
  const h=$("#p-route h1");document.title="Lộ trình của "+SW.ten+" – Smart Warehouse";
  if(!ok){h.textContent="Xin chào "+SW.ten;$("#rs").textContent="Hiện chưa có lộ trình nào được giao. Khi admin giao, trang này sẽ tự cập nhật.";}
  else{const s={};Object.entries(v.s).forEach(([k,q])=>{if(P.some(x=>x[0]===k))s[k]=q});
    PKD={n:SW.ten,i:ci,o:v.o,s};FIXED=s;
    window.rstDone=()=>{(v.done||[]).forEach(k=>{const l=document.getElementById("s-0-"+k);if(l)l.classList.add("done")})};
    $("#steps").onclick=async e=>{const li=e.target.closest("li");if(!li)return;const sku=li.id.split("-")[2],want=!li.classList.contains("done");
      li.classList.toggle("done",want);const r=await api("POST","/api/viec/"+v.id+"/tick",{sku,done:want});
      if(!r.ok){li.classList.toggle("done",!want);$("#rs").textContent=r.loi||"Không lưu được dấu tích, hãy thử lại."}};
    startPicker();$("#rs").textContent="Đơn: "+(v.o||"–")+". Đi theo thứ tự các điểm bên dưới, chạm từng dòng khi đã lấy xong (tự lưu lên máy chủ). Hình 3D chỉ mô phỏng đường đi."}
  /* tự cập nhật khi admin giao việc mới */
  setInterval(async()=>{const r=await api("GET","/api/viec-cua-toi");if(!r.ok)return;const n=r.viec;
    if((n&&n.id)!==(v&&v.id)||(n&&v&&JSON.stringify(n.s)!==JSON.stringify(v.s)))location.reload()},15000);
  return}

/* =================== ADMIN =================== */
/* 1) bỏ dữ liệu demo, nạp dữ liệu thật đã lưu */
ORD.length=0;MSG.length=0;PNS.length=0;PXS.length=0;
const bn=document.createElement("div");bn.id="sv";bn.setAttribute("role","status");
bn.style.cssText="position:fixed;right:12px;bottom:12px;z-index:9;background:var(--card);border:2px solid var(--line);border-radius:999px;padding:4px 14px;font-size:13px;color:var(--mute)";document.body.appendChild(bn);
let VER=0,LAST="",STOP=false;
const snap=()=>JSON.stringify({ORD,LOT,PNS,PXS,pc,xc,PS});
function nap(s){
  if(!s)return;VER=s._ver||0;
  ORD.splice(0,ORD.length,...(s.ORD||[]));PNS.splice(0,PNS.length,...(s.PNS||[]));PXS.splice(0,PXS.length,...(s.PXS||[]));
  Object.keys(s.LOT||{}).forEach(k=>{if(LOT[k]&&Array.isArray(s.LOT[k]))LOT[k]=s.LOT[k]});
  pc=s.pc|0;xc=s.xc|0;PSOLD=s.PS||{}}
let PSOLD={};
async function luu(nhanh){
  if(STOP)return;const j=snap();if(j===LAST)return;
  const body=JSON.parse(j);body._ver=VER+1;bn.textContent="Đang lưu…";
  try{const r=await fetch("/api/trang-thai",{method:"POST",credentials:"same-origin",keepalive:!!nhanh,headers:{"Content-Type":"application/json","X-CSRF":SW.csrf},body:JSON.stringify(body)});
    const d=await r.json().catch(()=>({}));
    if(r.status===409){STOP=true;bn.textContent="Dữ liệu đã đổi ở tab/thiết bị khác. Hãy tải lại trang (F5), chưa lưu thêm.";bn.style.color="#b3261e";return}
    if(!r.ok){bn.textContent="Lỗi lưu: "+(d.loi||r.status);bn.style.color="#b3261e";return}
    VER++;LAST=j;bn.style.color="";bn.textContent="Đã lưu "+hhmm()}catch(e){bn.textContent="Chưa lưu được (mất mạng?), sẽ thử lại"}}
setInterval(()=>luu(false),3000);addEventListener("pagehide",()=>luu(true));
function veLai(){rOrd();rOl();rStock();rPh();rKpi();rMsg();rZk()}

/* 2) tài khoản picker */
let PKLIST=[];
async function taiPicker(){const r=await api("GET","/api/pickers");if(r.ok){PKLIST=r.pickers;setPickers(PKLIST);
  PKN.forEach(p=>{if(PSOLD[p.n])Object.assign(PS[p.n],PSOLD[p.n])})}}
$("#p-pk").innerHTML='<h1>Picker</h1><div class="card"><h3>Tạo tài khoản picker</h3><div class="row"><input id="pn" placeholder="Tên hiển thị (vd: Lan)" maxlength="20"><input id="pu" placeholder="Tên đăng nhập (vd: lan01)" maxlength="30" autocomplete="off" autocapitalize="none"><input id="pw" type="text" placeholder="Mật khẩu (từ 6 ký tự)" maxlength="100" autocomplete="off"><button class="b" id="pka">Tạo tài khoản</button></div><p class="mute" id="pkm">Đưa tên đăng nhập và mật khẩu cho picker. Picker mở web, đăng nhập và chỉ thấy lộ trình được giao cho mình.</p></div>'
 +'<div class="card tw"><table id="pkt"></table></div><div class="card tw"><h3>Việc đã giao</h3><table id="vl"></table></div>';
const pkm=t=>{$("#pkm").textContent=t};
$("#pka").onclick=async()=>{const r=await api("POST","/api/pickers",{n:$("#pn").value,u:$("#pu").value,p:$("#pw").value,mau:PKLIST.length%6});
  if(!r.ok)return pkm(r.loi||"Không tạo được.");pkm("Đã tạo tài khoản "+r.picker.u+". Hãy gửi mật khẩu cho "+r.picker.n+".");["#pn","#pu","#pw"].forEach(i=>$(i).value="");await taiPicker()};
window.rPkT=function(){
  $("#pkt").innerHTML="<tr><th>Picker<th>Đăng nhập<th>Lượt chạy<th>Điểm đã lấy<th></tr>"+(PKLIST.length?PKLIST.map(x=>{const p=PKN.find(q=>q.id===x.id),s=p&&PS[p.n]||{runs:0,stops:0};
    return'<tr><td><span class="dot" style="background:'+PAL[x.ci%6][1]+'"></span> <b>'+esc(x.n)+"</b><td>"+esc(x.u)+"<td>"+s.runs+"<td>"+s.stops+'<td><button class="b alt" data-pp="'+x.id+'">Đổi mật khẩu</button> <button class="b alt" data-px="'+x.id+'">Xóa</button></tr>'}).join(""):'<tr><td colspan="5" class="mute">Chưa có picker nào.</tr>');
  taiViec()};
$("#pkt").onclick=async e=>{const a=e.target.closest("[data-pp]"),b=e.target.closest("[data-px]");
  if(a){const m=prompt("Nhập mật khẩu mới (từ 6 ký tự):");if(!m)return;const r=await api("POST","/api/pickers/"+a.dataset.pp+"/mat-khau",{p:m});pkm(r.ok?"Đã đổi mật khẩu.":r.loi)}
  if(b&&confirm("Xóa tài khoản picker này? Việc đang giao cho họ cũng bị hủy.")){const r=await api("POST","/api/pickers/"+b.dataset.px+"/xoa");pkm(r.ok?"Đã xóa.":r.loi);await taiPicker()}};
async function taiViec(){const r=await api("GET","/api/giao");if(!r.ok)return;const tt={DANG_LAM:"Đang làm",XONG:"Đã xong",HUY:"Đã hủy",THAY_THE:"Bị thay bằng việc mới"};
  $("#vl").innerHTML="<tr><th>Lúc giao<th>Picker<th>Đơn<th>Tiến độ<th>Trạng thái<th></tr>"+(r.viec.length?r.viec.map(v=>"<tr><td>"+esc(v.tao_luc.slice(5,16))+"<td>"+esc(v.picker)+"<td>"+esc(v.o||"–")+"<td>"+v.xong+" / "+v.tong+"<td>"+(tt[v.tt]||v.tt)+"<td>"+(v.tt==="DANG_LAM"?'<button class="b alt" data-vh="'+v.id+'">Hủy</button>':"")+"</tr>").join(""):'<tr><td colspan="6" class="mute">Chưa giao việc nào.</tr>')}
$("#vl").onclick=async e=>{const b=e.target.closest("[data-vh]");if(!b)return;const r=await api("POST","/api/giao/"+b.dataset.vh+"/huy");if(!r.ok)pkm(r.loi);taiViec()};
setInterval(()=>{if($("#p-pk").classList.contains("on"))taiViec()},10000);

/* nút "Giao lộ trình" trong thẻ từng picker ở màn Lộ trình 3D (thay cho link) */
const GV={};
lk=(p,g)=>{const s={};g.forEach(x=>s[x.k]=x.q);GV[p.id]={s,o:lastCodes};
  return p.id?'<p><button class="b" data-gv="'+p.id+'">Giao lộ trình này cho '+esc(p.n)+'</button> <span class="mute" id="gv-'+p.id+'"></span></p>':'<p class="mute">Hãy tạo tài khoản picker ở mục Picker trước.</p>'};
$("#steps").addEventListener("click",async e=>{const b=e.target.closest("[data-gv]");if(!b)return;const id=+b.dataset.gv,g=GV[id],t=$("#gv-"+id);
  b.disabled=true;const r=await api("POST","/api/giao",{picker_id:id,s:g.s,o:g.o});b.disabled=false;
  t.textContent=r.ok?"Đã giao"+(r.thay_the?" (thay việc cũ chưa xong)":"")+" ✓":(r.loi||"Không giao được.")});

/* 3) Zalo thật: hộp thư nhiều khách */
let LASTID=0,ZSEL=null,CONV=[],ZPROC=null,BUSY=false;
$("#p-inbox > p.mute").innerHTML="Khách nhắn cho bot Zalo thì tin hiện ở đây gần như ngay. Bot đọc tin, tạo <b>đơn nháp</b>, hỏi số điện thoại và địa chỉ; khách nhắn “ok” (hoặc bạn bấm Duyệt ở mục Đơn hàng) thì đơn sang Lộ trình. Tin bạn gõ ở đây được gửi thẳng tới Zalo của khách, và chỉ ghi <b>đã gửi</b> khi Zalo xác nhận. <b>Lưu ý:</b> bot tự trả lời chỉ chạy khi có trang admin đang mở.";
$("#p-inbox .chat").innerHTML='<div class="card"><h3>Khách Zalo</h3><div id="zl" class="box" style="height:360px"></div></div><div class="card"><h3 id="zth">Chọn một khách để xem tin</h3><div class="box" id="wm"></div><div class="row"><input id="ar" placeholder="Admin trả lời khách này..." style="flex:1;min-width:0"><button class="b" id="as">Gửi</button></div><div class="row" id="qr" style="margin-top:8px"></div><input id="cn" type="hidden"></div>';
$("#p-inbox .chat").style.gridTemplateColumns="minmax(160px,260px) 1fr";
$("#qr").innerHTML=QR.map((t,i)=>'<button class="b alt" data-qr="'+i+'" style="padding:4px 12px;font-size:14px">'+esc(t)+"</button>").join("");
$$("[data-qr]").forEach(b=>b.onclick=()=>{if(ZSEL)push("a",QR[+b.dataset.qr])});
$("#as").onclick=()=>{if(!ZSEL)return;send("a","#ar")};$("#ar").onkeydown=e=>{if(e.key==="Enter"&&ZSEL)send("a","#ar")};
const tenKhach=c=>{const k=CONV.find(x=>x.c===c);return k?k.ten:"Khách Zalo"};
window.rMsg=function(){
  const ms=MSG.filter(m=>m.zc===ZSEL),tt=m=>m.w==="c"?"":m.tt==="DA_GUI"?" · đã gửi Zalo ✓":m.tt==="GUI_LOI"?' · <b style="color:#b3261e">CHƯA GỬI ĐƯỢC: '+esc(m.loi||"lỗi")+"</b>":" · đang gửi…";
  $("#wm").innerHTML=ZSEL?ms.map(m=>'<div class="msg '+m.w+'"><div class="mute">'+(m.w==="c"?esc(tenKhach(ZSEL))+" (Zalo)":m.w==="a"?"Admin (web)":"Bot tự động")+(m.h?" · "+m.h:"")+tt(m)+"</div>"+esc(m.t)+"</div>").join(""):"";
  $("#zth").textContent=ZSEL?"Trò chuyện với "+tenKhach(ZSEL):"Chọn một khách để xem tin";$("#wm").scrollTop=1e5;rZl();rZk()};
function rZl(){$("#zl").innerHTML=CONV.length?CONV.map(k=>'<div role="button" tabindex="0" data-zc="'+esc(k.c)+'" class="msg c" style="max-width:100%;cursor:pointer;'+(k.c===ZSEL?"outline:3px solid var(--ac)":"")+'"><b>'+esc(k.ten)+"</b>"+(k.chua_doc?' <span class="badge" style="background:var(--pe)">'+k.chua_doc+" mới</span>":"")+'<div class="mute">'+esc(k.t||"")+"</div></div>").join(""):'<p class="mute">Chưa có khách nào nhắn. Hãy đặt webhook ở mục Tích hợp rồi nhắn thử cho bot.</p>'}
$("#zl").onclick=e=>{const d=e.target.closest("[data-zc]");if(d)chonKhach(d.dataset.zc)};
$("#zl").onkeydown=e=>{if(e.key==="Enter"){const d=e.target.closest("[data-zc]");if(d)chonKhach(d.dataset.zc)}};
function chonKhach(c){ZSEL=c;const k=CONV.find(x=>x.c===c);if(k&&k.chua_doc){k.chua_doc=0;api("POST","/api/zalo/doc",{c})}rMsg()}
/* gửi tin ra Zalo: mọi tin admin ("a") và bot ("b") đẩy vào MSG đều đi qua đây */
const mp=MSG.push;
MSG.push=function(...ms){ms.forEach(m=>{if((m.w==="a"||m.w==="b")&&!m.sv){m.zc=m.zc||ZPROC||ZSEL;m.nonce=rnd();m.sv=1;
  if(!m.zc){m.tt="GUI_LOI";m.loi="Chưa chọn khách Zalo."}else{m.tt="DANG_GUI";guiRa(m)}}});return mp.apply(this,ms)};
async function guiRa(m){const r=await api("POST","/api/zalo/tra-loi",{c:m.zc,t:m.t,nonce:m.nonce,tu:m.w==="b"?"bot":"admin"});
  if(r.tin){m.id=r.tin.id;m.tt=r.tin.tt;m.loi=r.tin.loi}else{m.tt="GUI_LOI";m.loi=r.loi||"Lỗi"}rMsg()}
const dong=(r,w)=>({w,t:r.t,d:ngayS(r.luc),h:gio(r.luc),zc:r.c,id:r.id,sv:1,tt:r.tt,loi:r.loi,nonce:(r.ma||"").replace(/^out-/,"")});
async function xuLy(r){ /* tin khách mới: giành quyền xử lý (tránh 2 tab cùng tạo đơn) rồi cho bot đọc */
  const c=await api("POST","/api/zalo/xu-ly",{id:r.id});if(!c.ok)return;
  const n0=ORD.length;ZPROC=r.c;ZCH=r.c;$("#cn").value=tenKhach(r.c);
  try{autoOrder(r.t)}finally{ZPROC=null;ZCH=null}
  for(let i=n0;i<ORD.length;i++)ORD[i].zc=ORD[i].zc||r.c}
async function hoi(){if(BUSY)return;BUSY=true;
  try{const r=await api("GET","/api/zalo/tin?sau="+LASTID);if(!r.ok)return;CONV=r.hoi_thoai;const dau=LASTID===0;
    {const k=CONV.find(x=>x.c===ZSEL);if(k&&k.chua_doc&&$("#p-inbox").classList.contains("on")){k.chua_doc=0;api("POST","/api/zalo/doc",{c:ZSEL})}}
    (r.cap_nhat||[]).forEach(x=>{const m=MSG.find(y=>y.id===x.id||(y.nonce&&y.nonce===(x.ma||"").replace(/^out-/,"")));if(m){m.tt=x.tt;m.loi=x.loi}});
    const moi=[];
    for(const x of r.tin){LASTID=Math.max(LASTID,x.id);
      if(x.h==="DEN"){MSG.push(dong(x,"c"));if(x.id>r.da_xu_ly)moi.push(x)}
      else{const w=x.h==="DI_B"?"b":"a",m=MSG.find(y=>y.id===x.id||(y.nonce&&y.nonce===(x.ma||"").replace(/^out-/,"")));
        if(m){m.id=x.id;m.tt=x.tt;m.loi=x.loi}else mp.call(MSG,dong(x,w))}}
    if(!ZSEL&&CONV.length)ZSEL=CONV[0].c;
    for(const x of moi)await xuLy(x);
    if(r.tin.length||dau||moi.length){rMsg();rOrd();rOl();rKpi()}else rZl()}
  finally{BUSY=false}}

/* 4) Tích hợp: Zalo + AppSheet / Google Sheet */
const C=(id,l,t,ph)=>'<label class="mute">'+l+'</label><input id="'+id+'" '+(t==="password"?'type="password" ':"")+'autocomplete="off" placeholder="'+(ph||"")+'" style="width:100%">';
$("#p-hub").innerHTML='<h1>Tích hợp Zalo và AppSheet</h1><div class="grid"><div class="card" id="hz"><h3>Zalo Bot</h3><div id="hz-s" class="mute">Đang tải…</div>'
 +C("hz-t","Token của Bot (lấy ở bot.zaloplatforms.com). Để trống nếu không đổi","password")
 +C("hz-u","Địa chỉ web của bạn (bạn tự nhập), ví dụ https://tenban.pythonanywhere.com","text","https://")
 +'<p class="mute">Webhook sẽ là: <b id="hz-w">–</b></p><div class="row"><button class="b" id="hz-save">Lưu</button><button class="b alt" id="hz-test">Kiểm tra bot</button><button class="b alt" id="hz-set">Đặt webhook</button><button class="b alt" id="hz-del">Gỡ webhook</button><button class="b alt" id="hz-pull">Kéo tin thủ công</button></div><p id="hz-m" class="mute" role="status"></p></div>'
 +'<div class="card" id="ha"><h3>AppSheet / Google Sheet (chỉ đọc đơn hàng)</h3><label class="mute">Cách lấy đơn</label><select id="ha-n" style="width:100%"><option value="sheet">Google Sheet đã “Công bố lên web” dạng CSV (miễn phí, khuyên dùng)</option><option value="appsheet">API AppSheet (cần gói Enterprise của AppSheet)</option></select>'
 +'<div id="ha-sheet">'+C("ha-su","Link CSV của Google Sheet","text","https://docs.google.com/spreadsheets/d/e/.../pub?output=csv")+'</div><div id="ha-api" style="display:none">'+C("ha-id","App ID","text")+C("ha-b","Tên bảng (Table name)","text")+C("ha-k","API Key (để trống nếu không đổi)","password")+'</div>'
 +'<details style="margin-top:8px"><summary class="mute">Tên cột trong bảng của bạn</summary><div id="ha-c"></div></details><div class="row" style="margin-top:8px"><button class="b" id="ha-save">Lưu</button><button class="b alt" id="ha-sync">Đồng bộ ngay</button><label class="mute"><input type="checkbox" id="ha-auto"> Tự đồng bộ mỗi 5 phút khi trang đang mở</label></div><p id="ha-m" class="mute" role="status"></p><div class="tw"><table id="ha-l"></table></div></div></div>'
 +'<div class="card mute">Khóa và token chỉ lưu trên máy chủ, không bao giờ gửi ngược về trình duyệt. Web chỉ <b>đọc</b> đơn từ AppSheet/Google Sheet, không ghi ngược lại.</div>';
const COTN={cot_ma:"Mã đơn",cot_nguoi:"Người mua",cot_sdt:"Số điện thoại",cot_dia_chi:"Địa chỉ",cot_sku:"Mã SKU",cot_sl:"Số lượng"};
$("#ha-c").innerHTML=Object.entries(COTN).map(([k,l])=>C("hc-"+k,l+" (tên cột)","text")).join("");
const hm=(id,t)=>{$(id).textContent=t};
async function taiZalo(){const r=await api("GET","/api/zalo/cau-hinh");if(!r.ok)return;
  $("#hz-s").innerHTML="Token: <b>"+(r.co_token?"đã lưu "+esc(r.token_che):"chưa có")+"</b> · Webhook: <b>"+(r.dang_dat_webhook?"đang bật":"chưa đặt")+"</b>"+(r.ten_bot?" · Bot: <b>"+esc(r.ten_bot)+"</b>":"");
  $("#hz-u").value=r.base_url||(/^https:/.test(location.origin)?location.origin:"");$("#hz-w").textContent=r.webhook_url||((/^https:/.test(location.origin)?location.origin:"https://…")+"/webhook/zalo")}
$("#hz-u").oninput=()=>{const v=$("#hz-u").value.trim().replace(/\/+$/,"").replace(/\/webhook\/zalo$/,"");$("#hz-w").textContent=(v||"https://…")+"/webhook/zalo"};
const zAct=async(u,msg,body)=>{hm("#hz-m","Đang xử lý…");const r=await api("POST",u,body||{});hm("#hz-m",r.ok?msg(r):(r.loi||"Không thành công."));taiZalo();return r};
$("#hz-save").onclick=async()=>{const r=await zAct("/api/zalo/cau-hinh",()=>"Đã lưu.",{token:$("#hz-t").value,base_url:$("#hz-u").value});if(r.ok)$("#hz-t").value=""};
$("#hz-test").onclick=()=>zAct("/api/zalo/kiem-tra",r=>"Kết nối Zalo thành công. Bot: "+(r.ten||"(không rõ tên)"));
$("#hz-set").onclick=()=>zAct("/api/zalo/dat-webhook",r=>"Đã đặt webhook: "+r.webhook_url+". Hãy nhắn thử cho bot.");
$("#hz-del").onclick=()=>zAct("/api/zalo/go-webhook",()=>"Đã gỡ webhook.");
$("#hz-pull").onclick=()=>zAct("/api/zalo/keo-tin",r=>"Đã kéo về "+r.moi+" tin mới.");
const nhatKy=l=>{$("#ha-l").innerHTML="<tr><th>Lúc<th>Kết quả<th>Dòng<th>Đơn<th>Mới<th>Đổi<th>Trùng<th>Lỗi</tr>"+(l.length?l.map(x=>"<tr><td>"+esc(x.luc.slice(5,16))+"<td>"+(x.ket_qua==="OK"?"OK":'<b style="color:#b3261e">Lỗi</b> '+esc(x.chi_tiet||""))+"<td>"+x.so_ban_ghi+"<td>"+x.so_don+"<td>"+x.so_moi+"<td>"+x.so_cap_nhat+"<td>"+x.so_trung+"<td>"+x.so_loi+"</tr>").join(""):'<tr><td colspan="8" class="mute">Chưa đồng bộ lần nào.</tr>')};
function hienNguon(){const a=$("#ha-n").value==="appsheet";$("#ha-api").style.display=a?"":"none";$("#ha-sheet").style.display=a?"none":""}
$("#ha-n").onchange=hienNguon;
async function taiAS(){const r=await api("GET","/api/appsheet/cau-hinh");if(!r.ok)return;$("#ha-n").value=r.nguon;$("#ha-su").value=r.sheet_url||"";$("#ha-id").value=r.app_id||"";$("#ha-b").value=r.bang||"";
  $("#ha-k").placeholder=r.co_key?"đã lưu "+r.key_che:"";Object.keys(COTN).forEach(k=>$("#hc-"+k).value=r.cot[k]||"");hienNguon();nhatKy(r.nhat_ky)}
$("#ha-save").onclick=async()=>{const cot={};Object.keys(COTN).forEach(k=>cot[k]=$("#hc-"+k).value);
  const r=await api("POST","/api/appsheet/cau-hinh",{nguon:$("#ha-n").value,sheet_url:$("#ha-su").value,app_id:$("#ha-id").value,bang:$("#ha-b").value,key:$("#ha-k").value,cot});
  hm("#ha-m",r.ok?"Đã lưu.":(r.loi||"Không lưu được."));if(r.ok){$("#ha-k").value="";taiAS()}};
/* đưa đơn từ AppSheet vào danh sách đơn (mỗi mã chỉ nhập một lần) */
function gopDon(ds){let moi=0,sku=0,co=0;ds.forEach(o=>{const c="AS-"+o.ma;if(ORD.some(x=>x.c===c)){co++;return}
  const it={};Object.entries(o.it).forEach(([k,v])=>{if(P.some(p=>p[0]===k))it[k]=v});
  if(!Object.keys(it).length||Object.keys(it).length<Object.keys(o.it).length){sku++;return}
  ORD.push({c,who:o.nguoi||"Khách AppSheet",ph:o.sdt||"",ad:o.dia_chi||"",src:"AppSheet",st:"Chờ khách xác nhận",it,d:today(),h:hhmm()});moi++});
  if(moi){rOrd();rOl();rKpi()}return{moi,sku,co}}
async function dongBo(){hm("#ha-m","Đang đồng bộ…");const r=await api("POST","/api/appsheet/dong-bo");
  if(!r.ok){hm("#ha-m",r.loi||"Đồng bộ không thành công.");taiAS();return}
  const g=gopDon(r.don);hm("#ha-m","Đọc "+r.so_ban_ghi+" dòng, "+r.so_don+" đơn. Đơn mới vào web: "+g.moi+(g.sku?" · bỏ qua "+g.sku+" đơn có mã SKU lạ":"")+(r.loi?" · "+r.loi+" dòng lỗi định dạng":"")+".");taiAS()}
$("#ha-sync").onclick=dongBo;
let AUTO=false;try{AUTO=localStorage.getItem("sw_as_auto")==="1"}catch(e){}$("#ha-auto").checked=AUTO;
$("#ha-auto").onchange=()=>{AUTO=$("#ha-auto").checked;try{localStorage.setItem("sw_as_auto",AUTO?"1":"0")}catch(e){}};
setInterval(()=>{if(AUTO)dongBo()},300000);

/* 5) khởi động */
(async function(){
  const s=await api("GET","/api/trang-thai");if(s.ok&&s.s){nap(s.s)}LAST=snap();
  await taiPicker();taiZalo();taiAS();veLai();bn.textContent="Đã nạp dữ liệu";
  await hoi();setInterval(hoi,3000)})();
})();
