const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const COL=[0xffc078,0xfff07a,0xe7a8ff,0x8fe3c6,0xff9db8,0x9fd8ff];
const pad=n=>String(n).padStart(2,"0"),today=()=>{const d=new Date();return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())},hhmm=()=>{const d=new Date();return pad(d.getHours())+":"+pad(d.getMinutes())},ngay=d=>d.split("-").reverse().join("/");
const P=[["HK001","Gạo ST25 túi 5 kg",0,1,1,1,12,"túi"],["HK002","Gạo thơm Jasmine túi 5 kg",0,1,1,2,15,"túi"],["HK003","Nếp cái hoa vàng túi 2 kg",0,1,1,3,8,"túi"],["HK006","Đậu đen 500 g",1,1,2,1,8,"sản phẩm"],["HK007","Đậu phộng rang 200 g",1,1,2,2,12,"sản phẩm"],["HK008","Mè trắng 200 g",1,1,2,3,8,"sản phẩm"],["HK011","Miến dong 200 g",2,2,1,1,12,"gói"],["HK012","Bún khô 500 g",2,2,1,2,10,"gói"],["HK013","Phở khô 400 g",2,2,1,3,10,"gói"],["HK016","Mì ăn liền vị gà",2,2,2,1,24,"gói"],["HK017","Mì ăn liền vị bò",2,2,2,2,24,"gói"],["HK018","Mì ly ăn liền",2,2,2,3,18,"sản phẩm"],["HK021","Cá mòi sốt cà hộp",3,3,1,1,12,"sản phẩm"],["HK022","Cá ngừ ngâm dầu hộp",3,3,1,2,10,"sản phẩm"],["HK023","Thịt hộp",3,3,1,3,8,"sản phẩm"],["HK026","Nấm rơm đóng hộp",3,3,2,1,8,"sản phẩm"],["HK027","Sữa đặc lon",3,3,2,2,12,"sản phẩm"],["HK028","Nước cốt dừa lon",3,3,2,3,10,"sản phẩm"]];
const name=k=>P.find(p=>p[0]===k)[1];
const ORD=[{c:"DH001",who:"Lan",st:"Đã xác nhận",d:today(),it:{HK016:2,HK027:3,HK001:1}},{c:"DH002",who:"Minh",st:"Đã xác nhận",d:today(),it:{HK017:4,HK012:2}},{c:"DH003",who:"Hà",st:"Đã xác nhận",d:today(),it:{HK023:1,HK021:2,HK007:3}}];
let lastDist=0,picked=0;

