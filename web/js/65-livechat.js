/* ---------- Hộp thư Zalo thật: nhiều khách, bot chạy trên máy chủ. Web chỉ xem, trả lời và duyệt đơn ---------- */
const LV={sel:"",convs:[],log:[],busy:false};
const STN={idle:"Rảnh",choose:"Đang chọn món",qty:"Hỏi số lượng",shipping:"Hỏi giao hàng",review:"Chờ khách ok",waiting:"Chờ quản lý duyệt",staff:"Nhân viên xử lý"};
const zlYmd=t=>new Date(t*1000).toLocaleDateString("sv"),zlHm=t=>new Date(t*1000).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"});
function syncZl(list){if(typeof EDBUSY!=="undefined"&&EDBUSY)return;let ch=false;
  list.forEach(s=>{const o=ORD.find(x=>x.c===s.code),f={c:s.code,who:s.who,ph:s.phone,ad:s.addr,it:s.items,src:"Zalo",sid:s.id,ap:s.approved_by||"",d:zlYmd(s.created),h:zlHm(s.created)};
    if(!o){ORD.push({...f,st:s.status});ch=true;return}
    if(o.st==="Đã hoàn thành"&&s.status==="Đã xác nhận"){zlCall(o,"done");return}      /* thử lại nếu lần báo hoàn thành trước bị lỗi */
    if(o.st!==s.status&&o.st!=="Đã hoàn thành"){o.st=s.status;ch=true}
    if((o.who||"")!==(f.who||"")||(o.ph||"")!==(f.ph||"")||(o.ad||"")!==(f.ad||"")||JSON.stringify(o.it)!==JSON.stringify(f.it))ch=true;   /* sửa tên/SĐT/địa chỉ/món ở nơi khác (Lịch sử Zalo) thì vẽ lại bảng */
    Object.assign(o,f)});
  if(ch){rOrd();rOl();rKpi();rZk()}}
function rLive(){const el=$("#live");if(!el)return;
  if(!API.authed||!API.s||!API.s.zalo.configured){el.innerHTML="";return}
  const keep=$("#lv-in"),val=keep?keep.value:"",foc=keep&&document.activeElement===keep;
  if(!LV.sel&&LV.convs.length)LV.sel=LV.convs[0].chat_id;
  const cv=LV.convs.find(c=>c.chat_id===LV.sel),th=LV.log.filter(l=>l.chat_id===LV.sel);
  el.innerHTML='<div class="card"><h3>Hộp thư Zalo thật</h3><p class="mute">Mỗi khách một cuộc trò chuyện riêng, bot chỉ dùng câu trả lời cố định. Khách nói “ok” chỉ gửi đơn cho quản lý; quản lý bấm Duyệt ở mục Đơn hàng mới là xác nhận. Nhân viên trả lời thì bot im lặng với khách đó.</p><div class="chat"><div>'
  +'<div class="box" id="lv-th">'+(th.length?th.map(l=>'<div class="msg '+(l.dir==="in"?"c":l.dir==="bot"?"b":"a")+'"><div class="mute">'+esc((l.dir==="in"?(cv?cv.name:"Khách"):l.dir==="bot"?"Bot":l.by||"Nhân viên")+" · "+zlHm(l.ts)+(l.ok?"":" · gửi Zalo thất bại"))+"</div>"+esc(l.text)+"</div>").join(""):'<p class="mute">Chưa có tin nhắn.</p>')+'</div>'
  +'<div class="row"><input id="lv-in" placeholder="Nhân viên trả lời khách đang chọn..." style="flex:1" '+(LV.sel?"":"disabled")+'><button class="b" data-lv="send">Gửi</button></div><p class="mute" id="lv-m"></p>'+(LV.sel?'<p><button class="b alt" data-hs="open:'+esc(LV.sel)+'">Xem lịch sử và hồ sơ khách này</button></p>':"")+'</div>'
  +'<div><div class="tw"><table>'+(LV.convs.length?LV.convs.map(c=>'<tr><td><button class="b '+(c.chat_id===LV.sel?"":"alt")+'" data-cv="'+esc(c.chat_id)+'">'+esc(c.name||c.chat_id)+'</button><div class="mute">'+esc(STN[c.state]||c.state)+" · "+zlHm(c.updated)+"</div></tr>").join(""):'<tr><td class="mute">Chưa có khách nhắn.</tr>')+'</table></div>'
  +'<h4>Từ đồng nghĩa</h4><p class="mute">Bot chưa hiểu một cách gọi? Thêm vào đây.</p><input id="al-a" placeholder="Khách hay gọi, VD: hảo hảo gà" style="width:100%"><select id="al-s" style="width:100%;margin-top:6px">'+P.map(p=>'<option value="'+p[0]+'">'+p[0]+" - "+esc(p[1])+"</option>").join("")+'</select><p><button class="b alt" data-lv="alias">Thêm</button></p><p class="mute" id="al-m"></p></div></div></div>';
  const n=$("#lv-in");if(n){n.value=val;if(foc)n.focus()}const b=$("#lv-th");if(b)b.scrollTop=1e5}
async function lvPoll(){
  if(!BOOTED||!API.authed||!API.s||!API.s.zalo.configured||LV.busy)return;LV.busy=true;
  try{const[a,b]=await Promise.all([api("/api/zl/inbox"),api("/api/zl/orders")]);if(a.ok){LV.convs=a.convs;LV.log=a.log;rLive()}if(b.ok)syncZl(b.orders)}catch(e){}finally{LV.busy=false}}
document.addEventListener("click",async e=>{
  const t=e.target,cv=t.dataset&&t.dataset.cv,lv=t.dataset&&t.dataset.lv,us=t.dataset&&t.dataset.us;
  if(cv){LV.sel=cv;rLive();return}
  if(lv==="send"){const x=$("#lv-in").value.trim();if(!x||!LV.sel)return;t.disabled=true;const r=await api("/api/zalo/send",{chat_id:LV.sel,text:x});
    if(r.ok){$("#lv-in").value="";lvPoll()}else say("lv-m",r.error||"Không gửi được");t.disabled=false}
  if(lv==="alias"){const r=await api("/api/aliases",{alias:$("#al-a").value,sku:$("#al-s").value});say("al-m",r.ok?"Đã thêm. Bot sẽ hiểu cách gọi này.":r.error)}
});
function rUsers(){const el=$("#usr");if(!el||!API.authed||API.s.role!=="manager")return;
  const u=location.origin+"/"+(API.s.manager_path||"quan-ly");
  el.innerHTML='<div class="card"><h3>Thêm và quản lý admin</h3><p class="mute">Chỉ quản lý có link riêng này. Đừng gửi cho admin. Muốn đổi địa chỉ link thì đặt biến MANAGER_PATH trong file WSGI.</p><div class="row"><input readonly value="'+esc(u)+'" style="flex:1;min-width:200px" onclick="this.select()"><a class="b" href="'+esc(u)+'" target="_blank" rel="noopener" style="text-decoration:none">Mở trang quản lý</a></div></div>'}
setInterval(lvPoll,3000);
