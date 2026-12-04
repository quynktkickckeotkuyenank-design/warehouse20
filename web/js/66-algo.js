/* ---------- 5 thuật toán tìm đường ngắn nhất cho Picker ----------
Kho được vẽ thành đồ thị: nút = giao điểm của lối đi dọc (mỗi khu một lối) với các điểm lấy hàng và 2 đường ngang (trước, sau).
Cạnh = đoạn đường thẳng giữa 2 nút, trọng số = độ dài (m). Picker chỉ đi theo lối đi, không đi xuyên kệ.
Cả 5 thuật toán đều tìm ra đường ngắn nhất (cùng quãng đường), khác nhau ở cách làm và số bước phải duyệt:
 - BFS: duyệt theo lớp, chạy trên lưới 0,1 m (mỗi bước dài 0,1 m nên ít bước nhất cũng là ngắn nhất)
 - Dijkstra: luôn mở nút gần nhất chưa xét
 - A*: như Dijkstra nhưng ưu tiên nút về phía đích (ước lượng bằng khoảng cách Manhattan)
 - Bellman-Ford: nới lỏng mọi cạnh nhiều vòng, đến khi không còn cải thiện
 - Floyd-Warshall: dựng sẵn bảng đường đi giữa mọi cặp nút, sau đó tra bảng */
const ALG=(()=>{
  const A={names:{dijkstra:"Dijkstra",astar:"A* (A-Star)",bfs:"BFS (lưới 0,1 m)",bellman:"Bellman-Ford",floyd:"Floyd-Warshall"},cur:"dijkstra",ops:0};
  let G=null,F=null,fw=null;
  A.init=(LX,LZ)=>{const n=LX.length*LZ.length,xy=[],adj=Array.from({length:n},()=>[]),E=[],id=(l,i)=>l*LZ.length+i;
    LX.forEach(x=>LZ.forEach(z=>xy.push({x,z})));
    const add=(a,b)=>{const w=Math.hypot(xy[a].x-xy[b].x,xy[a].z-xy[b].z);adj[a].push([b,w]);adj[b].push([a,w]);E.push([a,b,w],[b,a,w])};
    LX.forEach((x,l)=>{for(let i=0;i+1<LZ.length;i++)add(id(l,i),id(l,i+1))});           /* lối đi dọc từng khu */
    [0,LZ.length-1].forEach(i=>{for(let l=0;l+1<LX.length;l++)add(id(l,i),id(l+1,i))});  /* đường ngang trước và sau */
    G={n,xy,adj,E};F=null;fw=null};
  const node=p=>{let b=0,bd=1e9;G.xy.forEach((q,i)=>{const d=Math.hypot(q.x-p.x,q.z-p.z);if(d<bd){bd=d;b=i}});return b};
  const back=(pr,s,t,d)=>{const p=[t];if(!isFinite(d))return{d,path:[s]};for(let u=t;u!==s;u=pr[u])p.push(pr[u]);return{d,path:p.reverse()}};
  const init=()=>({d:Array(G.n).fill(Infinity),pr:Array(G.n).fill(-1)});
  const dijkstra=(s,t)=>{const{d,pr}=init(),dn=Array(G.n).fill(false);d[s]=0;
    for(;;){let u=-1;for(let i=0;i<G.n;i++)if(!dn[i]&&d[i]<Infinity&&(u<0||d[i]<d[u]))u=i;if(u<0)break;dn[u]=true;A.ops++;if(u===t)break;
      for(const[v,w]of G.adj[u])if(d[u]+w<d[v]-1e-12){d[v]=d[u]+w;pr[v]=u}}
    return back(pr,s,t,d[t])};
  const astar=(s,t)=>{const{d,pr}=init(),cl=Array(G.n).fill(false),h=i=>Math.abs(G.xy[i].x-G.xy[t].x)+Math.abs(G.xy[i].z-G.xy[t].z),open=[s];d[s]=0;
    while(open.length){let bi=0;open.forEach((u,k)=>{if(d[u]+h(u)<d[open[bi]]+h(open[bi]))bi=k});const u=open.splice(bi,1)[0];if(cl[u])continue;cl[u]=true;A.ops++;if(u===t)break;
      for(const[v,w]of G.adj[u])if(d[u]+w<d[v]-1e-12){d[v]=d[u]+w;pr[v]=u;open.push(v)}}
    return back(pr,s,t,d[t])};
  const bellman=(s,t)=>{const{d,pr}=init();d[s]=0;
    for(let r=0;r<G.n-1;r++){let ch=false;for(const[a,b,w]of G.E){A.ops++;if(d[a]+w<d[b]-1e-12){d[b]=d[a]+w;pr[b]=a;ch=true}}if(!ch)break}
    return back(pr,s,t,d[t])};
  const floyd=(s,t)=>{if(!fw){const n=G.n,D=Array.from({length:n},()=>Array(n).fill(Infinity)),N=Array.from({length:n},()=>Array(n).fill(-1));
      for(let i=0;i<n;i++){D[i][i]=0;N[i][i]=i}for(const[a,b,w]of G.E){D[a][b]=w;N[a][b]=b}
      for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(D[i][k]+D[k][j]<D[i][j]-1e-12){D[i][j]=D[i][k]+D[k][j];N[i][j]=N[i][k]}
      A.ops+=n*n*n;fw={D,N}}                                   /* chỉ dựng bảng một lần, các lần sau chỉ tra bảng */
    const p=[s];for(let u=s;u!==t&&isFinite(fw.D[s][t]);){u=fw.N[u][t];p.push(u)}return{d:fw.D[s][t],path:p}};
  const bfs=(s,t)=>{if(!F){const n=G.n,adj=Array.from({length:n},()=>[]);let m=n;                  /* lưới 0,1 m: chia mỗi cạnh thành các bước 0,1 m */
      G.adj.forEach((l,a)=>l.forEach(([b,w])=>{if(a>b)return;const k=Math.max(1,Math.round(w*10));let prev=a;
        for(let i=1;i<k;i++){adj[m]=[];adj[prev].push(m);adj[m].push(prev);prev=m++}adj[prev].push(b);adj[b].push(prev)}));
      F={adj,m}}
    const pr=Array(F.m).fill(-2),q=[s];pr[s]=-1;
    for(let h=0;h<q.length;h++){const u=q[h];A.ops++;if(u===t)break;for(const v of F.adj[u])if(pr[v]===-2){pr[v]=u;q.push(v)}}
    const p=[];for(let u=t;u!==-1&&pr[u]!==-2;u=pr[u])p.push(u);p.reverse();let hops=p.length-1;
    return{d:hops/10,path:p.filter(i=>i<G.n)}};
  const run={dijkstra,astar,bfs,bellman,floyd};
  A.resetCache=()=>{fw=null};
  A.solve=(a,s,t)=>run[a](s,t);
  /* đường đi từ điểm p tới điểm q: danh sách điểm cần đi qua (không gồm điểm xuất phát) */
  A.route=(p,q)=>{const s=node(p),t=node(q),r=run[A.cur](s,t);return r.path.slice(1).map(i=>({x:G.xy[i].x,z:G.xy[i].z}))};
  A.nodes=()=>G.n;
  return A})();
