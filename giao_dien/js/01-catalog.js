/* ---------- Danh mục 100 SKU, chia khu và khối lượng (GIẢ LẬP) ----------
   - 18 SKU đầu là dữ liệu thật của bạn (file CSV), giữ nguyên mã, tên, tồn.
   - 82 SKU còn lại là DỮ LIỆU MÔ PHỎNG để thử kho lớn (p[9]=1). Muốn dùng hàng thật, sửa danh sách NEW bên dưới.
   - p[8] = khối lượng 1 đơn vị (kg), cũng là số giả lập để chia việc cho nhiều picker.
   Cách xếp khu: mỗi NHÓM HÀNG = 1 KHU = 1 KỆ (6 khu A–F, mỗi kệ 4 tầng x 5 ô = 20 ô).
   Trong khu, hàng nặng xếp tầng thấp (dễ lấy, an toàn), hàng nhẹ xếp tầng cao. */
const ZONES=["Gạo, ngũ cốc","Đậu, hạt khô","Mì, bún, miến","Đồ hộp","Gia vị, dầu ăn","Đồ uống, sữa, bánh kẹo"];
const ZL="ABCDEF",BAYS=5,LEVELS=4;
const KG0={HK001:5,HK002:5,HK003:2,HK006:.5,HK007:.2,HK008:.2,HK011:.2,HK012:.5,HK013:.4,HK016:.08,HK017:.08,HK018:.075,HK021:.15,HK022:.185,HK023:.34,HK026:.4,HK027:.38,HK028:.4};
const NEW=[
 [0,"Gạo Jasmine túi 10 kg","túi",10],[0,"Gạo Nhật Bản túi 5 kg","túi",5],[0,"Gạo lứt đỏ túi 2 kg","túi",2],[0,"Gạo lứt đen túi 1 kg","túi",1],[0,"Gạo nàng hoa túi 5 kg","túi",5],[0,"Gạo tám thơm túi 5 kg","túi",5],[0,"Nếp nương túi 1 kg","túi",1],
 [0,"Yến mạch cán dẹt 500 g","gói",.5],[0,"Bột mì đa dụng 1 kg","gói",1],[0,"Bột gạo 400 g","gói",.4],[0,"Bột năng 400 g","gói",.4],[0,"Hạt kê 500 g","gói",.5],[0,"Bắp xay 500 g","gói",.5],[0,"Ngũ cốc dinh dưỡng 500 g","gói",.5],
 [1,"Đậu xanh 500 g","gói",.5],[1,"Đậu đỏ 500 g","gói",.5],[1,"Đậu nành 500 g","gói",.5],[1,"Đậu trắng 500 g","gói",.5],[1,"Đậu phộng sống 500 g","gói",.5],[1,"Hạt sen khô 200 g","gói",.2],[1,"Hạt điều rang 250 g","hộp",.25],
 [1,"Hạt dưa 200 g","gói",.2],[1,"Mè đen 200 g","gói",.2],[1,"Hạt chia 200 g","gói",.2],[1,"Nho khô 200 g","gói",.2],[1,"Hạnh nhân 200 g","gói",.2],[1,"Óc chó 200 g","gói",.2],
 [2,"Mì trứng sợi 500 g","gói",.5],[2,"Mì Ý spaghetti 500 g","gói",.5],[2,"Nui ống 400 g","gói",.4],[2,"Hủ tiếu khô 400 g","gói",.4],[2,"Bún gạo lứt 300 g","gói",.3],[2,"Miến khoai lang 200 g","gói",.2],
 [2,"Bánh tráng 300 g","gói",.3],[2,"Mì ăn liền vị tôm","gói",.08],[2,"Mì ăn liền vị lẩu thái","gói",.08],[2,"Cháo ăn liền gói 50 g","gói",.05],[2,"Mì Quảng khô 500 g","gói",.5],
 [3,"Cá nục sốt cà hộp","hộp",.15],[3,"Cá thu hộp","hộp",.185],[3,"Pate gan hộp","hộp",.15],[3,"Thịt heo hầm hộp","hộp",.34],[3,"Bắp non đóng hộp","hộp",.4],[3,"Đậu Hà Lan đóng hộp","hộp",.4],
 [3,"Dứa khoanh đóng hộp","hộp",.565],[3,"Ngô ngọt đóng hộp","hộp",.34],[3,"Chôm chôm nước đường hộp","hộp",.565],[3,"Sốt cà chua hộp 400 g","hộp",.4],[3,"Nấm đùi gà đóng hộp","hộp",.4],
 [4,"Dầu ăn tinh luyện chai 1 lít","chai",.92],[4,"Dầu ăn chai 2 lít","chai",1.85],[4,"Dầu đậu nành chai 1 lít","chai",.92],[4,"Dầu ô liu chai 500 ml","chai",.46],[4,"Nước mắm chai 500 ml","chai",.55],[4,"Nước tương chai 500 ml","chai",.6],
 [4,"Tương ớt chai 250 g","chai",.28],[4,"Tương cà chai 300 g","chai",.33],[4,"Muối i-ốt gói 500 g","gói",.5],[4,"Đường cát trắng 1 kg","gói",1],[4,"Đường phèn 500 g","gói",.5],[4,"Hạt nêm 900 g","gói",.9],
 [4,"Bột ngọt 454 g","gói",.45],[4,"Tiêu xay 50 g","hũ",.05],[4,"Bột cà ri 50 g","hũ",.05],[4,"Giấm gạo chai 500 ml","chai",.5],[4,"Dầu hào chai 350 g","chai",.38],
 [5,"Sữa tươi tiệt trùng hộp 1 lít","hộp",1.04],[5,"Sữa đậu nành hộp 1 lít","hộp",1.04],[5,"Nước suối 500 ml thùng 24 chai","thùng",12.5],[5,"Nước ngọt lon thùng 24 lon","thùng",8.5],[5,"Trà xanh chai 500 ml","chai",.52],
 [5,"Cà phê hòa tan hộp 20 gói","hộp",.35],[5,"Trà túi lọc hộp 25 gói","hộp",.07],[5,"Bánh quy bơ hộp 400 g","hộp",.4],[5,"Bánh gạo 150 g","gói",.15],[5,"Snack khoai tây 54 g","gói",.06],
 [5,"Kẹo dẻo 100 g","gói",.1],[5,"Sô cô la thanh 40 g","thanh",.04],[5,"Sữa bột hộp 900 g","hộp",.9],[5,"Nước ép trái cây hộp 1 lít","hộp",1.05],[5,"Bánh cracker 200 g","gói",.2],[5,"Sữa chua uống lốc 4 hộp","lốc",.4]];
(function(){
  P.forEach((p,i)=>{p[8]=KG0[p[0]]||.5;p[9]=0});
  const used=new Set(P.map(p=>p[0])),sku=n=>{while(used.has("HK"+String(n).padStart(3,"0")))n++;return n};
  let n=4;
  NEW.forEach((x,i)=>{n=sku(n);const c="HK"+String(n).padStart(3,"0");used.add(c);n++;
    P.push([c,x[1],x[0],0,0,0,5+(i*13)%35,x[2],x[3],1])});
  /* tự xếp ô: mỗi khu = 1 kệ; nặng nhất ở tầng 1, lần lượt lên cao; trong tầng đi từ cửa vào vào trong */
  ZONES.forEach((z,g)=>{const it=P.filter(p=>p[2]===g).sort((a,b)=>b[8]-a[8]||(a[0]<b[0]?-1:1));
    if(it.length>BAYS*LEVELS)throw new Error("Khu "+ZL[g]+" quá "+BAYS*LEVELS+" ô");
    it.forEach((p,k)=>{p[3]=g+1;p[4]=Math.floor(k/BAYS)+1;p[5]=k%BAYS+1})});
})();
const kgOf=(s,q)=>(P.find(x=>x[0]===s)[8]*q);
const fkg=v=>(Math.round(v*10)/10).toLocaleString("vi-VN")+" kg";
