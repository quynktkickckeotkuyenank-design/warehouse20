/* ---------- Đơn hàng ---------- */
function xuatDon(i){const o=ORD[i];if(!o||o.st!=="Đã xác nhận")return;
  for(const[k,v]of Object.entries(o.it))if(v>tot(k)){$("#om").textContent="Không xuất được "+o.c+": "+k+" chỉ còn "+tot(k)+".";return}
  const p=xuatPhieu(o.it,o);o.st="Đã hoàn thành";o.px=p.code;o.xl=today()+" "+hhmm();
  $("#om").innerHTML=`Đã xuất kho ${esc(o.c)} theo FIFO, phiếu <b>${p.code}</b>. <button class="b alt" onclick="inPhieu('X','${p.code}')">In phiếu xuất</button>`;
  $("#fm-out").innerHTML=xuatKq(p);rOrd();rStock();rKpi();rOl();rPh()}
function rQx(){const c=ORD.map((o,i)=>[o,i]).filter(x=>x[0].st==="Đã xác nhận");
  $("#qx").innerHTML="<b>Xuất nhanh theo đơn</b> <span class='mute'>(1 lần bấm: tự lấy theo FIFO và lập phiếu)</span>"+(c.length?'<div class="tw"><table><tr><th>Mã<th>Người mua<th>Sản phẩm<th></tr>'+c.map(([o,i])=>"<tr><td>"+o.c+"<td>"+esc(o.who)+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+'<td><button class="b alt" data-q="'+i+'">Xuất đơn này</button></tr>').join("")+"</table></div>":'<p class="mute">Chưa có đơn nào đã xác nhận đang chờ xuất.</p>');
  $$("[data-q]").forEach(b=>b.onclick=()=>xuatDon(+b.dataset.q))}
function rOrd(){
  $("#ot").innerHTML="<tr><th>Mã<th>Nguồn<th>Lúc nhận<th>Người mua<th>Sản phẩm<th>Trạng thái<th></tr>"+ORD.map((o,i)=>"<tr><td>"+o.c+"<td>"+(o.src||"Website")+"<td>"+(o.h?ngay(o.d).slice(0,5)+" "+o.h:"–")+"<td>"+esc(o.who)+(o.ph?'<div class="mute">'+esc(o.ph)+"</div>":"")+(o.ad?'<div class="mute">'+esc(o.ad)+"</div>":"")+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+'<div class="mute">'+fkg(Object.entries(o.it).reduce((a,[k,v])=>a+kgOf(k,v),0))+'</div><td><span class="chip" style="background:var(--le)">'+o.st+"</span>"+(o.px?'<div class="mute">Phiếu '+o.px+"</div>":"")+"<td>"+(o.st==="Chờ khách xác nhận"?'<button class="b alt" data-a="'+i+'">Duyệt đơn</button>':o.st==="Đã xác nhận"?'<button class="b alt" data-r="'+i+'">Lộ trình</button> <button class="b alt" data-o="'+i+'">Xuất kho FIFO</button>':o.px?'<button class="b alt" onclick="inPhieu(\'X\',\''+o.px+'\')">In phiếu</button>':"")+"</tr>").join("");
  $$("[data-a]").forEach(b=>b.onclick=()=>{ORD[+b.dataset.a].st="Đã xác nhận";$("#om").textContent="Đã duyệt đơn, đơn đã sẵn sàng để lấy hàng.";rOrd();rOl();autoRoute()});
  $$("[data-r]").forEach(b=>b.onclick=()=>goRoute(null,[ORD[+b.dataset.r].c]));
  $$("[data-o]").forEach(b=>b.onclick=()=>xuatDon(+b.dataset.o));
  rQx();rZk();
}
function rOl(){const c=ORD.filter(o=>o.st==="Đã xác nhận"),off=new Set($$("#ol input:not(:checked)").map(i=>i.value));
  $("#ol").innerHTML=c.length?'<table><tr><th><th>Mã<th>Người mua<th>Giao đến<th>Sản phẩm</tr>'+c.map(o=>'<tr><td><input type="checkbox" '+(off.has(o.c)?"":"checked")+' value="'+o.c+'" aria-label="Chọn '+o.c+'"><td>'+o.c+"<td>"+esc(o.who)+"<td>"+esc([o.ph,o.ad].filter(Boolean).join(" · ")||"–")+"<td>"+Object.entries(o.it).map(([k,v])=>k+" ×"+v).join(", ")+"</tr>").join("")+"</table>":'<span class="mute">Chưa có đơn nào chờ lấy.</span>';
  $("#gh").textContent=c.length>=3?"Có "+c.length+" đơn đủ điều kiện gom thành một đợt lấy hàng.":""}
function saveOrd(duyet){const who=$("#ob-who").value.trim(),{m,bad}=lines("ord"),ks=Object.keys(m),say=t=>{$("#om").textContent=t};
  if(!who)return say("Vui lòng nhập tên người mua.");
  if(bad||!ks.length)return say("Đơn cần ít nhất một mặt hàng; mỗi dòng phải chọn đúng sản phẩm và số lượng là số nguyên lớn hơn 0.");
  const short=ks.filter(k=>m[k]>tot(k));if(short.length)return say("Không đủ hàng: "+short.map(k=>k+" (còn "+tot(k)+")").join(", ")+".");
  const c="DH"+String(ORD.length+1).padStart(3,"0");ORD.push({c,who,ph:$("#ob-ph").value.trim(),ad:$("#ob-ad").value.trim(),src:"Website",st:duyet?"Đã xác nhận":"Chờ khách xác nhận",it:m,d:today(),h:hhmm()});
  ["#ob-who","#ob-ph","#ob-ad"].forEach(i=>$(i).value="");reset("ord");
  say(duyet?"Đã lưu và duyệt đơn "+c+" của "+who+". Đơn đã sẵn sàng lấy hàng.":"Đã lưu đơn "+c+" của "+who+". Bấm Duyệt đơn để chuyển sang lấy hàng.");
  rOrd();rOl();rKpi();if(duyet)autoRoute()}
$("#ok-ord").onclick=()=>saveOrd(false);$("#ok-ord2").onclick=()=>saveOrd(true);

