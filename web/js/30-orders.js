/* ---------- Đơn hàng ---------- */
/* Giữ hàng: đơn "Đã xác nhận" chưa xuất kho giữ lại số lượng của nó; tồn khả dụng = tồn thực tế - đang giữ */
const rsvd=k=>ORD.filter(o=>o.st==="Đã xác nhận").reduce((a,o)=>a+(o.it[k]||0),0),avail=k=>tot(k)-rsvd(k);
const nextCode=()=>"DH"+String(1+Math.max(0,...ORD.filter(o=>/^DH\d+$/.test(o.c)).map(o=>+o.c.slice(2)))).padStart(3,"0");
const stCls=s=>({"Chờ thông tin giao hàng":"warn","Chờ khách xác nhận":"warn","Chờ quản lý duyệt":"warn","Đã xác nhận":"info","Đã hoàn thành":"ok","Đã từ chối":"bad"}[s]||"neu");
const zlCall=(o,act)=>o.sid?api("/api/zl/orders/"+o.sid+"/"+act,{}):Promise.resolve({ok:true});
async function duyetDon(i){const o=ORD[i],say=t=>{$("#om").textContent=t};
  if(!o||o.st!=="Chờ quản lý duyệt")return;if(ROLE!=="manager")return say("Chỉ quản lý mới duyệt đơn.");
  const bad=Object.entries(o.it).filter(([k,v])=>v>avail(k));
  if(bad.length)return say("Không đủ hàng để giữ cho "+o.c+": "+bad.map(([k,v])=>k+" (cần "+v+", còn "+avail(k)+")").join(", ")+".");
  const r=await zlCall(o,"approve");if(!r.ok)return say(r.error||"Không duyệt được đơn.");
  o.st="Đã xác nhận";say("Đã duyệt "+o.c+" và giữ hàng."+(o.sid?(r.sent?" Đã gửi tin xác nhận cho khách.":" Chưa gửi được tin xác nhận, hãy nhắn lại cho khách."):""));rOrd();rOl();autoRoute()}
async function tuChoiDon(i){const o=ORD[i];if(!o||o.st!=="Chờ quản lý duyệt"||ROLE!=="manager")return;
  const r=await zlCall(o,"reject");if(!r.ok)return $("#om").textContent=r.error||"Không từ chối được.";
  o.st="Đã từ chối";$("#om").textContent="Đã từ chối "+o.c+(o.sid?(r.sent?". Đã báo khách.":". Chưa báo được cho khách, hãy liên hệ khách."):".");rOrd();rOl()}
function xuatDon(i){const o=ORD[i];if(!o||o.st!=="Đã xác nhận")return;
  for(const[k,v]of Object.entries(o.it))if(v>tot(k)){$("#om").textContent="Không xuất được "+o.c+": "+k+" chỉ còn "+tot(k)+".";return}
  const p=xuatPhieu(o.it,o);o.st="Đã hoàn thành";o.dn=today()+" "+hhmm();o.px=p.code;zlCall(o,"done");
  $("#om").innerHTML=`Đã xuất kho ${esc(o.c)} theo FIFO, phiếu <b>${p.code}</b>. <button class="b alt" onclick="inPhieu('X','${p.code}')">In phiếu xuất</button>`;
  $("#fm-out").innerHTML=xuatKq(p);rOrd();rStock();rKpi();rOl();rPh()}
function rQx(){const c=ORD.map((o,i)=>[o,i]).filter(x=>x[0].st==="Đã xác nhận");
  $("#qx").innerHTML="<b>Xuất nhanh theo đơn</b> <span class='mute'>(1 lần bấm: tự lấy theo FIFO và lập phiếu)</span>"+(c.length?'<div class="tw"><table><tr><th>Mã<th>Người mua<th>Sản phẩm<th></tr>'+c.map(([o,i])=>"<tr><td>"+o.c+"<td>"+esc(o.who)+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+'<td><button class="b alt" data-q="'+i+'">Xuất đơn này</button></tr>').join("")+"</table></div>":'<p class="mute">Chưa có đơn nào đã xác nhận đang chờ xuất.</p>');
  $$("[data-q]").forEach(b=>b.onclick=()=>xuatDon(+b.dataset.q))}
function rOrd(){
  $("#ot").innerHTML="<tr><th>Mã<th>Nguồn<th>Lúc nhận<th>Người mua<th>Sản phẩm<th>Trạng thái<th>Người nhập / duyệt<th></tr>"+ORD.map((o,i)=>"<tr><td>"+o.c+"<td>"+(o.src||"Website")+"<td>"+(o.h?ngay(o.d).slice(0,5)+" "+o.h:"–")+"<td>"+esc(o.who)+(o.ph?'<div class="mute">'+esc(o.ph)+"</div>":"")+(o.ad?'<div class="mute">'+esc(o.ad)+"</div>":"")+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+'<td><span class="chip '+stCls(o.st)+'">'+o.st+"</span>"+(o.px?'<div class="mute">Phiếu '+o.px+"</div>":"")+'<td class="mute">'+(o.sid?"Nhập: Bot Zalo":"Nhập: "+WHOB(o.by))+(o.ap?"<br>Duyệt: "+esc(o.ap):"")+(o.ed?"<br>Sửa: "+edWho(o.ed):"")+"<td>"+(o.st==="Chờ quản lý duyệt"?(ROLE==="manager"?'<button class="b alt" data-a="'+i+'">Duyệt đơn</button> <button class="b alt" data-x="'+i+'">Từ chối</button>':'<span class="mute">Chờ quản lý</span>'):o.st==="Đã xác nhận"?'<button class="b alt" data-r="'+i+'">Lộ trình</button> <button class="b alt" data-o="'+i+'">Xuất kho FIFO</button>':o.px?'<button class="b alt" onclick="inPhieu(\'X\',\''+o.px+'\')">In phiếu</button>':"")+(o.st!=="Đã từ chối"?' <button class="b alt" data-e="'+i+'">Sửa</button>':"")+"</tr>").join("");
  $$("[data-a]").forEach(b=>b.onclick=()=>duyetDon(+b.dataset.a));
  $$("[data-x]").forEach(b=>b.onclick=()=>tuChoiDon(+b.dataset.x));
  $$("[data-r]").forEach(b=>b.onclick=()=>goRoute(null,[ORD[+b.dataset.r].c]));
  $$("[data-o]").forEach(b=>b.onclick=()=>xuatDon(+b.dataset.o));
  $$("[data-e]").forEach(b=>b.onclick=()=>suaDon(+b.dataset.e));
  rQx();rZk();
}
function rOl(){const c=ORD.filter(o=>o.st==="Đã xác nhận"),off=new Set($$("#ol input:not(:checked)").map(i=>i.value));
  $("#ol").innerHTML=c.length?'<table><tr><th><th>Mã<th>Người mua<th>Giao đến<th>Sản phẩm</tr>'+c.map(o=>'<tr><td><input type="checkbox" '+(off.has(o.c)?"":"checked")+' value="'+o.c+'" aria-label="Chọn '+o.c+'"><td>'+o.c+"<td>"+esc(o.who)+"<td>"+esc([o.ph,o.ad].filter(Boolean).join(" · ")||"–")+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+"</tr>").join("")+"</table>":'<span class="mute">Chưa có đơn nào chờ lấy.</span>';
  $("#gh").textContent=c.length>=3?"Có "+c.length+" đơn đủ điều kiện gom thành một đợt lấy hàng.":""}
function saveOrd(duyet){const who=$("#ob-who").value.trim(),{m,bad}=lines("ord"),ks=Object.keys(m),say=t=>{$("#om").textContent=t};
  if(!who)return say("Vui lòng nhập tên người mua.");
  if(bad||!ks.length)return say("Đơn cần ít nhất một mặt hàng; mỗi dòng phải chọn đúng sản phẩm và số lượng là số nguyên lớn hơn 0.");
  const short=ks.filter(k=>m[k]>avail(k));if(short.length)return say("Không đủ hàng: "+short.map(k=>k+" (còn "+avail(k)+")").join(", ")+".");
  if(duyet&&ROLE!=="manager")return say("Chỉ quản lý mới duyệt đơn. Bấm Lưu đơn nháp để quản lý duyệt sau.");
  const c=nextCode();ORD.push({c,who,ph:$("#ob-ph").value.trim(),ad:$("#ob-ad").value.trim(),src:"Website",by:ME(),st:duyet?"Đã xác nhận":"Chờ quản lý duyệt",it:m,d:today(),h:hhmm()});
  ["#ob-who","#ob-ph","#ob-ad"].forEach(i=>$(i).value="");reset("ord");
  say(duyet?"Đã lưu và duyệt đơn "+c+" của "+who+". Đơn đã sẵn sàng lấy hàng.":"Đã lưu đơn "+c+" của "+who+". Bấm Duyệt đơn để chuyển sang lấy hàng.");
  rOrd();rOl();rKpi();if(duyet)autoRoute()}
$("#ok-ord").onclick=()=>saveOrd(false);$("#ok-ord2").onclick=()=>saveOrd(true);
