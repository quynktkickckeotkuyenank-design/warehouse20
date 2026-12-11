/* Light-to-Pick qua Local Bridge: panel ở trang Lộ trình 3D, gọi API máy chủ (/api/ltp/*).
   Máy chủ giữ phiên lấy hàng; Local Bridge trên laptop dịch sang Arduino WS2811 qua USB.
   Nút vật lý bấm xong -> máy chủ ghi PICKED -> panel tự cập nhật (poll 2 giây, không tải lại trang).
   SKU không có đèn vật lý vẫn hiện đầy đủ và xác nhận được ngay trên web (nút "Đã lấy"). */
const LTP={csrf:"",optsKey:"",mapping:null};
async function ltpApi(path,body){
  const r=await fetch(path,{method:body?"POST":"GET",credentials:"same-origin",
    headers:body?{"Content-Type":"application/json","X-CSRF":LTP.csrf}:{},body:body?JSON.stringify(body):undefined});
  return r.json().catch(()=>({ok:false,error:"HTTP "+r.status}));
}
const ltpMsg=t=>{const e=$("#ltp-msg");if(e){e.textContent=t||""}};
const ltpTime=ts=>ts?new Date(ts*1000).toLocaleTimeString("vi-VN"):"–";
function ltpDur(a,b){const s=Math.max(0,Math.round(b-a));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")}

function ltpRender(d){
  if(d.csrf)LTP.csrf=d.csrf;
  const conn=$("#ltp-conn");
  if(d.arduino_connected){conn.textContent="CONNECTED — Arduino ✓";conn.style.color="var(--t-ok)"}
  else if(d.bridge_connected){conn.textContent="Bridge CONNECTED · Arduino DISCONNECTED";conn.style.color="var(--t-warn)"}
  else{conn.textContent="DISCONNECTED";conn.style.color="var(--t-bad)"}
  const sel=$("#ltp-order"),s=d.session,pr=d.progress||{picked:0,total:0};
  const avail=(typeof ORD!=="undefined"?ORD:[]).filter(o=>o.st==="Đã xác nhận");
  const key=avail.map(o=>o.c).join(",")+"|"+(s?s.order_id:"");
  if(sel&&key!==LTP.optsKey&&document.activeElement!==sel){
    LTP.optsKey=key;
    sel.innerHTML=s?`<option value="${esc(s.order_id)}">${esc(s.order_id)}</option>`
      :avail.map(o=>`<option value="${esc(o.c)}">${esc(o.c)} — ${esc(o.who||"")} (${Object.keys(o.it||{}).length} món)</option>`).join("")
        ||'<option value="">(không có đơn Đã xác nhận)</option>';
  }
  $("#ltp-start").disabled=!!(s&&s.status==="PICKING");
  $("#ltp-stop").disabled=!s;
  const box=$("#ltp-body");if(!box)return;
  if(!s){box.innerHTML='<p class="mute" style="margin:8px 0 0">Chưa bắt đầu phiên lấy đèn. Chọn đơn <b>Đã xác nhận</b> rồi bấm <b>START PICKING</b> — đèn WS2811 tại đúng các ô có hàng sẽ sáng qua Local Bridge.</p>';return}
  const done=s.status==="COMPLETED",pct=pr.total?Math.round(pr.picked/pr.total*100):0;
  const end=done?s.completed_at:Date.now()/1000;
  let h=`<div class="row" style="margin-top:8px"><b>${esc(s.order_id)}</b><span class="chip ${done?"ok":"info"}">${done?"PICKING COMPLETED":"PICKING"}</span>`
    +`<span class="mute">Bắt đầu ${ltpTime(s.started_at)} · đã chạy ${ltpDur(s.started_at,end)}${done?" · xong lúc "+ltpTime(s.completed_at):""} · bởi ${esc(s.started_by||"")}</span></div>`
    +`<div class="pbar" style="margin:8px 0"><i style="width:${pct}%"></i></div><div class="mute">Progress: ${pr.picked}/${pr.total} SKU đã lấy${pr.virtual_total?` (${pr.virtual_total} SKU không có đèn vật lý, xác nhận trên web)`:''}</div>`
    +'<div class="tw" style="margin-top:8px"><table><tr><th>SKU</th><th>Vị trí trên web</th><th>Mô hình vật lý</th><th>SL</th><th>Trạng thái</th><th></th></tr>';
  s.items.forEach(it=>{
    const picked=it.status==="PICKED";
    h+=`<tr><td><b>${esc(it.sku)}</b><div class="mute">${esc(it.name||"")}</div></td>`
      +`<td>${esc(it.warehouse_location||it.location_code||"–")}</td>`
      +`<td>${it.led_id?`${esc(it.led_address)} · ${esc(it.button_address)}<div class="mute">${esc(it.model_location||"")}</div>`:'<span class="mute">Không có đèn — chỉ lấy trên web</span>'}</td>`
      +`<td>×${it.quantity}</td>`
      +`<td><span class="chip ${picked?"ok":"warn"}">${picked?"PICKED":"WAITING"}</span>${picked?`<div class="mute">${ltpTime(it.picked_at)} · ${esc(it.source==="physical"?"nút vật lý":"xác nhận trên web")}</div>`:""}</td>`
      +`<td>${picked?'<span class="mute">✓</span>':`<button class="b alt" data-ltp-pick="${esc(it.sku)}">Đã lấy</button>`}</td></tr>`;
  });
  box.innerHTML=h+"</table></div>";
  /* đồng bộ danh sách bước ở trang Lộ trình: SKU đã PICKED thì đánh dấu ✓ như khi bấm nút thật */
  let changed=false;
  s.items.forEach(it=>{if(it.status!=="PICKED")return;
    const li=$$("#steps li").find(l=>!l.classList.contains("done")&&(l.querySelector(".sku")||{}).textContent?.trim()===it.sku);
    if(li){li.classList.add("done");changed=true}});
  if(changed&&typeof sveDone==="function")sveDone();
}

async function ltpLoad(){
  try{const d=await ltpApi("/api/ltp/status");if(d&&d.ok!==false)ltpRender(d)}catch(e){}
  if(!LTP.mapping){
    try{const m=await ltpApi("/api/ltp/mapping");
      if(m.ok){LTP.mapping=m.rows;
        const t=$("#ltp-map-body");if(t)t.innerHTML=m.rows.map(r=>`<tr><td><b>${esc(r.sku)}</b><div class="mute">${esc(r.name||"")}</div></td><td>${esc(r.warehouse_location||"–")}</td><td>${esc(r.led_address)} (${esc(r.arduino_address)})</td><td>${esc(r.button_address)}</td><td>${esc(r.model_location||"")}</td></tr>`).join("");
      }}catch(e){}
  }
}

(()=>{const anchor=($("#den-ket")||{}).closest?$("#den-ket").closest(".card"):null;
  const root=$("#p-route");if(!root)return;
  const c=document.createElement("div");c.className="card";c.id="ltp-panel";
  c.innerHTML='<div class="row"><b>Light-to-Pick — Arduino WS2811</b><span id="ltp-conn" class="mute">DISCONNECTED</span></div>'
    +'<div class="row" style="margin-top:8px"><label class="mute">Đơn cần lấy <select id="ltp-order"></select></label>'
    +'<button class="b" id="ltp-start">START PICKING</button><button class="b alt" id="ltp-stop">STOP / RESET</button>'
    +'<span id="ltp-msg" class="mute"></span></div><div id="ltp-body"></div>'
    +'<details style="margin-top:8px"><summary>Bảng mapping 20 vị trí vật lý (SKU ↔ LED ↔ nút)</summary>'
    +'<div class="tw" style="margin-top:6px"><table><tr><th>SKU</th><th>Vị trí trên web</th><th>LED</th><th>Nút</th><th>Mô hình</th></tr>'
    +'<tbody id="ltp-map-body"></tbody></table></div></details>'
    +'<p class="mute" style="margin:8px 0 0">Cần Local Bridge chạy trên laptop cắm Arduino (xem local_bridge/README.md). Chế độ nối thẳng trình duyệt ở thẻ đèn phía trên và Local Bridge dùng chung một cổng USB — chỉ bật một trong hai.</p>';
  (anchor||root.querySelector("h1")).after(c);
  $("#ltp-start").onclick=async()=>{
    await ltpLoad();   // lấy CSRF mới nhất trước khi POST
    const code=$("#ltp-order").value;if(!code)return ltpMsg("Hãy chọn một đơn Đã xác nhận.");
    const r=await ltpApi("/api/ltp/start",{order_code:code});
    ltpMsg(r.ok?("Đã bắt đầu lấy đèn cho đơn "+code+"."):r.error);ltpLoad()};
  $("#ltp-stop").onclick=async()=>{const r=await ltpApi("/api/ltp/stop",{});ltpMsg(r.ok?"Đã dừng phiên, tắt hết đèn.":r.error);ltpLoad()};
  c.addEventListener("click",async e=>{
    const b=e.target.closest("[data-ltp-pick]");if(!b)return;b.disabled=true;
    const r=await ltpApi("/api/ltp/pick",{sku:b.dataset.ltpPick});
    ltpMsg(r.ok?"":r.error);ltpLoad()});
  ltpLoad();setInterval(ltpLoad,2000);
})();
