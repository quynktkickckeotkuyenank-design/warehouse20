/* ---------- Hộp thư và tự tạo đơn ---------- */
const MSG=[{w:"c",t:"Shop ơi cho mình 2 gói mì gà với 3 lon sữa đặc nhé",d:today(),h:hhmm()}];
const WHO={get c(){return "Khách "+($("#cn").value.trim()||"Zalo")+" (Zalo)"},a:"Admin (web)",b:"Bot tự động"};
function rMsg(){
  $("#wm").innerHTML=MSG.map(m=>'<div class="msg '+m.w+'"><div class="mute">'+WHO[m.w]+(m.h?" · "+m.h:"")+"</div>"+esc(m.t)+"</div>").join("");
  $("#pm").innerHTML=MSG.map(m=>'<div class="msg '+(m.w==="c"?"a":m.w==="b"?"b":"c")+'">'+esc(m.t)+"</div>").join("");
  $("#wm").scrollTop=1e5;$("#pm").scrollTop=1e5;rZk();
}
/* KPI Zalo theo ngày: chỉ tính tin nhắn và đơn từ Zalo */
function dayStats(d){const ms=MSG.filter(m=>m.d===d),os=ORD.filter(o=>o.src==="Zalo"&&o.d===d),kinds=new Set();let sl=0;
  os.forEach(o=>Object.entries(o.it).forEach(([k,v])=>{kinds.add(k);sl+=v}));
  const xn=os.filter(o=>o.st==="Đã xác nhận"||o.st==="Đã hoàn thành").length,a=ms.filter(m=>m.w==="a").length,b=ms.filter(m=>m.w==="b").length;
  return{nhan:ms.filter(m=>m.w==="c").length,gui:a+b,a,b,don:os.length,loai:kinds.size,sl,xn,cho:os.length-xn}}
function rZk(){const d=$("#zd").value||today(),s=dayStats(d),
  ds=[...new Set(MSG.map(m=>m.d).concat(ORD.filter(o=>o.src==="Zalo").map(o=>o.d)).concat([today()]))].filter(Boolean).sort().reverse().slice(0,14);
  $("#zk").innerHTML='<div class="grid" style="margin-top:10px">'+stat(s.nhan,"Tin khách nhắn","Ngày "+ngay(d),"pk")+stat(s.gui,"Tin đã trả lời","Admin "+s.a+" · Bot "+s.b,"li")+stat(s.don,"Số đơn từ Zalo","Đơn bot tạo trong ngày","le")+stat(s.loai,"Số loại hàng","Số mã SKU khác nhau trong các đơn","pe")+stat(s.sl,"Tổng số lượng hàng","Cộng số lượng của mọi dòng hàng","mi")+stat(s.cho,"Đơn chờ xác nhận","Chưa chuyển sang lấy hàng","le")+stat(s.xn,"Đơn đã xác nhận","Đã duyệt hoặc đã xuất kho","mi")+"</div>"
   +'<div class="tw" style="margin-top:12px"><table><tr><th>Ngày<th>Tin nhận<th>Tin gửi<th>Số đơn<th>Số loại hàng<th>Tổng số lượng</tr>'+ds.map(x=>{const t=dayStats(x);return"<tr"+(x===d?' style="background:var(--le)"':"")+"><td>"+ngay(x)+"<td>"+t.nhan+"<td>"+t.gui+"<td>"+t.don+"<td>"+t.loai+"<td>"+t.sl+"</tr>"}).join("")+"</table></div>"}
const STOP=new Set("cho minh toi em shop lay mua dat goi hop chai lon tui san pham va cai thung sp phan a anh chi nhe nha oi".split(" "));
const UNIT="(?:goi|hop|chai|lon|tui|cai|thung|sp|san pham|phan)";
const norm=s=>s.toLowerCase().replace(/đ/g,"d").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9 ]/g," ");
function parseMsg(text){
  const PT=P.map(p=>[p[0],new Set(norm(p[1]).split(/\s+/).filter(Boolean))]);
  return text.split(/[,;\n+]|\s+(?:và|với|va|voi)\s+/i).filter(x=>x&&x.trim()).map(seg=>{
    let n=norm(seg),qty=0;
    const m=n.match(new RegExp("\\b(\\d+)\\s*"+UNIT+"\\b"))||n.match(/\bx\s*(\d+)\b/)||n.match(/\b(\d+)\b(?!\s*(?:kg|g)\b)/);
    if(m){qty=+m[1];n=n.replace(m[0]," ")}
    const q=new Set(n.split(/\s+/).filter(w=>w&&!STOP.has(w)));let sku="",note="",best=0,tops=[],amb=false;
    PT.forEach(([s,t])=>{let v=0;q.forEach(w=>{if(t.has(w))v++});if(v>best){best=v;tops=[s]}else if(v===best&&v>0)tops.push(s)});
    const raw=seg.trim();
    if(!best)note="Mình chưa tìm thấy sản phẩm “"+raw+"”.";
    else if(tops.length>1){amb=true;note="“"+raw+"” có thể là: "+tops.slice(0,4).map(name).join(", ")+". Bạn chọn giúp mình nhé."}
    else sku=tops[0];
    if(sku&&!qty)note="Bạn muốn lấy bao nhiêu "+name(sku)+"?";
    return{sku,qty,note,amb}})}
const GREET_MSG="Chào bạn! Shop có thể giúp gì ạ? Bạn nhắn tên sản phẩm và số lượng để đặt hàng, ví dụ: “2 gói mì gà, 3 lon sữa đặc”. Nhắn “menu” để xem sản phẩm đang có.";
const nz=t=>norm(t).replace(/\s+/g," ").trim();
const isGreet=t=>{const g=nz(t);return!/\d/.test(g)&&/^(hi|hello|helo|hey|alo|chao|xin chao|chao shop|shop oi|ad oi|alo shop|chao ban|chao ad)( [a-z ]{0,12})?$/.test(g)};
const isBuyAsk=t=>{const g=nz(t);return!/\d/.test(g)&&/(^| )(mua|dat) (hang|do|gi|san pham)|mua gi|ban gi|co gi|menu|danh sach|bang gia/.test(g)};
const buyMsg=t=>{const g=nz(t||""),kw=/^(menu|danh sach|bang gia) \S/.test(g)?g.replace(/^(menu|danh sach|bang gia) /,""):"";
  if(kw){const h=P.filter(p=>nz(p[9]).includes(kw)||nz(p[1]).includes(kw));if(h.length)return"Sản phẩm khớp từ khóa bạn gửi:\n"+h.slice(0,30).map(p=>"- "+p[1]+(tot(p[0])>0?"":" (hết hàng)")).join("\n")+"\nBạn nhắn tên món và số lượng để đặt nhé."}
  return"Shop có các nhóm hàng sau:\n"+GR.map((z,j)=>"- "+z+": "+[...new Set(P.filter(p=>p[2]===j).map(p=>p[9]))].join(", ")).join("\n")+"\nNhắn “menu gạo” để xem chi tiết một nhóm, hoặc nhắn thẳng tên món và số lượng (ví dụ: “2 gói mì gà, 3 lon sữa đặc”)."};
let CONF=false;const bot=t=>MSG.push({w:"b",t,d:today(),h:hhmm()});
function shipInfo(o,text){
  const ph=(text.replace(/[\s.\-]/g,"").match(/(?:\+?84|0)\d{9}/)||[])[0];if(ph)o.ph=ph;
  const nm=text.match(/(?:tên|người nhận)\s*:?\s*([^,;\n\d]{2,30})/i);if(nm)o.who=nm[1].trim();
  let ad=text;if(ph)ad=ad.replace(new RegExp(ph.split("").map(c=>c==="+"?"\\+":c).join("[\\s.\\-]?")),"  ");
  ad=ad.replace(/(?:tên|người nhận)\s*:?\s*[^,;\n\d]{2,30}/ig," ").replace(/(?:địa chỉ|đc|sđt|sdt|số điện thoại)\s*:?/ig," ").replace(/\s+/g," ").replace(/^[\s,;:-]+|[\s,;:-]+$/g,"");
  if(ad.length>=8&&(/\d/.test(ad)||/đường|phường|quận|xã|huyện|thành phố|tỉnh|ấp|hẻm|ngõ/i.test(ad)))o.ad=ad;
  const miss=[];if(!o.ph)miss.push("số điện thoại");if(!o.ad)miss.push("địa chỉ nhận hàng");
  if(miss.length)bot("Shop còn thiếu "+miss.join(" và ")+" của bạn. Bạn gửi giúp shop nhé!");
  else{o.st="Chờ khách xác nhận";bot("Shop xác nhận thông tin giao hàng: người nhận "+o.who+", SĐT "+o.ph+", địa chỉ "+o.ad+". Đơn "+o.c+": "+Object.keys(o.it).map(k=>name(k)+" × "+o.it[k]).join(", ")+". Bạn nhắn “ok” để xác nhận đơn nhé!")}
}
function autoOrder(text){
  const wait=ORD.slice().reverse().find(o=>o.src==="Zalo"&&o.st==="Chờ thông tin giao hàng"),pend=ORD.slice().reverse().find(o=>o.src==="Zalo"&&o.st==="Chờ khách xác nhận");
  if(wait)shipInfo(wait,text);
  else if(pend&&/^\s*(ok|oke|okie|xac nhan|dung|dong y|chot|da)\b/.test(norm(text))){
    pend.st="Đã xác nhận";CONF=true;bot("Shop đã xác nhận đơn "+pend.c+" và chuyển sang bộ phận lấy hàng. Cảm ơn bạn!");
  }else if(isGreet(text))bot(GREET_MSG);
  else if(isBuyAsk(text))bot(buyMsg(text));
  else{
    const r=parseMsg(text),ok=r.filter(x=>x.sku&&x.qty),bad=r.filter(x=>x.note),it={};
    if(!r.some(x=>x.sku||x.amb))bot("Mình chưa hiểu rõ yêu cầu, mình chuyển cho nhân viên hỗ trợ bạn nhé.");
    else if(bad.length)bot(bad.map(x=>x.note).join(" ")+" Đơn chưa được ghi nhận.");
    else{ok.forEach(x=>it[x.sku]=(it[x.sku]||0)+x.qty);
      const short=Object.keys(it).filter(k=>it[k]>tot(k));
      if(short.length)bot("Rất tiếc shop không đủ hàng: "+short.map(k=>name(k)+" (còn "+tot(k)+")").join(", ")+". Bạn muốn đổi số lượng không?");
      else{const c="DH"+String(ORD.length+1).padStart(3,"0");ORD.push({c,who:$("#cn").value.trim()||"Khách Zalo",src:"Zalo",st:"Chờ thông tin giao hàng",it,d:today(),h:hhmm()});
        bot("Shop đã ghi nhận đơn "+c+": "+Object.keys(it).map(k=>name(k)+" × "+it[k]).join(", ")+". Bạn vui lòng cho shop xin số điện thoại và địa chỉ nhận hàng nhé!")}}
  }
  rOrd();rOl();rMsg();rKpi();if(CONF){CONF=false;autoRoute()}
}
const QR=["Shop đã nhận tin, bạn chờ chút nhé!","Bạn cho shop xin số điện thoại và địa chỉ nhận hàng nhé.","Đơn của bạn đã xác nhận, shop sẽ chuẩn bị hàng ngay ạ."];
const push=(w,v)=>{MSG.push({w,t:v,d:today(),h:hhmm()});if(w==="c")autoOrder(v);else rMsg()};
const send=(w,i)=>{const v=$(i).value.trim();if(v){$(i).value="";push(w,v)}};
$("#qr").innerHTML=QR.map((t,i)=>'<button class="b alt" data-qr="'+i+'" style="padding:4px 12px;font-size:14px">'+esc(t)+"</button>").join("");
$$("[data-qr]").forEach(b=>b.onclick=()=>push("a",QR[+b.dataset.qr]));
$("#as").onclick=()=>send("a","#ar");$("#cs").onclick=()=>send("c","#cr");
$("#ar").onkeydown=e=>{if(e.key==="Enter")send("a","#ar")};$("#cr").onkeydown=e=>{if(e.key==="Enter")send("c","#cr")};
