/* ---------- Điều hướng ---------- */
$$("aside button").forEach(b=>b.onclick=()=>{$$("aside button").forEach(x=>x.classList.toggle("on",x===b));$$("section").forEach(s=>s.classList.toggle("on",s.id==="p-"+b.dataset.p));fit();if(b.dataset.p==="pk")rPkT();if(b.dataset.p==="route"&&!RUN.length&&ORD.some(o=>o.st==="Đã xác nhận")){PV=true;$("#go").click()}});
$("#zd").value=today();$("#zd").onchange=rZk;
$("#sg").innerHTML='<option value="">Tất cả nhóm hàng</option>'+GR.map((g,i)=>'<option value="'+i+'">'+g+"</option>").join("");
$("#sq").oninput=rStock;$("#sg").onchange=rStock;$("#sz").onchange=rStock;
$$(".seg button").forEach(b=>b.onclick=()=>{SV=b.dataset.v;$$(".seg button").forEach(x=>x.classList.toggle("on",x===b));rStock()});
rStock();rPh();autoOrder(MSG[0].t);rPkT();if(PKD||PKBAD)startPicker();

/* ---------- Giao diện sáng / tối (nhớ lựa chọn trong trình duyệt) ---------- */
(function(){const el=$("#tm"),ds=["","light","dark"],tx={"":"🌓 Tự theo máy",light:"☀️ Sáng",dark:"🌙 Tối"};
  let t="";try{t=localStorage.getItem("sw_theme")||""}catch(e){}if(!tx.hasOwnProperty(t))t="";
  const ap=()=>{document.documentElement.setAttribute("data-theme",t);el.textContent=tx[t]};ap();
  const nx=()=>{t=ds[(ds.indexOf(t)+1)%3];try{localStorage.setItem("sw_theme",t)}catch(e){}ap()};
  el.onclick=nx;el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();nx()}}})();
