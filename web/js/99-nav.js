/* ---------- Điều hướng ---------- */
$$("aside button").forEach(b=>b.onclick=()=>{$$("aside button").forEach(x=>x.classList.toggle("on",x===b));$$("section").forEach(s=>s.classList.toggle("on",s.id==="p-"+b.dataset.p));fit();if(b.dataset.p==="pk")rPkT();if(b.dataset.p==="hist")hsLoad();if(b.dataset.p==="route"&&!RUN.length&&ORD.some(o=>o.st==="Đã xác nhận")){PV=true;$("#go").click()}});
$("#zd").value=today();$("#zd").onchange=rZk;
$("#sg").innerHTML='<option value="">Tất cả nhóm hàng</option>'+GR.map((g,i)=>'<option value="'+i+'">'+g+"</option>").join("");
$("#sq").oninput=rStock;$("#sg").onchange=rStock;$("#sz").onchange=rStock;
$$(".seg button").forEach(b=>b.onclick=()=>{SV=b.dataset.v;$$(".seg button").forEach(x=>x.classList.toggle("on",x===b));rStock()});
(async()=>{if(PKD||PKBAD){startPicker();return}   /* picker chỉ mở link riêng: không hiện màn đăng nhập quản trị */
  const fresh=await bootState();rStock();rPh();if(fresh)autoOrder(MSG[0].t);else{rOrd();rOl();rMsg();rKpi();rZk()}rPkT()})();
