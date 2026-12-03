/* ---------- Tích hợp (demo, không lưu khóa) ---------- */
$$("[data-t]").forEach(b=>b.onclick=()=>{
  const t=b.dataset.t,r=$("#r-"+t);let ok;
  if(t==="Zalo"){ok=$("#zt").value.trim().length>=20;$("#zt").value=""}
  else{ok=/^[0-9a-f-]{36}$/i.test($("#aid").value.trim())&&$("#ak").value.trim().length>=20;$("#ak").value=""}
  r.textContent=ok?"Định dạng hợp lệ. Demo chưa kết nối thật, khóa đã được xóa khỏi ô nhập.":"Định dạng chưa đúng hoặc còn thiếu.";
});

