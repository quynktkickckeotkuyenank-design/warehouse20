/* Light-to-Pick: web nói chuyện với Arduino qua cáp USB (Web Serial – chỉ Chrome/Edge trên máy tính).
   Web gửi:   "L" + 20 ký tự + xuống dòng. Mỗi ký tự là 1 ô: 0 = tắt, 1 = cần lấy (xanh lá), 2 = lấy tiếp theo (vàng nhấp nháy)
   Arduino gửi: "READY" khi khởi động, "B<số ô>" khi bấm nút ở ô đó (ví dụ B7)                                   */
const DEN={port:null,w:null,last:""},DEN_SO=20;
/* SKU -> số ô (0..19). Mặc định 20 mặt hàng đầu danh sách, xếp theo: Kệ 1 Tầng 1 Ô 1→5, Kệ 1 Tầng 2, Kệ 2 Tầng 1, Kệ 2 Tầng 2.
   Muốn tự xếp thì điền đủ vào DEN_SUA, ví dụ {"HK001":0,"HK021":1,...}; khi DEN_SUA có dữ liệu thì bỏ cách xếp mặc định. */
const DEN_SUA={};
const DEN_MAP=Object.keys(DEN_SUA).length?{...DEN_SUA}:Object.fromEntries(P.slice(0,DEN_SO).map((p,i)=>[p[0],i]));
const DEN_IDX=Object.fromEntries(Object.entries(DEN_MAP).map(([k,i])=>[i,k]));
const denTen=i=>"Kệ "+(Math.floor(i/10)+1)+" · Tầng "+(Math.floor(i%10/5)+1)+" · Ô "+(i%5+1);
const denSku=li=>{const s=li.querySelector(".sku");return s?s.textContent.trim():""};
const denMsg=(t,ok)=>{const e=$("#den-msg");if(e){e.textContent=t;e.style.color=ok?"var(--ok,#16a34a)":""}};

function denTrangThai(){const s=Array(DEN_SO).fill("0"),daCo={};
  $$("#steps li").forEach(li=>{const i=DEN_MAP[denSku(li)];if(i==null||li.classList.contains("done"))return;
    const pi=li.id.split("-")[1];s[i]=daCo[pi]?"1":"2";daCo[pi]=1});   /* mỗi picker: ô đầu tiên chưa lấy nhấp nháy vàng */
  return "L"+s.join("")}
async function denGui(ep){if(!DEN.w)return;const t=ep||denTrangThai();if(t===DEN.last)return;DEN.last=t;
  try{await DEN.w.write(new TextEncoder().encode(t+"\n"))}catch(e){denMsg("Gửi lệnh lỗi: "+e.message)}}
function denNhan(line){
  if(line==="READY"){DEN.last="";denGui();denMsg("Đã kết nối đèn kệ ✓",true);return}
  const m=line.match(/^B(\d+)$/);if(!m)return;const k=DEN_IDX[+m[1]];
  const li=$$("#steps li").find(l=>!l.classList.contains("done")&&denSku(l)===k);
  if(li){li.classList.add("done");if(typeof sveDone==="function")sveDone();denMsg("Đã lấy "+k+" ("+denTen(+m[1])+") ✓",true)}
  else{DEN.last="";denGui();denMsg("Ô "+denTen(+m[1])+" không cần lấy trong lộ trình này.")}}
async function denDoc(){const r=DEN.port.readable.pipeThrough(new TextDecoderStream()).getReader();let buf="";
  try{for(;;){const{value,done}=await r.read();if(done)break;buf+=value;let n;
    while((n=buf.indexOf("\n"))>=0){const line=buf.slice(0,n).trim();buf=buf.slice(n+1);if(line)denNhan(line)}}}catch(e){}
  DEN.w=null;denMsg("Mất kết nối với Arduino. Bấm Kết nối lại.")}
async function denKetNoi(){
  if(!("serial" in navigator))return denMsg("Trình duyệt này không hỗ trợ. Hãy mở web bằng Chrome hoặc Edge trên máy tính.");
  try{DEN.port=await navigator.serial.requestPort();await DEN.port.open({baudRate:9600});
    DEN.w=DEN.port.writable.getWriter();DEN.last="";denMsg("Đang chờ Arduino khởi động…",true);denDoc();
    setTimeout(()=>{DEN.last="";denGui()},2500)}
  catch(e){denMsg("Chưa kết nối được: "+e.message)}}

(()=>{const c=document.createElement("div");c.className="card";c.style.marginTop="8px";
  c.innerHTML='<div class="row"><button class="b" id="den-ket">🔌 Kết nối đèn kệ</button><button class="b" id="den-tat" style="background:var(--card);color:var(--ink);border-color:var(--line)">Tắt hết đèn</button><span id="den-msg" class="mute">Chưa kết nối Arduino</span></div>'
   +'<details style="margin-top:6px"><summary>Mặt hàng đặt ở từng ô đèn</summary><div class="mute" style="margin-top:4px">'
   +Object.keys(DEN_MAP).map(k=>"<b>"+esc(k)+"</b> → "+denTen(DEN_MAP[k])).join("<br>")+"</div></details>";
  $("#p-route h1").after(c);
  $("#den-ket").onclick=denKetNoi;$("#den-tat").onclick=()=>denGui("L"+"0".repeat(DEN_SO));
  new MutationObserver(()=>denGui()).observe($("#steps"),{subtree:true,childList:true,attributes:true,attributeFilter:["class"]})})();
