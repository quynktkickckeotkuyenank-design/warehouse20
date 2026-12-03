/* ---------- In phiếu ---------- */
function phieuHTML(p,l){const N=l==="N",tong=p.lines.reduce((a,x)=>a+x.q,0),r=p.ref;
  return`<p style="margin:0"><b>SMART WAREHOUSE</b></p><h1>PHIẾU ${N?"NHẬP":"XUẤT"} KHO</h1><p style="text-align:center;margin:0 0 12px">Số: <b>${p.code}</b> · Lập lúc ${p.t.slice(11)} ngày ${ngay(p.t.slice(0,10))}</p>`
  +(N?`<p>Nhà cung cấp: <b>${esc(p.sup||"……………………………")}</b> · Ngày nhập: ${ngay(p.d)}</p>`:`<p>${r?`Theo đơn: <b>${esc(r.c)}</b> · Người mua: ${esc(r.who)}${r.ph?" · SĐT "+esc(r.ph):""}${r.ad?" · Địa chỉ: "+esc(r.ad):""}`:"Xuất lẻ (không theo đơn)"}<br>Cách xuất: nhập trước, xuất trước (FIFO)</p>`)
  +`<table><tr><th>STT<th>Mã SKU<th>Tên sản phẩm<th>ĐVT<th>Số lượng<th>${N?"Mã lô mới":"Lấy từ lô (ngày nhập)"}<th>Vị trí kệ</tr>`
  +p.lines.map((x,i)=>`<tr><td>${i+1}<td>${x.s}<td>${esc(name(x.s))}<td>${unit(x.s)}<td><b>${x.q}</b><td>${N?p.code+"-"+x.s:x.al.map(a=>esc(a.id)+" × "+a.t+" ("+ngay(a.d)+")").join("<br>")}<td>${loc(x.s)}</tr>`).join("")
  +`<tr><td colspan="4"><b>Tổng cộng</b><td><b>${tong}</b><td colspan="2"></tr></table>`
  +`<table class="ky" style="margin-top:30px;width:100%"><tr><td>Người lập phiếu<td>Thủ kho<td>${N?"Người giao hàng":"Người nhận hàng"}</tr><tr><td style="padding-top:60px"><i>(Ký, ghi rõ họ tên)</i><td style="padding-top:60px"><i>(Ký, ghi rõ họ tên)</i><td style="padding-top:60px"><i>(Ký, ghi rõ họ tên)</i></tr></table>`}
function inPhieu(l,code){const p=(l==="N"?PNS:PXS).find(x=>x.code===code);if(!p)return;$("#pa").innerHTML=phieuHTML(p,l);window.print()}
function rPh(){[["N","in"],["X","out"]].forEach(([l,id])=>{const a=l==="N"?PNS:PXS;
  $("#ph-"+id).innerHTML="<h3>Phiếu đã lập</h3>"+(a.length?"<table><tr><th>Số phiếu<th>Lúc<th>"+(l==="N"?"Nhà cung cấp":"Theo đơn")+"<th>Nội dung<th></tr>"+a.slice().reverse().map(p=>`<tr><td><b>${p.code}</b><td>${ngay(p.t.slice(0,10))} ${p.t.slice(11)}<td>${esc(l==="N"?(p.sup||"–"):(p.ref?p.ref.c+" – "+p.ref.who:"Xuất lẻ"))}<td>${p.lines.map(x=>x.s+" ×"+x.q).join(", ")}<td><button class="b alt" onclick="inPhieu('${l}','${p.code}')">In lại</button></tr>`).join("")+"</table>":'<p class="mute">Chưa có phiếu nào. Sau khi xác nhận sẽ có nút In phiếu.</p>')})}

