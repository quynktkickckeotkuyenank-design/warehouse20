/* ---------- FIFO ---------- */
/* ---------- FIFO ---------- */
const LOT={};P.forEach(p=>LOT[p[0]]=[{id:"TON-"+p[0],d:"2026-11-01",q:p[6],q0:p[6],src:p[9]?"Tồn mô phỏng (giả lập)":"Tồn đầu kỳ (file CSV)"}]);
LOT.HK001=[{id:"TON-HK001A",d:"2026-10-20",q:4,q0:4,src:"Lô mẫu thử FIFO"},{id:"TON-HK001B",d:"2026-11-10",q:8,q0:8,src:"Lô mẫu thử FIFO"}];
LOT.HK016=[{id:"TON-HK016A",d:"2026-10-25",q:10,q0:10,src:"Lô mẫu thử FIFO"},{id:"TON-HK016B",d:"2026-11-15",q:14,q0:14,src:"Lô mẫu thử FIFO"}];
const tot=s=>LOT[s].reduce((a,l)=>a+l.q,0),loc=s=>{const p=P.find(x=>x[0]===s);return"Khu "+ZL[p[3]-1]+" · tầng "+p[4]+" · ô "+p[5]},unit=s=>P.find(x=>x[0]===s)[7],byD=(a,b)=>a.d<b.d?-1:a.d>b.d?1:0;
function fifoOut(s,q){
  if(!(q>0)||q>tot(s))return{err:"Không đủ tồn "+s+": cần "+q+", còn "+tot(s)+"."};
  let n=q;const al=[];LOT[s].sort(byD);
  for(const l of LOT[s]){if(!n)break;if(l.q<=0)continue;const t=Math.min(l.q,n);l.q-=t;n-=t;al.push({id:l.id,t,d:l.d})}
  return{al};
}
let SV="sp";
function rStock(){
  const q=norm($("#sq").value),g=$("#sg").value,z=$("#sz").checked,ps=P.filter(p=>(!g||String(p[2])===g)&&(!q||norm(p[0]+" "+p[1]).includes(q)));
  const lots=s=>LOT[s].filter(l=>z||l.q>0).slice().sort(byD),
    rank=s=>{const m={};LOT[s].filter(l=>l.q>0).slice().sort(byD).forEach((l,i)=>m[l.id]=i+1);return m},
    th="<tr><th>SKU<th>Sản phẩm<th>Mã lô<th>Ngày nhập<th>Nguồn nhập<th>Đã nhập<th>Đã xuất<th>Còn lại<th>Thứ tự xuất</tr>",
    lr=(s,l,rk,full)=>"<tr><td>"+(full?s:"")+"<td>"+(full?esc(name(s)):"")+"<td><b>"+esc(l.id)+"</b><td>"+ngay(l.d)+"<td>"+esc(l.src)+"<td>"+l.q0+"<td>"+(l.q0-l.q)+"<td><b>"+l.q+"</b><td>"+(l.q<=0?'<span class="mute">Đã hết</span>':rk[l.id]===1?'<span class="badge first">Xuất trước</span>':"Thứ "+rk[l.id])+"</tr>";
  let h=th,n=0;
  if(SV==="sp")h+=ps.map(p=>{const s=p[0],t=tot(s),ls=lots(s),rk=rank(s);n+=ls.length;
    return'<tr><td colspan="9" style="background:var(--le)"><b>'+s+" · "+esc(p[1])+'</b> <span class="mute">· '+GR[p[2]]+" · "+loc(s)+"</span> — Tổng tồn <b>"+t+"</b> "+p[7]+" · "+LOT[s].filter(l=>l.q>0).length+" lô còn"+(t===0?' <span class="badge" style="background:var(--pe)">Hết hàng</span>':t<=LOW?' <span class="badge" style="background:var(--pe)">Sắp hết</span>':"")+"</tr>"+(ls.length?ls.map(l=>lr(s,l,rk,false)).join(""):'<tr class="sub"><td colspan="9">Không có lô nào còn hàng.</tr>')}).join("");
  else{const all=[];ps.forEach(p=>{const rk=rank(p[0]);lots(p[0]).forEach(l=>all.push([p[0],l,rk]))});all.sort((a,b)=>byD(a[1],b[1])||(a[0]<b[0]?-1:1));n=all.length;h+=all.map(x=>lr(x[0],x[1],x[2],true)).join("")}
  h+='<tr class="sub"><td colspan="9">Đang hiển thị '+ps.length+" sản phẩm, "+n+" lô, tổng tồn "+ps.reduce((a,p)=>a+tot(p[0]),0)+".</tr>";
  $("#st").innerHTML=h;rLow();
}
function rLow(){const l=P.filter(p=>tot(p[0])<=LOW);
  $("#lowchips").innerHTML=l.length?l.map(p=>'<button class="b alt" data-lw="'+p[0]+'" style="padding:3px 12px;font-size:14px">'+p[0]+" · "+esc(p[1])+" (còn "+tot(p[0])+")</button>").join(""):"Không có mã nào.";
  $$("[data-lw]").forEach(b=>b.onclick=()=>addRow("in",b.dataset.lw))}
$("#dl").innerHTML=P.map(p=>'<option value="'+p[0]+" - "+esc(p[1])+'">').join("");
const pick=v=>{v=(v||"").trim().toLowerCase();if(!v)return null;let p=P.find(x=>(x[0]+" - "+x[1]).toLowerCase()===v||x[0].toLowerCase()===v||x[1].toLowerCase()===v);
  if(!p){const m=P.filter(x=>x[0].toLowerCase().startsWith(v)||norm(x[1]).includes(norm(v)));if(m.length===1)p=m[0]}return p?p[0]:null};
const rowH='<div class="row ln" style="margin:6px 0"><input list="dl" class="sk" placeholder="Gõ mã hoặc tên sản phẩm" autocomplete="off" style="flex:1;min-width:200px"><input type="number" min="1" step="1" placeholder="Số lượng" class="qt" style="width:110px"><span class="hint"></span><button class="b alt del" aria-label="Xóa dòng">Xóa</button></div>';
let pc=0,xc=0;const PNS=[],PXS=[];
function lines(k){const m={};let bad=false;$$("#l-"+k+" .ln").forEach(r=>{const v=r.querySelector(".qt").value,t=r.querySelector(".sk").value.trim();if(v===""&&!t)return;const s=pick(t),q=+v;if(!s||v===""||!Number.isInteger(q)||q<=0){bad=true;return}m[s]=(m[s]||0)+q});return{m,bad}}
const reset=k=>{$("#l-"+k).innerHTML=rowH};
function addRow(k,s){const c=$("#l-"+k);let r=c.lastElementChild;
  if(!(r&&!r.querySelector(".sk").value&&!r.querySelector(".qt").value)){c.insertAdjacentHTML("beforeend",rowH);r=c.lastElementChild}
  const i=r.querySelector(".sk");if(s){i.value=s+" - "+name(s);i.dispatchEvent(new Event("input",{bubbles:true}));r.querySelector(".qt").focus()}else i.focus();return r}
["in","out","ord"].forEach(k=>{reset(k);const c=$("#l-"+k);$("#add-"+k).onclick=()=>addRow(k);
  c.onclick=e=>{if(e.target.classList.contains("del")){const r=e.target.closest(".ln");if(c.children.length>1)r.remove();else{r.querySelector(".sk").value="";r.querySelector(".qt").value="";r.querySelector(".hint").textContent=""}}};
  c.oninput=e=>{const r=e.target.closest(".ln");if(!r)return;const s=pick(r.querySelector(".sk").value);r.querySelector(".hint").textContent=s?"Tồn "+tot(s)+" "+unit(s)+" · "+loc(s):""};
  c.onkeydown=e=>{if(e.key==="Enter"&&e.target.classList.contains("qt")){e.preventDefault();addRow(k)}}});
$("#id").value=today();
const MSGBAD="Phiếu cần ít nhất một dòng; mỗi dòng phải chọn đúng sản phẩm và số lượng là số nguyên lớn hơn 0.";
const alTxt=a=>a.id+": lấy "+a.t+" (nhập ngày "+ngay(a.d)+")";
const xuatKq=p=>`Đã xuất phiếu <b>${p.code}</b> theo FIFO${p.ref?" cho đơn <b>"+esc(p.ref.c)+"</b>":""}:`+p.lines.map(x=>`<p><b>${x.s}</b> ${esc(name(x.s))} × ${x.q}</p><ul>${x.al.map(a=>"<li>"+alTxt(a)+"</li>").join("")}</ul>`).join("")+`<button class="b" onclick="inPhieu('X','${p.code}')">In phiếu xuất</button>`;
function xuatPhieu(m,ref){const code="PX"+String(++xc).padStart(3,"0"),p={code,t:today()+" "+hhmm(),ref:ref||null,lines:Object.keys(m).map(s=>({s,q:m[s],al:fifoOut(s,m[s]).al}))};PXS.push(p);return p}
$("#ib").onclick=()=>{const{m,bad}=lines("in"),ks=Object.keys(m);
  if(bad||!ks.length){$("#fm-in").textContent=MSGBAD;return}
  const code="PN"+String(++pc).padStart(3,"0"),d=$("#id").value||today(),sup=$("#sup").value.trim();
  ks.forEach(s=>LOT[s].push({id:code+"-"+s,d,q:m[s],q0:m[s],src:code+(sup?" · "+sup:"")}));
  PNS.push({code,t:today()+" "+hhmm(),d,sup,lines:ks.map(s=>({s,q:m[s]}))});
  $("#fm-in").innerHTML=`Đã tạo phiếu nhập <b>${code}</b>`+(sup?" từ "+esc(sup):"")+":<ul>"+ks.map(s=>"<li>"+s+" "+esc(name(s))+" × "+m[s]+" → lô "+code+"-"+s+"</li>").join("")+`</ul><button class="b" onclick="inPhieu('N','${code}')">In phiếu nhập</button>`;
  reset("in");rStock();rKpi();rPh()};
$("#ob").onclick=()=>{const{m,bad}=lines("out"),ks=Object.keys(m);
  if(bad||!ks.length){$("#fm-out").textContent=MSGBAD;return}
  const short=ks.filter(s=>m[s]>tot(s));
  if(short.length){$("#fm-out").textContent="Chưa xuất được vì không đủ tồn: "+short.map(s=>s+" (cần "+m[s]+", còn "+tot(s)+")").join("; ")+".";return}
  const p=xuatPhieu(m,null);$("#fm-out").innerHTML=xuatKq(p);reset("out");rStock();rKpi();rPh()};

