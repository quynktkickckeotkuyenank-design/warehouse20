/* ---------- Lịch sử Zalo: mỗi khách một hồ sơ (tin nhắn, đơn đã mua, thông tin giao hàng) ----------
   Sửa hồ sơ thì có thể cập nhật luôn các đơn chưa hoàn thành; sửa đơn thì hồ sơ khách cũng đổi theo (xử lý ở máy chủ). */
const HS={list:[],sel:"",d:null,q:"",dirty:false,busy:false};
const hsNm=k=>{const p=P.find(x=>x[0]===k);return p?p[1]:k};
const hsDt=t=>new Date(t*1000).toLocaleString("vi-VN",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const hsDay=t=>new Date(t*1000).toLocaleDateString("vi-VN",{weekday:"long",day:"2-digit",month:"2-digit",year:"numeric"});
const hsItems=it=>Object.entries(it||{}).map(([k,v])=>esc(hsNm(k))+" <b>×"+v+"</b>").join("<br>");
const hsOn=()=>{const e=$("#p-hist");return !!e&&e.classList.contains("on")};

async function hsLoad(){
  const el=$("#hs");if(!el)return;
  if(HS.busy)return;HS.busy=true;
  try{
    if(!API.authed||ST_MODE!=="server"){el.innerHTML='<div class="card"><h3>Chưa có dữ liệu Zalo</h3><p class="mute">Lịch sử khách Zalo lưu trên máy chủ. Hãy mở web qua máy chủ, đăng nhập và cấu hình Zalo ở mục Tích hợp.</p></div>';return}
    const r=await api("/api/zl/customers");if(!r.ok){el.innerHTML='<div class="card">'+esc(r.error||"Không tải được danh sách khách.")+"</div>";return}
    HS.list=r.customers;if(!HS.sel||!HS.list.some(c=>c.chat_id===HS.sel))HS.sel=HS.list.length?HS.list[0].chat_id:"";
    if(HS.sel){const d=await api("/api/zl/customer/"+encodeURIComponent(HS.sel));HS.d=d.ok?d:null}else HS.d=null;
    hsRender()
  }finally{HS.busy=false}
}
async function hsPick(id){HS.sel=id;HS.dirty=false;HS.d=null;hsRender(true);const d=await api("/api/zl/customer/"+encodeURIComponent(id));if(HS.sel===id){HS.d=d.ok?d:null;hsRender(true)}}

function hsRender(force){
  const el=$("#hs");if(!el)return;
  if(!el.firstChild||force||!$("#hs-r")){el.innerHTML='<div class="hs"><div class="card hs-l"><input id="hs-q" placeholder="Tìm tên, SĐT hoặc tin nhắn" style="width:100%;margin-bottom:8px"><div id="hs-list"></div></div><div id="hs-r"></div></div>';
    $("#hs-q").value=HS.q;$("#hs-q").oninput=e=>{HS.q=e.target.value;hsList()}}
  hsList();
  const r=$("#hs-r"),d=HS.d;
  if(!HS.list.length){r.innerHTML='<div class="card"><p class="mute">Chưa có khách nào nhắn Zalo.</p></div>';return}
  if(!d){r.innerHTML='<div class="card"><p class="mute">Đang tải...</p></div>';return}
  const keep=document.activeElement&&document.activeElement.closest&&document.activeElement.closest("#hs-prof"),first=!$("#hs-prof");
  if(first||force)r.innerHTML='<div id="hs-prof"></div><div id="hs-sum"></div><div class="hs-2"><div id="hs-ord"></div><div id="hs-msg"></div></div>';
  if(first||force||(!HS.dirty&&!keep))hsProf();      /* đang gõ dở thì không vẽ lại ô nhập */
  hsSum();hsOrd();hsMsg()
}
function hsList(){
  const q=norm(HS.q||""),L=HS.list.filter(c=>!q||norm((c.cname||"")+" "+(c.name||"")+" "+(c.phone||"")+" "+(c.last_text||"")).includes(q));
  $("#hs-list").innerHTML=L.length?L.map(c=>'<button class="cu'+(c.chat_id===HS.sel?" on":"")+'" data-hs="pick:'+esc(c.chat_id)+'"><b>'+esc(c.cname||c.chat_id)+'</b> <span class="mute">'+esc(c.phone||"")+'</span><div class="sn">'+c.n_orders+" đơn · "+c.n_msgs+" tin · "+hsDt(c.updated)+'</div><div class="sn">'+esc(c.last_text||"Chưa có tin nhắn")+"</div></button>").join(""):'<p class="mute">Không tìm thấy khách.</p>'
}
function hsProf(){
  const d=HS.d,p=d.profile,open=d.orders.filter(o=>o.status==="Chờ quản lý duyệt"||o.status==="Đã xác nhận");
  $("#hs-prof").innerHTML='<div class="card"><div class="row" style="justify-content:space-between"><h3>Hồ sơ khách</h3><span class="mute">'+(p.updated_by?"Sửa bởi "+esc(p.updated_by)+" · "+hsDt(p.updated):"Tự lấy từ đơn của khách")+"</span></div>"
   +'<div class="hs-f"><div><label>Tên người mua</label><input id="hs-n" value="'+esc(p.name)+'" maxlength="80"></div><div><label>Số điện thoại</label><input id="hs-p" value="'+esc(p.phone)+'" maxlength="30" inputmode="tel"></div><div style="grid-column:1/-1"><label>Địa chỉ giao hàng</label><input id="hs-a" value="'+esc(p.addr)+'" maxlength="200"></div><div style="grid-column:1/-1"><label>Ghi chú về khách (chỉ nhân viên thấy)</label><textarea id="hs-t" rows="2" maxlength="500">'+esc(p.note)+"</textarea></div></div>"
   +'<label class="row" style="margin-top:10px"><input type="checkbox" id="hs-s" '+(open.length?"checked":"disabled")+"> Cập nhật luôn "+open.length+" đơn chưa hoàn thành"+(open.length?" ("+open.map(o=>o.code).join(", ")+")":"")+" và bản nháp của bot</label>"
   +'<div class="row" style="margin-top:8px"><button class="b" data-hs="save">Lưu hồ sơ</button><button class="b alt" data-hs="inbox">Mở hộp thư để nhắn khách</button><span class="mute" id="hs-m"></span></div>'
   +'<p class="mute" style="margin-bottom:0">Đơn đã hoàn thành giữ nguyên thông tin lúc giao. Đơn nào cần đổi riêng thì bấm Sửa ở bảng đơn bên dưới; sửa đơn xong hồ sơ khách cũng cập nhật theo.</p></div>';
  $("#hs-prof").oninput=()=>{HS.dirty=true}
}
function hsSum(){
  const d=HS.d,os=d.orders.filter(o=>o.status!=="Đã từ chối"),agg={};let sl=0;
  os.forEach(o=>Object.entries(o.items).forEach(([k,v])=>{agg[k]=(agg[k]||0)+v;sl+=v}));
  const top=Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,12),inN=d.log.filter(l=>l.dir==="in").length,doing=d.orders.filter(o=>o.status==="Chờ quản lý duyệt"||o.status==="Đã xác nhận").length;
  $("#hs-sum").innerHTML='<div class="hs-g">'+stat(d.orders.length,"Tổng số đơn","Kể cả đơn đã từ chối","pk")+stat(doing,"Đang xử lý","Chờ duyệt hoặc chờ lấy hàng","le")+stat(d.orders.filter(o=>o.status==="Đã hoàn thành").length,"Đã hoàn thành","Đã xuất kho","mi")+stat(sl,"Sản phẩm đã đặt","Không tính đơn bị từ chối","li")+stat(inN,"Tin khách nhắn","Trong 90 ngày gần đây","li")+"</div>"
   +(top.length?'<div class="card"><h3>Khách hay mua</h3><div>'+top.map(([k,v])=>'<span class="chip info">'+esc(hsNm(k))+" ×"+v+"</span>").join("")+"</div></div>":"")
}
function hsOrd(){
  const d=HS.d,p=d.profile,diff=(a,b)=>(a||"")!==(b||"");
  $("#hs-ord").innerHTML='<div class="card tw"><h3>Đơn đã mua</h3>'+(d.orders.length?'<table><tr><th>Đơn<th>Sản phẩm<th>Giao đến<th></tr>'+d.orders.map(o=>{
    const odd=o.status!=="Đã hoàn thành"&&o.status!=="Đã từ chối"&&(diff(o.who,p.name)||diff(o.phone,p.phone)||diff(o.addr,p.addr)),k=ORD.findIndex(x=>x.c===o.code);
    return"<tr><td><b>"+o.code+'</b><div class="mute">'+hsDt(o.created)+'</div><span class="chip '+stCls(o.status)+'">'+esc(o.status)+"</span><td>"+hsItems(o.items)+"<td>"+esc(o.who||"–")+'<div class="mute">'+esc(o.phone||"")+"</div><div class=\"mute\">"+esc(o.addr||"")+"</div>"+(odd?'<div class="diff">Khác hồ sơ khách</div>':"")
     +"<td>"+(o.status!=="Đã từ chối"?'<button class="b alt" data-hs="edit:'+o.code+'">Sửa đơn</button>':"")+"</tr>"}).join("")+"</table>":'<p class="mute">Khách chưa có đơn nào.</p>')+"</div>"
}
function hsMsg(){
  const d=HS.d,ev=[];
  d.log.forEach(l=>ev.push({t:l.ts,l}));d.orders.forEach(o=>ev.push({t:o.created,o}));ev.sort((a,b)=>a.t-b.t);
  let day="",h="";const nm=d.profile.name||d.conv.name||"Khách";
  ev.forEach(e=>{const dy=hsDay(e.t);if(dy!==day){day=dy;h+='<div class="dsep">'+dy+"</div>"}
    if(e.o){h+='<div class="evt">'+hsDt(e.t).slice(-5)+" · Tạo đơn "+e.o.code+" ("+Object.entries(e.o.items).map(([k,v])=>esc(hsNm(k))+" ×"+v).join(", ")+")</div>";return}
    const l=e.l;h+='<div class="msg '+(l.dir==="in"?"c":l.dir==="bot"?"b":"a")+'"><div class="mute">'+esc((l.dir==="in"?nm:l.dir==="bot"?"Bot":l.by||"Nhân viên")+" · "+hsDt(l.ts).slice(-5)+(l.ok?"":" · gửi Zalo thất bại"))+"</div>"+esc(l.text)+"</div>"});
  const box=$("#hs-msg"),old=box.querySelector(".hs-m"),atEnd=!old||old.scrollHeight-old.scrollTop-old.clientHeight<40,top=old?old.scrollTop:0;
  box.innerHTML='<div class="card"><h3>Tin nhắn và đơn theo thời gian</h3><div class="hs-m">'+(h||'<p class="mute">Chưa có tin nhắn.</p>')+"</div></div>";
  const m=box.querySelector(".hs-m");m.scrollTop=atEnd?1e6:top
}
async function hsSave(b){
  const id=HS.sel,m=t=>say("hs-m",t);if(!id)return;
  b.disabled=true;
  const r=await api("/api/zl/customer/"+encodeURIComponent(id)+"/edit",{name:$("#hs-n").value,phone:$("#hs-p").value,addr:$("#hs-a").value,note:$("#hs-t").value,sync:!!($("#hs-s")&&$("#hs-s").checked)});
  b.disabled=false;
  if(!r.ok)return m(r.error||"Chưa lưu được hồ sơ.");
  HS.dirty=false;try{for(let i=0;i<30&&LV.busy;i++)await new Promise(x=>setTimeout(x,100));await lvPoll()}catch(e){}   /* đợi lượt kéo đang chạy (nếu có) rồi kéo đơn mới từ máy chủ về bảng Đơn hàng và lộ trình ngay */
  await hsLoad();hsRender(true);say("hs-m",r.changed&&r.changed.length?"Đã lưu và cập nhật đơn "+r.changed.join(", ")+".":"Đã lưu hồ sơ.")
}
document.addEventListener("click",async e=>{
  const b=e.target.closest&&e.target.closest("[data-hs]");if(!b)return;const a=b.dataset.hs;
  if(a.startsWith("pick:"))hsPick(a.slice(5));
  else if(a==="save")hsSave(b);
  else if(a==="inbox"){LV.sel=HS.sel;$$("aside button").find(x=>x.dataset.p==="inbox").click();rLive()}
  else if(a.startsWith("open:")){HS.sel=a.slice(5);HS.dirty=false;$$("aside button").find(x=>x.dataset.p==="hist").click()}
  else if(a.startsWith("edit:")){const k=ORD.findIndex(x=>x.c===a.slice(5));
    if(k<0){say("hs-m","Đơn này chưa về bảng Đơn hàng, đợi vài giây rồi bấm lại.");try{await lvPoll()}catch(x){}return}
    suaDon(k)}
});
/* làm mới nhẹ khi đang xem trang này (không ghi đè ô đang gõ) */
setInterval(()=>{if(hsOn()&&BOOTED&&!EDBUSY&&!(EDIT))hsLoad()},5000);
