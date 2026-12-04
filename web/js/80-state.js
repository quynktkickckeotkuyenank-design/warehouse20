/* ---------- Lưu dữ liệu: máy chủ (nếu có) hoặc trình duyệt. Tải lại trang không mất đơn, kho, phiếu ---------- */
let BOOTED=false,ST_MODE="local",ST_LAST="",ST_PK=null;   /* ST_PK: danh sách picker đã lưu trên máy chủ (giữ nguyên khi mở bằng link picker) */
const ST_KEY="sw-state-v2";
const stSnap=()=>({v:2,PK:PKD?ST_PK:PKN.map(p=>({n:p.n,ci:p.ci})),ORD,LOT,PNS,PXS,MSG:MSG.slice(-300),pc,xc,PS,after:LIVE.after,chat:LIVE.chat});
const seedLot=p=>[{id:"TON-"+p[0],d:"2026-11-01",q:p[6],q0:p[6],src:"Tồn đầu kỳ (file CSV)"}];
function stApply(s){
  if(Array.isArray(s.PK)&&s.PK.length){ST_PK=s.PK;if(!PKD)setPickers(s.PK)}
  ORD.splice(0,ORD.length,...(s.ORD||[]));ORD.forEach(o=>{if(o.st==="Chờ đóng gói")o.st="Đã hoàn thành"});
  Object.keys(LOT).forEach(k=>delete LOT[k]);Object.assign(LOT,s.LOT||{});P.forEach(p=>{if(!LOT[p[0]])LOT[p[0]]=seedLot(p)});
  PNS.splice(0,PNS.length,...(s.PNS||[]));PXS.splice(0,PXS.length,...(s.PXS||[]));
  MSG.splice(0,MSG.length,...(s.MSG||[]));pc=s.pc||0;xc=s.xc||0;
  Object.keys(PS).forEach(k=>delete PS[k]);Object.assign(PS,s.PS||{});PKN.forEach(p=>{if(!PS[p.n])psInit(p.n)});
  LIVE.after=s.after||0;LIVE.chat=s.chat||"";LIVE.sent=MSG.length;
}
async function stPersist(obj,keep){
  if(ST_MODE==="server"){
    try{await fetch("/api/state",{method:"POST",credentials:"same-origin",keepalive:!!keep,headers:{"Content-Type":"application/json","X-CSRF":API.csrf},body:JSON.stringify({state:obj})})}catch(e){}
  }else{try{if(obj)localStorage.setItem(ST_KEY,JSON.stringify(obj));else localStorage.removeItem(ST_KEY)}catch(e){}}
}
function stSave(keep){if(!BOOTED)return;const o=stSnap(),j=JSON.stringify(o);if(j===ST_LAST)return;ST_LAST=j;stPersist(o,keep)}
function stLogin(){return new Promise(res=>{
  const L=$("#lock");L.classList.add("on");
  const go=async()=>{const r=await api("/api/login",{username:$("#lk-us").value,password:$("#lk-pw").value});if(r.ok){L.classList.remove("on");$("#lk-pw").value="";res()}else $("#lk-m").textContent=r.error||"Không đăng nhập được"};
  $("#lk-go").onclick=go;$("#lk-pw").onkeydown=e=>{if(e.key==="Enter")go()};$("#lk-us").focus()})}
async function bootState(){
  let st=null,fresh=true;
  try{
    let r=await fetch("/api/state",{credentials:"same-origin"});
    if(r.status===401){await stLogin();r=await fetch("/api/state",{credentials:"same-origin"})}
    if(r.ok){const d=await r.json();ST_MODE="server";API.csrf=d.csrf||"";API.authed=true;ROLE=d.role||"manager";API.user=d.user||"";rMe();st=d.state||null;refreshStatus()}
  }catch(e){ST_MODE="local"}
  if(ST_MODE==="local"){try{st=JSON.parse(localStorage.getItem(ST_KEY)||"null")}catch(e){}}
  if(st&&st.v){stApply(st);fresh=false}
  $("#st-info").textContent=ST_MODE==="server"?"Dữ liệu lưu trên máy chủ, mở từ máy khác vẫn thấy.":"Dữ liệu lưu trong trình duyệt này (chạy qua máy chủ để dùng chung nhiều máy).";
  BOOTED=true;ST_LAST=fresh?"":JSON.stringify(stSnap());
  setInterval(()=>stSave(false),1500);
  addEventListener("pagehide",()=>stSave(true));
  return fresh;
}
$("#st-reset").onclick=async()=>{if(ROLE!=="manager")return alert("Chỉ quản lý mới xóa được dữ liệu.");if(!confirm("Xóa toàn bộ đơn, phiếu, tin nhắn và đặt tồn kho về ban đầu?"))return;
  BOOTED=false;await stPersist(null,false);location.reload()};
