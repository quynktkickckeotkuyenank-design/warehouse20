/* ---------- Chế độ sáng / tối ---------- */
(function(){
  const K="sw-theme",root=document.documentElement,btn=$("#theme");
  const sys=()=>matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
  const cur=()=>root.dataset.theme==="dark"||root.dataset.theme==="light"?root.dataset.theme:sys();
  const paint=()=>{btn.textContent=cur()==="dark"?"Chế độ sáng":"Chế độ tối"};
  try{const s=localStorage.getItem(K);if(s==="dark"||s==="light")root.dataset.theme=s}catch(e){}
  btn.onclick=()=>{const n=cur()==="dark"?"light":"dark";root.dataset.theme=n;try{localStorage.setItem(K,n)}catch(e){}paint()};
  paint();
})();
