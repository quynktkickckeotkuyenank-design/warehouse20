/* ---------- 3D ---------- */
const SX=[-10,-5,0,5,10],ZS=[7,4,1,-2,-5],ZF=10.2,ZB=-8.4,DEP={x:SX[0]+1.5,z:ZF,a:0},OUT={x:SX[4]+1.5,z:ZB,a:-1};
ALG.init(SX.map(x=>x+1.5),[ZF,...ZS,ZB]);   /* dựng đồ thị lối đi cho 5 thuật toán (66-algo.js) */
const wt=k=>(P.find(p=>p[0]===k)||[])[8]||0;  /* khối lượng mỗi đơn vị (kg, giả lập) */
/* Giới hạn mỗi picker (mặc định 5 kg, sửa ở ô "Tối đa kg / picker"); đơn nặng hơn tự chia thêm picker */
const MK=()=>{const v=parseFloat($("#mk").value);return v>0?v:5};
try{const v=parseFloat(localStorage.getItem("sw_maxkg"));if(v>0)$("#mk").value=v}catch(e){}
$("#mk").onchange=()=>{try{localStorage.setItem("sw_maxkg",String(MK()))}catch(e){}};
/* ---------- Picker theo tên + link riêng cho từng picker ---------- */
/* màu mỗi picker: đậm, khác hẳn nhau; [số hex cho 3D, màu css, màu chữ đặt trên nền đó] */
const PAL=[[0x2563eb,"#2563eb","#ffffff"],[0xf97316,"#f97316","#111827"],[0x15803d,"#15803d","#ffffff"],[0xc026d3,"#c026d3","#ffffff"],[0xe11d48,"#e11d48","#ffffff"],[0x111827,"#111827","#ffffff"]];
const mkP=(n,ci)=>({n,ci,c:PAL[ci][0],h:PAL[ci][1],fg:PAL[ci][2]});
const cleanName=s=>String(s==null?"":s).replace(/[<>&"'`\\]/g,"").trim().slice(0,20);
const enc=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const dec=t=>JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g,"+").replace(/_/g,"/")))));
let PKD=null,PKBAD=false,FIXED=null,lastCodes="";
if(location.hash.startsWith("#p=")){try{const d=dec(location.hash.slice(3)),s={};
  Object.entries(d.s||{}).forEach(([k,v])=>{if(P.some(p=>p[0]===k)&&Number.isInteger(v)&&v>0&&v<=9999)s[k]=v});
  if(!Object.keys(s).length)throw 0;PKD={n:cleanName(d.n)||"Picker",i:(((d.i|0)%6)+6)%6,o:String(d.o||"").replace(/[^A-Za-z0-9, ]/g,"").slice(0,80),s};FIXED=s}catch(e){PKBAD=true}}
let SAVED=null;try{SAVED=JSON.parse(localStorage.getItem("sw_pickers")||"null")}catch(e){}
const nm0=PKD?[PKD.n]:(Array.isArray(SAVED)&&SAVED.length?SAVED.map(cleanName).filter(Boolean):["An","Bình","Chi"]);
const PKN=(nm0.length?nm0:["An"]).slice(0,12).map((n,i)=>mkP(n,PKD?PKD.i:i%6));
const PS={},psInit=n=>PS[n]={runs:0,stops:0,qty:0,kg:0,dist:0,time:0};PKN.forEach(p=>psInit(p.n));
const saveP=()=>{if(PKD)return;try{localStorage.setItem("sw_pickers",JSON.stringify(PKN.map(p=>p.n)))}catch(e){}
  if(typeof stSave==="function")stSave(false)};   /* lưu ngay lên máy chủ (80-state.js), không đợi vòng lưu 1,5 giây */
/* nạp lại danh sách picker từ dữ liệu đã lưu trên máy chủ (giữ nguyên màu của từng người) */
function setPickers(list){const old=PKN.slice();old.forEach(p=>{if(p.f)sc.remove(p.f)});
  const seen=new Set(),next=[];(list||[]).slice(0,12).forEach((x,i)=>{const n=cleanName(x&&x.n);if(!n||seen.has(n.toLowerCase()))return;seen.add(n.toLowerCase());
    const ci=Number.isInteger(x.ci)?((x.ci%6)+6)%6:i%6;next.push(mkP(n,ci))});
  if(!next.length)return PKN.forEach(p=>{p.f=fig(p)});
  PKN.splice(0,PKN.length,...next);PKN.forEach(p=>{p.f=fig(p);if(!PS[p.n])psInit(p.n)});RUN=[];rPkl();rPkT()}
const lk=(p,g)=>{const o={v:1,n:p.n,i:p.ci,s:{},o:lastCodes};g.forEach(x=>o.s[x.k]=x.q);const u=location.href.split("#")[0]+"#p="+enc(o);
  return'<div class="row" style="margin:6px 0"><input readonly value="'+u+'" style="flex:1;min-width:140px;font-size:12px" onclick="this.select()"><button class="b alt" data-lk="'+u+'">Sao chép link cho '+p.n+"</button></div>"+(location.protocol==="file:"?'<p class="mute">Bạn đang mở file trên máy nên link này chỉ chạy trên máy bạn. Hãy đưa web lên mạng rồi tính lại để lấy link dùng được.</p>':"")};
function cp(u,b){const t=b.textContent;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>{b.textContent="Đã sao chép ✓";setTimeout(()=>{b.textContent=t},1800)}).catch(()=>prompt("Sao chép link này:",u))}
function rPkT(){$("#pkt").innerHTML="<tr><th>Picker<th>Lượt chạy<th>Điểm đã lấy<th></tr>"+PKN.map((p,i)=>'<tr><td><span class="dot" style="background:'+p.h+'"></span> <b>'+p.n+"</b><td>"+PS[p.n].runs+"<td>"+PS[p.n].stops+'<td><button class="b alt" data-pe="'+i+'">Sửa tên</button> <button class="b alt" data-pd="'+i+'">Xóa</button></tr>').join("")}
$("#pka").onclick=()=>{const n=cleanName($("#pkn").value),m=t=>{$("#pkm").textContent=t};
  if(!n)return m("Hãy nhập tên picker.");if(PKN.some(p=>p.n.toLowerCase()===n.toLowerCase()))return m("Tên này đã có.");if(PKN.length>=12)return m("Tối đa 12 picker.");
  const used=new Set(PKN.map(p=>p.ci)),f=[0,1,2,3,4,5].find(x=>!used.has(x)),ci=f===undefined?PKN.length%6:f,p=mkP(n,ci);
  p.f=fig(p);PKN.push(p);psInit(n);saveP();$("#pkn").value="";m("Đã thêm "+n+".");rPkl();rPkT();rKpi()};
$("#pkn").onkeydown=e=>{if(e.key==="Enter")$("#pka").click()};
$("#pkt").onclick=e=>{const pe=e.target.closest("[data-pe]");
  if(pe){const p=PKN[+pe.dataset.pe],m=t=>{$("#pkm").textContent=t},nn=cleanName(prompt("Tên mới cho "+p.n+":",p.n)||"");
    if(!nn||nn===p.n)return;if(PKN.some(q=>q!==p&&q.n.toLowerCase()===nn.toLowerCase()))return m("Tên này đã có.");
    const o=p.n;PS[nn]=PS[o];delete PS[o];p.n=nn;RUN=RUN.filter(r=>r.p!==p);sc.remove(p.f);p.f=fig(p);saveP();rPkl();rPkT();rKpi();m("Đã đổi "+o+" thành "+nn+".");return}
  const b=e.target.closest("[data-pd]");if(!b)return;const i=+b.dataset.pd,p=PKN[i];
  if(PKN.length<=1){$("#pkm").textContent="Cần giữ lại ít nhất 1 picker.";return}
  RUN=RUN.filter(r=>r.p!==p);sc.remove(p.f);PKN.splice(i,1);delete PS[p.n];saveP();rPkl();rPkT();rKpi();$("#pkm").textContent="Đã xóa "+p.n+"."};
/* màn hình riêng của picker: chỉ lộ trình của mình, chạm để tích đã lấy */
const dk=()=>"sw_done_"+location.hash;
function sveDone(){try{localStorage.setItem(dk(),JSON.stringify($$("#steps li.done").map(l=>l.id)))}catch(e){}}
function rstDone(){if(!PKD)return;try{JSON.parse(localStorage.getItem(dk())||"[]").forEach(id=>{const l=document.getElementById(id);if(l)l.classList.add("done")})}catch(e){}}
const pgUpd=()=>{if(!PKD)return;const a=$$("#steps li"),d=$$("#steps li.done"),e=$("#pg"),ok=a.length&&d.length===a.length;e.style.display=a.length?"block":"none";
  e.innerHTML="<b>Đã lấy "+d.length+" / "+a.length+' mặt hàng</b>'+(ok?" · Xong rồi, mang hàng ra Cửa ra nhé!":"")+'<div class="pbar"><i style="width:'+(a.length?d.length/a.length*100:0)+'%"></i></div>'};
new MutationObserver(pgUpd).observe($("#steps"),{subtree:true,childList:true,attributes:true});
$("#steps").onclick=e=>{const li=e.target.closest("li");if(!PKD||!li)return;li.classList.toggle("done");sveDone()};
function startPicker(){document.body.classList.add("pk");$$("section").forEach(s=>s.classList.toggle("on",s.id==="p-route"));const h=$("#p-route h1");
  if(PKBAD){h.textContent="Link không hợp lệ";$("#pkhead").innerHTML='<div class="card">Link bị lỗi hoặc bị cắt ngắn. Hãy nhờ admin gửi lại link.</div>';return}
  h.textContent="Hàng cần lấy: "+PKN[0].n;document.title="Lấy hàng của "+PKN[0].n+" – Smart Warehouse";$("#go").click()}
$("#mapbtn").onclick=()=>{const on=document.body.classList.toggle("map");$("#mapbtn").textContent=on?"Ẩn sơ đồ đường đi":"Xem sơ đồ đường đi trong kho";fit()};
const seg=(p,q)=>{const r=ALG.route(p,q);return r.length?r:[q]};   /* đường đi do thuật toán đang chọn tìm trên đồ thị lối đi */
const segGeo=(p,q)=>{if(p.a===q.a)return[q];const v=Z=>[{x:p.x,z:Z},{x:q.x,z:Z},q],f=v(ZF),b=v(ZB);return plen(p,f)<=plen(p,b)?f:b};
const plen=(p,pts)=>{let l=0,c=p;pts.forEach(w=>{l+=Math.hypot(w.x-c.x,w.z-c.z);c=w});return l};
function plan(g){let left=g.slice(),cur=DEP,wp=[{x:DEP.x,z:DEP.z}],mark={},order=[];
  while(left.length){let b=null,bl=1e9;left.forEach(q=>{const l=plen(cur,seg(cur,q));if(l<bl){bl=l;b=q}});
    seg(cur,b).forEach(w=>wp.push({x:w.x,z:w.z}));mark[wp.length-1]=b.k;order.push(b);cur=b;left=left.filter(q=>q!==b)}
  seg(cur,OUT).forEach(w=>wp.push({x:w.x,z:w.z}));return{wp,mark,order,dist:plen(wp[0],wp.slice(1))}}
/* Chia theo cân nặng: mỗi picker ≤ max kg. Một mặt hàng nhiều cái có thể chia cho nhiều picker. Trả về mảng nhóm (mỗi nhóm = 1 picker) */
function fillKg(s,n,max,force){const wk=x=>wt(x.k)||.001,tot=s.reduce((a,x)=>a+x.q*wk(x),0),tg=tot/n,g=Array.from({length:n},()=>[]);let gi=0,ld=0;
  for(const x of s){let r=x.q;const w=wk(x);
    while(r>0){const last=gi===n-1;let c;
      if(last)c=r;else c=Math.min(r,Math.floor((max-ld)/w+1e-9),Math.max(Math.round((tg-ld)/w),0));
      if(c<=0&&ld===0)c=1;                       /* picker còn trống thì luôn nhận ít nhất 1 cái */
      if(c<=0){gi++;ld=0;continue}
      if(last&&!force&&ld+c*w>max+1e-9)return null;
      g[gi].push({...x,q:c});ld+=c*w;r-=c}}
  return g.filter(a=>a.length)}
function splitKg(stops,max,pool){const s=stops.slice().sort((u,v)=>u.a-v.a||ZS.indexOf(v.z)-ZS.indexOf(u.z)),
    tot=s.reduce((a,x)=>a+x.q*(wt(x.k)||.001),0);
  for(let n=Math.max(1,Math.ceil(tot/max-1e-9));n<=pool;n++){const g=fillKg(s,n,max,false);if(g)return{g,short:0}}
  const need=Math.ceil(tot/max-1e-9);return{g:fillKg(s,pool,max,true),short:Math.max(0,need-pool)}}
function split(stops,n){const s=stops.slice().sort((u,v)=>u.a-v.a||ZS.indexOf(v.z)-ZS.indexOf(u.z));if(n===1)return[s];
  const cost=g=>g.length?plan(g).dist/1.2+g.length*20+g.reduce((a,x)=>a+x.q*wt(x.k),0)*3:0;let best=null,bc=1e9;
  const tryc=cuts=>{const g=[];let a=0;cuts.concat([s.length]).forEach(c=>{g.push(s.slice(a,c));a=c});const m=Math.max(...g.map(cost));if(m<bc){bc=m;best=g}};
  if(n===2)for(let i=1;i<s.length;i++)tryc([i]);else for(let i=1;i<s.length;i++)for(let j=i+1;j<=s.length;j++)tryc([i,j]);
  return best||[s].concat(PKN.slice(1,n).map(()=>[]))}

const T=THREE,holder=$("#cv"),R=new T.WebGLRenderer({antialias:true,alpha:true}),sc=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.1,200);
holder.appendChild(R.domElement);R.setPixelRatio(Math.min(devicePixelRatio,2));
let ang=.55,rad=40,elev=24,drag=null;
const camSet=()=>{cam.position.set(Math.sin(ang)*rad,elev,Math.cos(ang)*rad+1);cam.lookAt(0,1,1.5)};
const fit=()=>{const w=holder.clientWidth||600,h=holder.clientHeight||400;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()};
new ResizeObserver(fit).observe(holder);
holder.onpointerdown=e=>drag=[e.clientX,e.clientY];window.onpointerup=()=>drag=null;
window.onpointermove=e=>{if(drag){ang-=(e.clientX-drag[0])*.008;elev=Math.max(5,Math.min(44,elev+(e.clientY-drag[1])*.05));drag=[e.clientX,e.clientY];camSet()}};
holder.addEventListener("wheel",e=>{e.preventDefault();rad=Math.max(14,Math.min(75,rad+e.deltaY*.03));camSet()},{passive:false});
sc.add(new T.HemisphereLight(0xffffff,0xe2e8f0,.95));const dl=new T.DirectionalLight(0xffffff,.55);dl.position.set(6,12,8);sc.add(dl);
const box=(w,h,d,c,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:c}));m.position.set(x,y,z);sc.add(m);return m};
function spr(t,bg,fg,w,h,fs){const cv=document.createElement("canvas");cv.width=256;cv.height=96;const x=cv.getContext("2d");x.fillStyle=bg;x.beginPath();if(x.roundRect)x.roundRect(4,4,248,88,40);else x.rect(4,4,248,88);x.fill();
  x.fillStyle=fg;x.font="bold "+(fs||54)+"px sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText(t,128,50);
  const q=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(cv),transparent:true}));q.scale.set(w,h,1);return q}
/* sàn, tường thấp, vạch lối đi, cửa kho */
box(34,.2,26,0xe5eaf1,0,-.1,1.5);box(.3,1.2,26,0x475569,-17,.5,1.5);box(.3,1.2,26,0x475569,17,.5,1.5);box(26.4,1.2,.3,0x475569,-3.8,.5,-11.5);box(3.4,1.2,.3,0x475569,15.3,.5,-11.5);
SX.forEach(x=>box(.14,.02,19,0xaab4c2,x+1.5,.02,.8));box(26,.02,.14,0xaab4c2,0,.02,ZF);box(26,.02,.14,0xaab4c2,0,.02,ZB);
/* cửa vào (trước, bên trái) và cửa ra (sau, bên phải) */
function door(pt,zf,pad,fr,txt,sz){box(2.2,.03,1.5,pad,pt.x,.02,pt.z);[-1.1,1.1].forEach(o=>box(.2,2.6,.2,fr,pt.x+o,1.3,zf));box(2.6,.2,.2,fr,pt.x,2.6,zf);
  const d=spr(txt,"#ffffff","#111827",1.8,.68);d.position.set(pt.x,3.2,zf);sc.add(d)}
door(DEP,13.4,0x86efac,0x16a34a,"CỬA VÀO");door(OUT,-11.5,0xfca5a5,0xdc2626,"CỬA RA");
/* kệ: cột, ván, thùng hàng */
const cell={},BASE=0xc9d2de,DIM=0xe3e8ef;   /* BASE: thùng bình thường; DIM: hàng không cần lấy khi đã có lộ trình (nhạt, lùi ra sau) */
SX.forEach((x,ai)=>{
  [8.5,5.5,2.5,-.5,-3.5,-6.5].forEach(z=>[-1,1].forEach(o=>box(.12,5.1,.12,0x0f172a,x+o,2.55,z)));
  [.1,1.3,2.5,3.7,4.9].forEach(y=>box(2.3,.1,15.2,0x334155,x,y,1));
  const t=spr("Khu "+"ABCDE"[ai],"#ffffff","#111827",2.4,.9);t.position.set(x,6,1);sc.add(t)});
function label(t){const c=document.createElement("canvas");c.width=128;c.height=48;const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,128,48);g.fillStyle="#111827";g.font="bold 30px sans-serif";g.textAlign="center";g.fillText(t,64,36);return new T.CanvasTexture(c)}
P.forEach(p=>{const x=SX[p[3]-1],y=.65+(p[4]-1)*1.2,z=ZS[p[5]-1],m=box(1.7,1,2.2,BASE,x,y,z);cell[p[0]]=m;
  box(1.72,.14,2.22,0xffffff,x,y,z);
  const l=new T.Mesh(new T.PlaneGeometry(1.4,.52),new T.MeshBasicMaterial({map:label(p[0])}));l.position.set(x+.87,y,z);l.rotation.y=Math.PI/2;sc.add(l)});
/* nhân viên tròn xinh */
function fig(p){const g=new T.Group(),M=c=>new T.MeshLambertMaterial({color:c}),
  S=(r,c,x,y,z,a,b,d)=>{const m=new T.Mesh(new T.SphereGeometry(r,24,16),M(c));m.position.set(x,y,z);m.scale.set(a||1,b||1,d||1);g.add(m)};
  S(.55,p.c,0,.6,0,1,.92,1);S(.5,0xffe6d5,0,1.5,0);
  S(.06,0x111827,-.17,1.55,.46);S(.06,0x111827,.17,1.55,.46);
  S(.09,0xfca5a5,-.3,1.42,.4,1,.6,.5);S(.09,0xfca5a5,.3,1.42,.4,1,.6,.5);
  S(.14,0xffe6d5,-.58,.65,.05);S(.14,0xffe6d5,.58,.65,.05);
  S(.16,0x374151,-.22,.1,.12,1,.6,1.3);S(.16,0x374151,.22,.1,.12,1,.6,1.3);
  const hat=new T.Mesh(new T.SphereGeometry(.53,24,12,0,Math.PI*2,0,Math.PI/2),M(p.c));hat.position.y=1.62;g.add(hat);S(.12,0xffffff,0,2.17,0);
  const sm=new T.Mesh(new T.TorusGeometry(.09,.017,8,16,Math.PI),M(0x111827));sm.position.set(0,1.42,.49);sm.rotation.z=Math.PI;g.add(sm);
  const sh=new T.Mesh(new T.CircleGeometry(.7,24),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.4}));sh.rotation.x=-Math.PI/2;sh.position.y=.02;g.add(sh);
  const nm=spr(p.n,p.h,p.fg,1.5,.56);nm.position.y=2.75;g.add(nm);g.visible=false;sc.add(g);return g}
PKN.forEach(p=>p.f=fig(p));
/* mũi tên chỉ hướng đi trên sàn */
const lat=(a,b,off)=>{const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz)||1;return[-dz/L*off,dx/L*off]};   /* độ lệch ngang: mỗi picker một làn, đi chung lối vẫn thấy từng đường */
function arrows(wp,color,j,n){const out=[],off=(j-((n||1)-1)/2)*.55;for(let i=1;i<wp.length;i++){const a=wp[i-1],b=wp[i],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);if(L<.8)continue;const[ox,oz]=lat(a,b,off);
  const k2=Math.max(1,Math.round(L/2.2));for(let k=0;k<k2;k++){const t=(k+.5)/k2,o=new T.Object3D(),m=new T.Mesh(new T.ConeGeometry(.2,.5,12),new T.MeshBasicMaterial({color:0xffffff}));
    m.rotation.x=Math.PI/2;o.add(m);o.position.set(a.x+dx*t+ox,.2+j*.012,a.z+dz*t+oz);o.rotation.y=Math.atan2(dx,dz);sc.add(o);out.push(o)}}return out}
function ribbon(wp,color,j,n){const out=[],off=(j-((n||1)-1)/2)*.55;for(let i=1;i<wp.length;i++){const a=wp[i-1],b=wp[i],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);if(L<.01)continue;const[ox,oz]=lat(a,b,off);
  [[.66,0x0f172a,.05],[.4,color,.075]].forEach(([w,c,y])=>{const m=new T.Mesh(new T.BoxGeometry(w,.03,L+.5),new T.MeshBasicMaterial({color:c}));m.position.set((a.x+b.x)/2+ox,y+j*.012,(a.z+b.z)/2+oz);m.rotation.y=Math.atan2(dx,dz);sc.add(m);out.push(m)})}return out}
/* nhãn điểm lấy: số thứ tự to trong vòng tròn màu picker, bên phải là mã hàng và số lượng */
function tag(i,txt,p){const cv=document.createElement("canvas");cv.width=400;cv.height=120;const x=cv.getContext("2d");
  x.fillStyle="#ffffff";x.beginPath();if(x.roundRect)x.roundRect(4,4,392,112,56);else x.rect(4,4,392,112);x.fill();x.lineWidth=8;x.strokeStyle=p.h;x.stroke();
  x.fillStyle=p.h;x.beginPath();x.arc(62,60,44,0,7);x.fill();x.fillStyle=p.fg;x.font="bold 54px sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText(String(i),62,63);
  let fs=46;x.font="bold "+fs+"px sans-serif";while(x.measureText(txt).width>248&&fs>24){fs-=2;x.font="bold "+fs+"px sans-serif"}x.fillStyle="#0f172a";x.textAlign="left";x.fillText(txt,122,62);
  const q=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(cv),transparent:true}));q.scale.set(2.7,.81,1);return q}
function rPkl(){const on=PKN.map((p,i)=>{const e=$("#pk-"+i);return e?e.checked:true});$("#pkl").innerHTML=PKN.map((p,i)=>'<label><span class="dot" style="background:'+p.h+'"></span> <input type="checkbox" id="pk-'+i+'" '+(on[i]?"checked":"")+"> "+p.n+"</label>").join("")}rPkl();
const stepLi=(o,pi,n)=>'<li class="pi" id="s-'+pi+"-"+o.k+'"><span class="no">'+n+'</span><div class="bd"><div class="nm"><b class="sku">'+o.k+"</b>"+esc(o.p[1])+'</div><div class="loc"><span class="lc z">Khu '+"ABCDE"[o.p[3]-1]+'</span><span class="lc">Tầng '+o.p[4]+'</span><span class="lc">Vị trí '+o.p[5]+'</span><span class="lc">'+(o.p[8]*o.q).toFixed(1)+' kg</span></div></div><div class="qty">×'+o.q+"<small>"+esc(o.p[7])+'</small></div><span class="chk" aria-hidden="true"></span></li>';
let LASTG=[],RUN=[],LN=[],ND={},last=0,fined=true,PV=false,OVR=null;
function launch(count){
  P.forEach(p=>cell[p[0]].material.emissive.setHex(0));
  RUN.forEach((r,j)=>{r.i=1;r.pause=0;r.count=count;r.p.f.visible=true;r.p.f.position.set(r.wp[0].x,0,r.wp[0].z+j*.5);PKD||$$("#steps li").forEach(l=>l.classList.remove("done"))});
  fined=!RUN.length;
}
$("#go").onclick=()=>{
  ND={};if(OVR){Object.assign(ND,OVR);OVR=null;lastCodes=""}else if(FIXED){Object.assign(ND,FIXED)}else{const codes=$$("#ol input:checked").map(i=>i.value);lastCodes=codes.join(", ");
    ORD.filter(o=>codes.includes(o.c)).forEach(o=>Object.entries(o.it).forEach(([k,v])=>ND[k]=(ND[k]||0)+v))}
  const ks=Object.keys(ND),act=PKN.map((p,i)=>$("#pk-"+i).checked?i:-1).filter(i=>i>=0);
  if(!ks.length){$("#rs").textContent="Chọn ít nhất một đơn đã xác nhận.";return}
  if(!act.length){$("#rs").textContent="Chọn ít nhất một Picker.";return}
  P.forEach(p=>cell[p[0]].material.color.setHex(ND[p[0]]?BASE:DIM));   /* hàng không cần lấy nhạt đi; hàng cần lấy được tô màu picker bên dưới */
  const stops=ks.map(k=>{const p=P.find(x=>x[0]===k);return{k,x:SX[p[3]-1]+1.5,z:ZS[p[5]-1],a:p[3],p,q:ND[k]}});
  const sp=PKD?{g:[stops],short:0}:splitKg(stops,MK(),act.length),grp=sp.g;LASTG=grp;LN.forEach(l=>sc.remove(l));LN=[];PKN.forEach(p=>p.f.visible=false);RUN=[];
  ALG.ops=0;let html="",td=0;
  act.slice(0,grp.length).forEach((pi,j)=>{const p=PKN[pi],g=grp[j];
    if(!g.length){html+='<div class="card"><h3><span class="dot" style="background:'+p.h+'"></span> '+p.n+'</h3><p class="mute">Không được giao điểm lấy nào.</p></div>';return}
    const pl=plan(g),q=g.reduce((a,x)=>a+x.q,0),kg=g.reduce((a,x)=>a+x.q*wt(x.k),0),tm=pl.dist/1.2+g.length*20+kg*3;td+=pl.dist;
    if(!PV){PS[p.n].runs++;PS[p.n].dist+=pl.dist;PS[p.n].time+=tm}
    LN.push(...ribbon(pl.wp,p.c,j,grp.length),...arrows(pl.wp,p.c,j,grp.length));pl.order.forEach((o,i)=>{cell[o.k].material.color.setHex(p.c);const q=tag(i+1,o.k+" ×"+o.q,p);q.position.copy(cell[o.k].position);q.position.y+=1.15;q.material.depthTest=false;q.renderOrder=10;sc.add(q);LN.push(q);
      const eg=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.86,1.16,2.36)),new T.LineBasicMaterial({color:p.c}));eg.position.copy(cell[o.k].position);sc.add(eg);LN.push(eg)});
    RUN.push({p,wp:pl.wp,mark:pl.mark,i:1,pause:0,count:true,q:Object.fromEntries(g.map(x=>[x.k,x.q]))});
    const sty="--pc:"+p.h+";--pcf:"+p.fg,list='<ul class="pick" style="'+sty+'">'+pl.order.map((o,i)=>stepLi(o,pi,i+1)).join("")+"</ul>";
    if(PKD){html=list;$("#pkhead").innerHTML='<div class="pkh" style="'+sty+'"><div class="pkt">Cần lấy '+g.length+" mặt hàng</div><div class=\"mute\">"+q+" sản phẩm · "+kg.toFixed(1)+" kg"+(PKD.o?" · Đơn "+esc(PKD.o):"")+'</div><div style="margin-top:6px">Lấy theo thứ tự 1 → '+g.length+" (đã xếp để đi ít nhất). Lấy xong chạm vào dòng đó để đánh dấu ✓.</div></div>";return}
    html+='<div class="card pcard" style="'+sty+'"><h3><span class="dot" style="background:'+p.h+'"></span> '+esc(p.n)+'</h3><p class="mute">'+g.length+" điểm, "+q+" sản phẩm, "+kg.toFixed(1)+" kg"+(kg>MK()+1e-9&&!PKD?" (vượt "+MK()+" kg mỗi picker, hãy thêm picker)":"")+", "+pl.dist.toFixed(1)+" m, dự kiến "+fmt(tm)+"</p>"+lk(p,g)+list+"</div>"});
  $("#lg").innerHTML=RUN.map(r=>'<span class="lgi"><span class="dot" style="background:'+r.p.h+'"></span>'+esc(r.p.n)+"</span>").join("")+'<span class="mute">Thùng tô màu = hàng cần lấy · số = thứ tự ghé · mũi tên trắng = chiều đi</span>';
  $("#steps").innerHTML=html;$$("[data-lk]").forEach(b=>b.onclick=()=>cp(b.dataset.lk,b));rstDone();
  $("#rs").textContent="["+ALG.names[ALG.cur]+": "+ALG.ops+" bước] "+(sp.short?"Cần thêm "+sp.short+" picker nữa (mỗi người tối đa "+MK()+" kg), hiện đang chia quá tải. ":"")+"Đã chia "+ks.length+" mặt hàng cho "+RUN.length+" Picker làm cùng lúc (mỗi người tối đa "+MK()+" kg), vào từ cửa vào và ra ở cửa ra. Tổng quãng đường theo mô hình: "+td.toFixed(1)+" m. Đây là lộ trình gợi ý bằng heuristic, các Picker có thể dùng chung lối đi.";
  RUN.forEach(r=>r.pi=PKN.indexOf(r.p));launch(!PV);PV=false;rKpi();
};
$("#rp").onclick=()=>{if(RUN.length)launch(false)};
function goRoute(nd,codes){$$("aside button").find(b=>b.dataset.p==="route").click();if(codes)$$("#ol input").forEach(i=>i.checked=codes.includes(i.value));OVR=nd||null;PV=false;$("#go").click()}
function autoRoute(){if(!ORD.some(o=>o.st==="Đã xác nhận"))return;
  if(RUN.length&&!fined){$("#rs").textContent="Có đơn mới vừa xác nhận. Bấm “Tính lộ trình và chạy” để thêm vào lộ trình.";return}
  PV=true;$("#go").click()}
$("#rt-out").onclick=()=>{const{m,bad}=lines("out");if(bad||!Object.keys(m).length){$("#fm-out").textContent="Thêm ít nhất một mặt hàng với số lượng hợp lệ để xem lộ trình.";return}goRoute(m)};
function tick(t){requestAnimationFrame(tick);if(PKD&&!document.body.classList.contains("map")){last=t;return}   /* picker chưa mở sơ đồ thì không vẽ 3D cho đỡ tốn pin */
  const dt=Math.min((t-last)/1000,.05)*(+$("#sp").value||1);last=t;let fin=true;
  RUN.forEach(r=>{const f=r.p.f;if(r.i>=r.wp.length)return;fin=false;let mv=false;
    if(r.pause>0)r.pause-=dt;
    else{const w=r.wp[r.i],dx=w.x-f.position.x,dz=w.z-f.position.z,d=Math.hypot(dx,dz),s=7*dt;
      if(d<=s){f.position.set(w.x,0,w.z);const k=r.mark[r.i];
        if(k){cell[k].material.emissive.setHex(0x555555);const li=$("#s-"+r.pi+"-"+k);if(li&&!PKD)li.classList.add("done");if(r.count){PS[r.p.n].stops++;PS[r.p.n].qty+=r.q[k];PS[r.p.n].kg=(PS[r.p.n].kg||0)+r.q[k]*wt(k);rKpi()}r.pause=.9}r.i++}
      else{f.position.x+=dx/d*s;f.position.z+=dz/d*s;f.rotation.y=Math.atan2(dx,dz);mv=true}}
    f.position.y=mv?Math.abs(Math.sin(t/110))*.15:0;f.scale.y=mv?1+Math.sin(t/55)*.04:1});
  if(RUN.length&&fin&&!fined){fined=true;$("#rs").textContent="Tất cả Picker đã hoàn thành. Lộ trình là gợi ý bằng heuristic, chưa chắc tối ưu tuyệt đối."}
  R.render(sc,cam)}
camSet();fit();requestAnimationFrame(tick);

/* ---------- Chọn thuật toán và so sánh 5 thuật toán trên cùng một lộ trình ---------- */
try{const a=localStorage.getItem("sw_algo");if(ALG.names[a]){ALG.cur=a;$("#al").value=a}}catch(e){}
$("#al").onchange=()=>{ALG.cur=$("#al").value;try{localStorage.setItem("sw_algo",ALG.cur)}catch(e){}if(RUN.length&&!PKD)$("#go").click()};
$("#ca").onclick=()=>{const el=$("#cmp");if(!LASTG.length){el.innerHTML='<p class="mute">Bấm “Tính lộ trình và chạy” trước, rồi so sánh.</p>';return}
  const keep=ALG.cur,rows=Object.keys(ALG.names).map(a=>{ALG.cur=a;ALG.resetCache();ALG.ops=0;const t0=performance.now();let d=0;LASTG.forEach(g=>{if(g.length)d+=plan(g).dist});return{a,d,ops:ALG.ops,ms:performance.now()-t0}});
  ALG.cur=keep;ALG.resetCache();const best=Math.min(...rows.map(r=>r.d));
  el.innerHTML='<div class="card tw"><h3>So sánh 5 thuật toán trên lộ trình hiện tại</h3><table><tr><th>Thuật toán<th>Tổng quãng đường<th>Số bước xử lý<th>Thời gian chạy</tr>'
   +rows.map(r=>"<tr><td><b>"+ALG.names[r.a]+"</b><td>"+r.d.toFixed(1)+" m"+(Math.abs(r.d-best)<.05?' <span class="badge first">Ngắn nhất</span>':"")+"<td>"+r.ops+"<td>"+r.ms.toFixed(1)+" ms</tr>").join("")
   +'</table><p class="mute">Kho là mạng lối đi nên các thuật toán đều ra cùng quãng đường ngắn nhất; khác nhau ở số bước xử lý. Thứ tự ghé các điểm vẫn chọn theo điểm gần nhất tiếp theo, rồi dùng thuật toán để tìm đường giữa từng cặp điểm.</p></div>'};
