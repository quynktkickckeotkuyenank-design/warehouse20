/* ---------- 3D ---------- */
const SX=[-12.5,-7.5,-2.5,2.5,7.5,12.5],ZS=[7,4,1,-2,-5],ZF=10.4,ZB=-8.6,DEP={x:SX[0]+1.5,z:ZF,a:0},OUT={x:SX[5]+1.5,z:ZB,a:-1};
/* ---------- Picker theo tên + link riêng cho từng picker ---------- */
const PAL=[[0xff7aa8,"#ff9fc0"],[0x5fd3a0,"#9be8c6"],[0xa78bff,"#c9b9ff"],[0xffb35c,"#ffd09a"],[0x7fd1e8,"#b5e6f3"],[0xe8c547,"#f3de8a"]];
const cleanName=s=>String(s==null?"":s).replace(/[<>&"'`\\]/g,"").trim().slice(0,20);
const enc=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const dec=t=>JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g,"+").replace(/_/g,"/")))));
let PKD=null,PKBAD=false,FIXED=null,lastCodes="";
if(location.hash.startsWith("#p=")){try{const d=dec(location.hash.slice(3)),s={};
  Object.entries(d.s||{}).forEach(([k,v])=>{if(P.some(p=>p[0]===k)&&Number.isInteger(v)&&v>0&&v<=9999)s[k]=v});
  if(!Object.keys(s).length)throw 0;PKD={n:cleanName(d.n)||"Picker",i:(((d.i|0)%6)+6)%6,o:String(d.o||"").replace(/[^A-Za-z0-9, ]/g,"").slice(0,80),s};FIXED=s}catch(e){PKBAD=true}}
let SAVED=null;try{SAVED=JSON.parse(localStorage.getItem("sw_pickers")||"null")}catch(e){}
const nm0=PKD?[PKD.n]:(Array.isArray(SAVED)&&SAVED.length?SAVED.map(cleanName).filter(Boolean):["An","Bình","Chi"]);
const PKN=(nm0.length?nm0:["An"]).slice(0,12).map((n,i)=>{const ci=PKD?PKD.i:i%6;return{n,ci,c:PAL[ci][0],h:PAL[ci][1]}});
const PS={},psInit=n=>PS[n]={runs:0,stops:0,qty:0,dist:0,time:0};PKN.forEach(p=>psInit(p.n));
const saveP=()=>{if(PKD)return;try{localStorage.setItem("sw_pickers",JSON.stringify(PKN.map(p=>p.n)))}catch(e){}};
let lk=(p,g)=>{const o={v:1,n:p.n,i:p.ci,s:{},o:lastCodes};g.forEach(x=>o.s[x.k]=x.q);const u=location.href.split("#")[0]+"#p="+enc(o);
  return'<div class="row" style="margin:6px 0"><input readonly value="'+u+'" style="flex:1;min-width:140px;font-size:12px" onclick="this.select()"><button class="b alt" data-lk="'+u+'">Sao chép link cho '+p.n+"</button></div>"+(location.protocol==="file:"?'<p class="mute">Bạn đang mở file trên máy nên link này chỉ chạy trên máy bạn. Hãy đưa web lên mạng rồi tính lại để lấy link dùng được.</p>':"")};
function cp(u,b){const t=b.textContent;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>{b.textContent="Đã sao chép ✓";setTimeout(()=>{b.textContent=t},1800)}).catch(()=>prompt("Sao chép link này:",u))}
function rPkT(){$("#pkt").innerHTML="<tr><th>Picker<th>Lượt chạy<th>Điểm đã lấy<th></tr>"+PKN.map((p,i)=>'<tr><td><span class="dot" style="background:'+p.h+'"></span> <b>'+p.n+"</b><td>"+PS[p.n].runs+"<td>"+PS[p.n].stops+'<td><button class="b alt" data-pd="'+i+'">Xóa</button></tr>').join("")}
$("#pka").onclick=()=>{const n=cleanName($("#pkn").value),m=t=>{$("#pkm").textContent=t};
  if(!n)return m("Hãy nhập tên picker.");if(PKN.some(p=>p.n.toLowerCase()===n.toLowerCase()))return m("Tên này đã có.");if(PKN.length>=12)return m("Tối đa 12 picker.");
  const used=new Set(PKN.map(p=>p.ci)),f=[0,1,2,3,4,5].find(x=>!used.has(x)),ci=f===undefined?PKN.length%6:f,p={n,ci,c:PAL[ci][0],h:PAL[ci][1]};
  p.f=fig(p);PKN.push(p);psInit(n);saveP();$("#pkn").value="";m("Đã thêm "+n+".");rPkl();rPkT();rKpi()};
$("#pkn").onkeydown=e=>{if(e.key==="Enter")$("#pka").click()};
$("#pkt").onclick=e=>{const b=e.target.closest("[data-pd]");if(!b)return;const i=+b.dataset.pd,p=PKN[i];
  if(PKN.length<=1){$("#pkm").textContent="Cần giữ lại ít nhất 1 picker.";return}
  RUN=RUN.filter(r=>r.p!==p);sc.remove(p.f);PKN.splice(i,1);delete PS[p.n];saveP();rPkl();rPkT();rKpi();$("#pkm").textContent="Đã xóa "+p.n+"."};
/* màn hình riêng của picker: chỉ lộ trình của mình, chạm để tích đã lấy */
const dk=()=>"sw_done_"+location.hash;
function sveDone(){try{localStorage.setItem(dk(),JSON.stringify($$("#steps li.done").map(l=>l.id)))}catch(e){}}
function rstDone(){if(!PKD)return;try{JSON.parse(localStorage.getItem(dk())||"[]").forEach(id=>{const l=document.getElementById(id);if(l)l.classList.add("done")})}catch(e){}}
const pgUpd=()=>{if(!PKD)return;const a=$$("#steps li"),d=$$("#steps li.done"),e=$("#pg");e.style.display=a.length?"block":"none";
  e.innerHTML="<b>Đã lấy "+d.length+" / "+a.length+' điểm</b><div class="bar" style="margin-top:6px;width:'+(a.length?d.length/a.length*100:0)+'%;background:var(--mi)"></div>'+(a.length&&d.length===a.length?"<p>Hoàn thành lộ trình, ra cửa ra nhé!</p>":"")};
new MutationObserver(pgUpd).observe($("#steps"),{subtree:true,childList:true,attributes:true});
$("#steps").onclick=e=>{const li=e.target.closest("li");if(!PKD||!li)return;li.classList.toggle("done");sveDone()};
function startPicker(){document.body.classList.add("pk");$$("section").forEach(s=>s.classList.toggle("on",s.id==="p-route"));const h=$("#p-route h1");
  if(PKBAD){h.textContent="Link lộ trình không hợp lệ";$("#rs").textContent="Link bị lỗi hoặc bị cắt ngắn. Hãy nhờ admin gửi lại link.";return}
  h.textContent="Lộ trình của "+PKN[0].n;document.title="Lộ trình của "+PKN[0].n+" – Smart Warehouse";fit();$("#go").click();
  $("#rs").textContent="Đơn: "+(PKD.o||"–")+". Đi theo thứ tự các điểm bên dưới, chạm vào từng dòng để đánh dấu đã lấy. Hình 3D chỉ mô phỏng đường đi."}
const seg=(p,q)=>{if(p.a===q.a)return[q];const v=Z=>[{x:p.x,z:Z},{x:q.x,z:Z},q],f=v(ZF),b=v(ZB);return plen(p,f)<=plen(p,b)?f:b};
const plen=(p,pts)=>{let l=0,c=p;pts.forEach(w=>{l+=Math.hypot(w.x-c.x,w.z-c.z);c=w});return l};
function plan(g){let left=g.slice(),cur=DEP,wp=[{x:DEP.x,z:DEP.z}],mark={},order=[];
  while(left.length){let b=null,bl=1e9;left.forEach(q=>{const l=plen(cur,seg(cur,q));if(l<bl){bl=l;b=q}});
    seg(cur,b).forEach(w=>wp.push({x:w.x,z:w.z}));mark[wp.length-1]=b.k;order.push(b);cur=b;left=left.filter(q=>q!==b)}
  seg(cur,OUT).forEach(w=>wp.push({x:w.x,z:w.z}));return{wp,mark,order,dist:plen(wp[0],wp.slice(1))}}
function split(stops,n){const s=stops.slice().sort((u,v)=>u.a-v.a||ZS.indexOf(v.z)-ZS.indexOf(u.z)),m=s.length;
  /* chia dãy điểm lấy (đã xếp theo khu/ô) thành n đoạn liên tiếp sao cho picker nặng việc nhất vẫn nhẹ nhất có thể.
     Thời gian 1 picker = quãng đường/1,2 m/s + 20 giây mỗi điểm + 2 giây mỗi kg khuân vác */
  if(n<=1||m<=1)return[s].concat(Array.from({length:Math.max(0,n-1)},()=>[]));
  const memo={},cost=(i,j)=>{const k=i+"_"+j;if(memo[k]!==undefined)return memo[k];const g=s.slice(i,j);return memo[k]=g.length?plan(g).dist/1.2+g.length*20+g.reduce((a,x)=>a+x.p[8]*x.q,0)*2:0};
  const K=Math.min(n,m),INF=1e18,dp=[],cut=[];
  for(let g=1;g<=K;g++){dp[g]=Array(m+1).fill(INF);cut[g]=Array(m+1).fill(0);
    for(let j=g;j<=m;j++){if(g===1){dp[1][j]=cost(0,j);continue}
      for(let i=g-1;i<j;i++){const v=Math.max(dp[g-1][i],cost(i,j));if(v<dp[g][j]){dp[g][j]=v;cut[g][j]=i}}}}
  const out=[];let j=m;for(let g=K;g>=1;g--){const i=cut[g][j];out.unshift(s.slice(i,j));j=i}
  while(out.length<n)out.push([]);return out}

const ZC=[0xffc078,0xfff07a,0xe7a8ff,0x8fe3c6,0xff9db8,0x9fd8ff];
const T=THREE,holder=$("#cv"),R=new T.WebGLRenderer({antialias:true,alpha:true}),sc=new T.Scene(),cam=new T.PerspectiveCamera(40,1,.1,400);
holder.appendChild(R.domElement);R.setPixelRatio(Math.min(devicePixelRatio,2));
let ang=.55,rad=44,elev=26,drag=null;
const camSet=()=>{cam.position.set(Math.sin(ang)*rad,elev,Math.cos(ang)*rad+1);cam.lookAt(0,0,1)};
const fit=()=>{const w=holder.clientWidth||600,h=holder.clientHeight||400;R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()};
new ResizeObserver(fit).observe(holder);
holder.onpointerdown=e=>drag=[e.clientX,e.clientY];window.onpointerup=()=>drag=null;
window.onpointermove=e=>{if(drag){ang-=(e.clientX-drag[0])*.008;elev=Math.max(4,Math.min(46,elev+(e.clientY-drag[1])*.05));drag=[e.clientX,e.clientY];camSet()}};
holder.addEventListener("wheel",e=>{e.preventDefault();rad=Math.max(14,Math.min(85,rad+e.deltaY*.04));camSet()},{passive:false});
sc.add(new T.HemisphereLight(0xffffff,0xffd9e8,.95));const dl=new T.DirectionalLight(0xffffff,.55);dl.position.set(6,12,8);sc.add(dl);
const box=(w,h,d,c,x,y,z)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color:c}));m.position.set(x,y,z);sc.add(m);return m};
function spr(t,bg,fg,w,h){const cv=document.createElement("canvas");cv.width=256;cv.height=96;const x=cv.getContext("2d");x.fillStyle=bg;x.beginPath();if(x.roundRect)x.roundRect(4,4,248,88,40);else x.rect(4,4,248,88);x.fill();
  x.fillStyle=fg;x.font="bold 54px sans-serif";x.textAlign="center";x.textBaseline="middle";x.fillText(t,128,50);
  const q=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(cv),transparent:true}));q.scale.set(w,h,1);return q}
/* sàn, tường thấp, vạch lối đi, cửa kho */
const WL=0x8a7fa8,wall=(w,d,x,z)=>box(w,1.2,d,WL,x,.5,z);
box(36,.2,23,0xd8d0e6,0,-.1,1);wall(.3,23,-18,1);wall(.3,23,18,1);
wall(30.2,.3,-2.9,-10.5);wall(2.2,.3,16.9,-10.5);wall(5.8,.3,-15.1,12.5);wall(27.8,.3,4.1,12.5);
SX.forEach((x,i)=>box(4.2,.03,19.6,ZC[i],x+1,.01,1));   /* nền tô màu theo khu */
SX.forEach(x=>box(.14,.03,19,0xf2a93b,x+1.5,.03,.9));box(25,.03,.14,0xf2a93b,1.5,.03,ZF);box(25,.03,.14,0xf2a93b,1.5,.03,ZB);
/* cửa vào (trước, bên trái) và cửa ra (sau, bên phải) */
function door(pt,zf,pad,fr,txt,sz){box(2.2,.03,1.5,pad,pt.x,.02,pt.z);[-1.1,1.1].forEach(o=>box(.2,2.6,.2,fr,pt.x+o,1.3,zf));box(2.6,.2,.2,fr,pt.x,2.6,zf);
  const d=spr(txt,"#ffffff","#3b2a4a",1.8,.68);d.position.set(pt.x,3.2,zf);sc.add(d)}
door(DEP,12.4,0xbff0d8,0x8fe3bf,"CỬA VÀO");door(OUT,-10.4,0xffd2b0,0xffb184,"CỬA RA");
/* kệ: cột, ván, thùng hàng */
const cell={};
SX.forEach((x,ai)=>{
  [8.5,5.5,2.5,-.5,-3.5,-6.5].forEach(z=>[-1,1].forEach(o=>box(.12,4,.12,0xff3d7f,x+o,2,z)));
  [.1,1.3,2.5,3.7].forEach(y=>box(2.3,.14,15.2,0x4a2f93,x,y,1));
  const t=spr("KHU "+ZL[ai],"#ffffff","#4a2f93",1.9,.7);t.position.set(x,5,1);sc.add(t)});
function label(t){const c=document.createElement("canvas");c.width=128;c.height=48;const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,128,48);g.fillStyle="#5a4868";g.font="bold 30px sans-serif";g.textAlign="center";g.fillText(t,64,36);return new T.CanvasTexture(c)}
P.forEach(p=>{const x=SX[p[3]-1],y=.65+(p[4]-1)*1.2,z=ZS[p[5]-1],m=box(1.7,1,2.2,COL[p[2]],x,y,z);cell[p[0]]=m;
  box(1.72,.14,2.22,0xffffff,x,y,z);
  const l=new T.Mesh(new T.PlaneGeometry(1.4,.52),new T.MeshBasicMaterial({map:label(p[0])}));l.position.set(x+.87,y,z);l.rotation.y=Math.PI/2;sc.add(l)});
/* nhân viên tròn xinh */
function fig(p){const g=new T.Group(),M=c=>new T.MeshLambertMaterial({color:c}),
  S=(r,c,x,y,z,a,b,d)=>{const m=new T.Mesh(new T.SphereGeometry(r,24,16),M(c));m.position.set(x,y,z);m.scale.set(a||1,b||1,d||1);g.add(m)};
  S(.55,p.c,0,.6,0,1,.92,1);S(.5,0xffe6d5,0,1.5,0);
  S(.06,0x3b2a4a,-.17,1.55,.46);S(.06,0x3b2a4a,.17,1.55,.46);
  S(.09,0xffa8c4,-.3,1.42,.4,1,.6,.5);S(.09,0xffa8c4,.3,1.42,.4,1,.6,.5);
  S(.14,0xffe6d5,-.58,.65,.05);S(.14,0xffe6d5,.58,.65,.05);
  S(.16,0x6b5a7a,-.22,.1,.12,1,.6,1.3);S(.16,0x6b5a7a,.22,.1,.12,1,.6,1.3);
  const hat=new T.Mesh(new T.SphereGeometry(.53,24,12,0,Math.PI*2,0,Math.PI/2),M(p.c));hat.position.y=1.62;g.add(hat);S(.12,0xffffff,0,2.17,0);
  const sm=new T.Mesh(new T.TorusGeometry(.09,.017,8,16,Math.PI),M(0x3b2a4a));sm.position.set(0,1.42,.49);sm.rotation.z=Math.PI;g.add(sm);
  const sh=new T.Mesh(new T.CircleGeometry(.7,24),new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.4}));sh.rotation.x=-Math.PI/2;sh.position.y=.02;g.add(sh);
  const nm=spr(p.n,p.h,"#3b2a4a",1.5,.56);nm.position.y=2.75;g.add(nm);g.visible=false;sc.add(g);return g}
PKN.forEach(p=>p.f=fig(p));
/* mũi tên chỉ hướng đi trên sàn */
function arrows(wp,color,j){const out=[];for(let i=1;i<wp.length;i++){const a=wp[i-1],b=wp[i],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);if(L<.8)continue;
  const n=Math.max(1,Math.round(L/2));for(let k=0;k<n;k++){const t=(k+.5)/n,o=new T.Object3D(),m=new T.Mesh(new T.ConeGeometry(.24,.6,12),new T.MeshLambertMaterial({color}));
    m.rotation.x=Math.PI/2;o.add(m);o.position.set(a.x+dx*t,.1+j*.02,a.z+dz*t);o.rotation.y=Math.atan2(dx,dz);sc.add(o);out.push(o)}}return out}
function rPkl(){const on=PKN.map((p,i)=>{const e=$("#pk-"+i);return e?e.checked:i<2});$("#pkl").innerHTML=PKN.map((p,i)=>'<label><span class="dot" style="background:'+p.h+'"></span> <input type="checkbox" id="pk-'+i+'" '+(on[i]?"checked":"")+"> "+p.n+"</label>").join("")}rPkl();
let RUN=[],LN=[],ND={},last=0,fined=true,PV=false,OVR=null;
function launch(count){
  P.forEach(p=>cell[p[0]].material.emissive.setHex(0));
  RUN.forEach((r,j)=>{r.i=1;r.pause=0;r.count=count;r.p.f.visible=true;r.p.f.position.set(r.wp[0].x,0,r.wp[0].z+j*.5);PKD||$$("#steps li").forEach(l=>l.className="")});
  fined=!RUN.length;
}
$("#go").onclick=()=>{
  ND={};if(OVR){Object.assign(ND,OVR);OVR=null;lastCodes=""}else if(FIXED){Object.assign(ND,FIXED)}else{const codes=$$("#ol input:checked").map(i=>i.value);lastCodes=codes.join(", ");
    ORD.filter(o=>codes.includes(o.c)).forEach(o=>Object.entries(o.it).forEach(([k,v])=>ND[k]=(ND[k]||0)+v))}
  const ks=Object.keys(ND),act=PKN.map((p,i)=>$("#pk-"+i).checked?i:-1).filter(i=>i>=0);
  if(!ks.length){$("#rs").textContent="Chọn ít nhất một đơn đã xác nhận.";return}
  if(!act.length){$("#rs").textContent="Chọn ít nhất một Picker.";return}
  if(act.length>6){$("#rs").textContent="Mỗi lượt chọn tối đa 6 Picker.";return}
  const stops=ks.map(k=>{const p=P.find(x=>x[0]===k);return{k,x:SX[p[3]-1]+1.5,z:ZS[p[5]-1],a:p[3],p,q:ND[k]}});
  const grp=split(stops,act.length);LN.forEach(l=>sc.remove(l));LN=[];PKN.forEach(p=>p.f.visible=false);RUN=[];
  let html="",td=0;
  act.forEach((pi,j)=>{const p=PKN[pi],g=grp[j];
    if(!g.length){html+='<div class="card"><h3><span class="dot" style="background:'+p.h+'"></span> '+p.n+'</h3><p class="mute">Không được giao điểm lấy nào.</p></div>';return}
    const pl=plan(g),q=g.reduce((a,x)=>a+x.q,0),tm=pl.dist/1.2+g.length*20;td+=pl.dist;
    if(!PV){PS[p.n].runs++;PS[p.n].dist+=pl.dist;PS[p.n].time+=tm}
    const ln=new T.Line(new T.BufferGeometry().setFromPoints(pl.wp.map(w=>new T.Vector3(w.x,.06+j*.03,w.z))),new T.LineBasicMaterial({color:p.c}));sc.add(ln);LN.push(ln);LN.push(...arrows(pl.wp,p.c,j));pl.order.forEach((o,i)=>{const q=spr(String(i+1),p.h,"#3b2a4a",.8,.3);q.position.copy(cell[o.k].position);q.position.y+=.85;sc.add(q);LN.push(q)});
    RUN.push({p,wp:pl.wp,mark:pl.mark,i:1,pause:0,count:true});
    html+='<div class="card"><h3><span class="dot" style="background:'+p.h+'"></span> '+p.n+'</h3><p class="mute">'+g.length+" điểm, "+q+" sản phẩm, "+fkg(g.reduce((a,x)=>a+x.p[8]*x.q,0))+" (khối lượng giả lập), "+pl.dist.toFixed(1)+" m, dự kiến "+fmt(tm)+"</p>"+lk(p,g)+"<ol>"+pl.order.map(o=>'<li id="s-'+pi+"-"+o.k+'"><b>'+o.k+"</b> "+esc(o.p[1])+" ×"+o.q+" · "+loc(o.k)+" · "+fkg(o.p[8]*o.q)+"</li>").join("")+"</ol></div>"});
  $("#steps").innerHTML=html;$$("[data-lk]").forEach(b=>b.onclick=()=>cp(b.dataset.lk,b));rstDone();
  $("#rs").textContent="Đã chia "+ks.length+" điểm lấy cho "+RUN.length+" Picker, vào từ cửa vào và ra ở cửa ra. Tổng quãng đường theo mô hình: "+td.toFixed(1)+" m. Đây là lộ trình gợi ý bằng heuristic, các Picker có thể dùng chung lối đi.";
  RUN.forEach(r=>r.pi=PKN.indexOf(r.p));launch(!PV);PV=false;rKpi();
};
$("#rp").onclick=()=>{if(RUN.length)launch(false)};
function goRoute(nd,codes){$$("aside button").find(b=>b.dataset.p==="route").click();if(codes)$$("#ol input").forEach(i=>i.checked=codes.includes(i.value));OVR=nd||null;PV=false;$("#go").click()}
function autoRoute(){if(!ORD.some(o=>o.st==="Đã xác nhận"))return;
  if(RUN.length&&!fined){$("#rs").textContent="Có đơn mới vừa xác nhận. Bấm “Tính lộ trình và chạy” để thêm vào lộ trình.";return}
  PV=true;$("#go").click()}
$("#rt-out").onclick=()=>{const{m,bad}=lines("out");if(bad||!Object.keys(m).length){$("#fm-out").textContent="Thêm ít nhất một mặt hàng với số lượng hợp lệ để xem lộ trình.";return}goRoute(m)};
function tick(t){requestAnimationFrame(tick);const dt=Math.min((t-last)/1000,.05)*(+$("#sp").value||1);last=t;let fin=true;
  RUN.forEach(r=>{const f=r.p.f;if(r.i>=r.wp.length)return;fin=false;let mv=false;
    if(r.pause>0)r.pause-=dt;
    else{const w=r.wp[r.i],dx=w.x-f.position.x,dz=w.z-f.position.z,d=Math.hypot(dx,dz),s=7*dt;
      if(d<=s){f.position.set(w.x,0,w.z);const k=r.mark[r.i];
        if(k){cell[k].material.emissive.setHex(r.p.c);const li=$("#s-"+r.pi+"-"+k);if(li&&!PKD)li.className="done";if(r.count){PS[r.p.n].stops++;PS[r.p.n].qty+=ND[k];rKpi()}r.pause=.9}r.i++}
      else{f.position.x+=dx/d*s;f.position.z+=dz/d*s;f.rotation.y=Math.atan2(dx,dz);mv=true}}
    f.position.y=mv?Math.abs(Math.sin(t/110))*.15:0;f.scale.y=mv?1+Math.sin(t/55)*.04:1});
  if(RUN.length&&fin&&!fined){fined=true;$("#rs").textContent="Tất cả Picker đã hoàn thành. Lộ trình là gợi ý bằng heuristic, chưa chắc tối ưu tuyệt đối."}
  R.render(sc,cam)}
camSet();fit();requestAnimationFrame(tick);

