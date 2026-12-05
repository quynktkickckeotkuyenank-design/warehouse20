/* ---------- Sửa đơn hàng, phiếu nhập, phiếu xuất ----------
   Mọi thay đổi đều kiểm tra tồn kho trước; sai ở bước nào thì hoàn lại như cũ (không để kho nửa vời).
   Lưu xong gọi stSave() để ghi ngay lên máy chủ (hoặc trình duyệt khi chạy cục bộ). */
let EDIT=null,EDBUSY=false;
const edBak=()=>JSON.stringify({ORD,LOT,PNS,PXS});
const edUndo=j=>{const b=JSON.parse(j);ORD.splice(0,ORD.length,...b.ORD);Object.keys(LOT).forEach(k=>delete LOT[k]);Object.assign(LOT,b.LOT);PNS.splice(0,PNS.length,...b.PNS);PXS.splice(0,PXS.length,...b.PXS)};
const edMark=()=>({u:ME().u,r:ME().r,t:today()+" "+hhmm()});
const edWho=e=>e&&e.u?WHOB(e)+(e.t?" · "+ngay(e.t.slice(0,10))+" "+e.t.slice(11):""):"";
const edSig=m=>Object.keys(m).sort().map(k=>k+":"+m[k]).join();
const edLack=ss=>[...new Set(ss)].filter(s=>LOT[s]&&tot(s)<rsvd(s));
const edLackTxt=ss=>"Không sửa được: "+ss.map(s=>s+" chỉ còn "+tot(s)+" sau khi sửa, trong khi đang giữ "+rsvd(s)+" cho đơn đã xác nhận").join("; ")+".";

function edOpen(o){EDIT=o;$("#ed-t").textContent=o.title;$("#ed-top").innerHTML=o.top;$("#ed-note").innerHTML=o.note||"";$("#ed-m").textContent="";
  (o.f||[]).forEach((v,i)=>{const e=$("#ed-f"+(i+1));if(e)e.value=v});
  reset("ed");Object.entries(o.m).forEach(([s,q])=>{const r=addRow("ed",s);r.querySelector(".qt").value=q});
  $("#edm").classList.add("on");const f=$("#ed-f1");if(f)f.focus()}
function edClose(){$("#edm").classList.remove("on");EDIT=null}
$("#ed-no").onclick=edClose;
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&EDIT)edClose()});
$("#ed-ok").onclick=async()=>{if(!EDIT)return;const b=$("#ed-ok");b.disabled=true;EDBUSY=true;
  try{const e=await EDIT.save();if(e)$("#ed-m").textContent=e;else edClose()}
  catch(x){console.error(x);$("#ed-m").textContent="Có lỗi khi lưu: "+(x&&x.message||x)+". Hãy tải lại trang để kiểm tra dữ liệu."}
  finally{b.disabled=false;EDBUSY=false}};

/* Gửi thông tin đơn Zalo mới lên máy chủ (đơn nhập tay thì bỏ qua) */
const edServer=(o,m)=>o&&o.sid?api("/api/zl/orders/"+o.sid+"/edit",{who:o.who,phone:o.ph||"",addr:o.ad||"",items:m}):Promise.resolve({ok:true});
const edDone=()=>{stSave();rOrd();rOl();rStock();rKpi();rPh();rZk()};

/* Phiếu xuất: hoàn hàng về đúng lô cũ rồi xuất lại theo FIFO. Trả về "" nếu được, hoặc câu báo lỗi (kho đã được hoàn lại) */
function doiXuat(code,m){
  const p=PXS.find(x=>x.code===code);if(!p)return"Không tìm thấy phiếu xuất "+code+".";
  const bak=edBak(),fail=t=>{edUndo(bak);return t},old=p.lines.map(x=>x.s),ks=Object.keys(m);
  for(const ln of p.lines)for(const a of ln.al){const l=(LOT[ln.s]||[]).find(x=>x.id===a.id);if(!l)return fail("Không tìm thấy lô "+a.id+" để hoàn hàng lại.");l.q+=a.t}
  const short=ks.filter(s=>m[s]>tot(s));
  if(short.length)return fail("Không đủ tồn: "+short.map(s=>s+" (cần "+m[s]+", còn "+tot(s)+")").join("; ")+".");
  const nl=ks.map(s=>({s,q:m[s],al:fifoOut(s,m[s]).al}));
  const lack=edLack(old.concat(ks));if(lack.length)return fail(edLackTxt(lack));
  p.lines=nl;return"";
}

/* ----- Đơn hàng ----- */
function suaDon(i){const o=ORD[i];if(!o||o.st==="Đã từ chối")return;
  let note="";
  if(o.st==="Đã hoàn thành")note=o.px?"Đơn đã xuất kho. Đổi sản phẩm hoặc số lượng sẽ sửa luôn phiếu xuất <b>"+esc(o.px)+"</b>: hàng được hoàn về các lô cũ rồi xuất lại theo FIFO.":"Đơn đã hoàn thành nhưng không còn phiếu xuất đi kèm, chỉ sửa được thông tin người mua.";
  else if(o.st==="Đã xác nhận")note="Đơn đã được giữ hàng. Số lượng mới được tính theo tồn khả dụng (đã trừ hàng giữ cho đơn khác).";
  if(o.sid)note+=(note?"<br>":"")+"Đơn Zalo: thông tin mới cũng được cập nhật trên máy chủ.";
  edOpen({title:"Sửa đơn "+o.c,m:o.it,f:[o.who,o.ph||"",o.ad||""],note,
    top:'<div class="row"><input id="ed-f1" placeholder="Tên người mua (bắt buộc)"><input id="ed-f2" placeholder="Số điện thoại"><input id="ed-f3" placeholder="Địa chỉ giao hàng" style="flex:1;min-width:200px"></div>',
    save:()=>luuDon(o.c)})}
async function luuDon(c){
  const i=ORD.findIndex(x=>x.c===c),o=ORD[i];if(!o)return"Không tìm thấy đơn "+c+".";
  const who=$("#ed-f1").value.trim(),ph=$("#ed-f2").value.trim(),ad=$("#ed-f3").value.trim(),{m,bad}=lines("ed"),ks=Object.keys(m);
  if(!who)return"Vui lòng nhập tên người mua.";
  if(bad||!ks.length)return MSGBAD;
  if(o.st==="Đã xác nhận"){const sh=ks.filter(k=>m[k]>avail(k)+(o.it[k]||0));
    if(sh.length)return"Không đủ hàng: "+sh.map(k=>k+" (đặt tối đa "+(avail(k)+(o.it[k]||0))+")").join(", ")+"."}
  const bak=edBak(),doiHang=edSig(m)!==edSig(o.it);
  if(o.st==="Đã hoàn thành"&&doiHang){if(!o.px)return"Đơn không còn phiếu xuất nên không đổi được sản phẩm hoặc số lượng.";const e=doiXuat(o.px,m);if(e)return e}
  const q=ORD[i];Object.assign(q,{who,ph,ad,it:m,ed:edMark()});
  const px=q.px&&PXS.find(x=>x.code===q.px);if(px)px.ref={c:q.c,who,ph,ad};
  const r=await edServer(q,m);if(!r.ok){edUndo(bak);return r.error||"Máy chủ chưa lưu được, đơn giữ nguyên như cũ."}
  edDone();$("#om").textContent="Đã lưu thay đổi đơn "+c+".";if(q.st==="Đã xác nhận"){try{autoRoute()}catch(e){}}return"";
}

/* ----- Phiếu nhập / xuất ----- */
function suaPhieu(l,code){const p=(l==="N"?PNS:PXS).find(x=>x.code===code);if(!p)return;
  if(l==="N")edOpen({title:"Sửa phiếu nhập "+code,m:Object.fromEntries(p.lines.map(x=>[x.s,x.q])),f:[p.sup||"",p.d],
    note:"Số lượng mới không được nhỏ hơn phần đã xuất khỏi lô. Dòng đã có hàng xuất thì không xóa được.",
    top:'<div class="row"><input id="ed-f1" placeholder="Nhà cung cấp (không bắt buộc)"><label class="mute">Ngày nhập <input id="ed-f2" type="date"></label></div>',
    save:()=>luuPN(code)});
  else edOpen({title:"Sửa phiếu xuất "+code,m:Object.fromEntries(p.lines.map(x=>[x.s,x.q])),
    note:"Hàng của phiếu cũ được hoàn về đúng các lô, rồi xuất lại theo FIFO với số liệu mới."+(p.ref?"<br>Phiếu theo đơn <b>"+esc(p.ref.c)+"</b>: số lượng của đơn cũng được cập nhật theo.":""),
    top:p.ref?'<p class="mute" style="margin:0 0 6px">Theo đơn <b>'+esc(p.ref.c)+"</b> · "+esc(p.ref.who)+"</p>":'<p class="mute" style="margin:0 0 6px">Xuất lẻ (không theo đơn)</p>',
    save:()=>luuPX(code)})}
function luuPN(code){
  const p=PNS.find(x=>x.code===code);if(!p)return"Không tìm thấy phiếu nhập "+code+".";
  const{m,bad}=lines("ed"),ks=Object.keys(m);if(bad||!ks.length)return MSGBAD;
  const d=$("#ed-f2").value||p.d,sup=$("#ed-f1").value.trim(),src=code+(sup?" · "+sup:""),bak=edBak(),fail=t=>{edUndo(bak);return t};
  for(const ln of p.lines){const id=code+"-"+ln.s,l=LOT[ln.s].find(x=>x.id===id),used=l?l.q0-l.q:0;
    if(!(ln.s in m)){if(used>0)return fail(ln.s+" đã xuất "+used+" nên không xóa được dòng này.");LOT[ln.s]=LOT[ln.s].filter(x=>x.id!==id)}
    else if(m[ln.s]<used)return fail(ln.s+" đã xuất "+used+", số lượng mới không được nhỏ hơn "+used+".")}
  ks.forEach(s=>{const id=code+"-"+s,l=LOT[s].find(x=>x.id===id);
    if(l){const used=l.q0-l.q;l.q0=m[s];l.q=m[s]-used;l.d=d;l.src=src}else LOT[s].push({id,d,q:m[s],q0:m[s],src})});
  const lack=edLack(p.lines.map(x=>x.s).concat(ks));if(lack.length)return fail(edLackTxt(lack));
  Object.assign(p,{sup,d,lines:ks.map(s=>({s,q:m[s]})),ed:edMark()});
  edDone();$("#fm-in").textContent="Đã lưu thay đổi phiếu nhập "+code+".";return"";
}
async function luuPX(code){
  const{m,bad}=lines("ed");if(bad||!Object.keys(m).length)return MSGBAD;
  const bak=edBak(),e=doiXuat(code,m);if(e)return e;
  const p=PXS.find(x=>x.code===code);p.ed=edMark();
  const o=p.ref&&ORD.find(x=>x.c===p.ref.c);
  if(o){o.it=m;o.ed=edMark();const r=await edServer(o,m);if(!r.ok){edUndo(bak);return r.error||"Máy chủ chưa lưu được, phiếu giữ nguyên như cũ."}}
  edDone();$("#fm-out").textContent="Đã lưu thay đổi phiếu xuất "+code+(o?" và đơn "+o.c:"")+".";return"";
}
