// Procedural fields. Geometry is sampled from stable per-seed tables.
// All coordinates are in CSS pixels. Audio and network activity modulate the flow.
const Fields = (() => {
  const cache = new Map(), lights = new Map();
  let g,w,h,u,tm,P,F,rand,phase,glow,energy,count,px,py,force;
  // On additive fields small lights can be accumulated linearly in one buffer.
  // Other blend modes retain Canvas compositing and exact draw order.
  const raster=document.createElement('canvas'),rc=raster.getContext('2d',{alpha:false});
  let bits,buffer,useRaster,ratio,rw,rh,channels;
  function initRaster(c){
    ratio=c.canvas.width/w;
    useRaster=F.blend==='lighter' && ratio>0 && c.canvas.width*c.canvas.height<3000000;
    if(!useRaster)return;
    rw=c.canvas.width;rh=c.canvas.height;
    if(!buffer||buffer.width!==rw||buffer.height!==rh){
      raster.width=rw;raster.height=rh;
      buffer=rc.createImageData(rw,rh);bits=buffer.data;
    }
    new Uint32Array(bits.buffer).fill(new Uint32Array(new Uint8Array([0,0,0,255]).buffer)[0]);
    channels=Object.create(null);
    for(let col of P){
      const hex=parseInt(col.slice(1),16);
      channels[col]=[hex>>16,(hex>>8)&255,hex&255];
    }
  }
  function put(k,color,a){
    bits[k]+=color[0]*a;bits[k+1]+=color[1]*a;bits[k+2]+=color[2]*a;
  }
  function point(x,y,s,col,a){
    const color=channels[col],sx=x*ratio-.5,sy=y*ratio-.5;
    const x0=Math.floor(sx), y0=Math.floor(sy),k=(y0*rw+x0)*4;
    if(x0<1||x0+2>=rw||y0<1||y0+2>=rh)return;
    const fx=sx-x0,fy=sy-y0;
    const size=s*ratio,amount=Math.min(1.88,size*size)*a;
    const stride=rw*4;
    put(k,color,(1-fx)*(1-fy)*amount);
    put(k+4,color,fx*(1-fy)*amount);
    put(k+stride,color,(1-fx)*fy*amount);
    put(k+stride+4,color,fx*fy*amount);
    if(size>1.45){
      const rad=Math.min(11,size*2.1),limit=rad*rad;
      for(let j=Math.max(0,Math.floor(sy-rad));j<=Math.min(rh-1,sy+rad);j++){
        const dy=(j-sy)*(j-sy);
        for(let i=Math.max(0,Math.floor(sx-rad));i<=Math.min(rw-1,sx+rad);i++){
          const q=((i-sx)*(i-sx)+dy)/limit;
          if(q>=1)continue;
          const alpha=a*(1-q)*(1-q)/(.79+q*50)*Math.min(1,(size-1.45)*1.25);
          const z=(i+j*rw)*4;
          const core=255*Math.max(0,alpha-.38);
          bits[z]+=alpha*color[0]+core;bits[z+1]+=alpha*color[1]+core;bits[z+2]+=alpha*color[2]+core;
        }
      }
    }
  }
  function randomTable(seed) {
    if (!cache.has(seed)) {
      const rng=createSeededRNG('field/'+seed);
      if(cache.size>=12)cache.delete(cache.keys().next().value);
      cache.set(seed,Float32Array.from({length:65536},()=>Math.min(.99999994,rng())));
    }
    return cache.get(seed);
  }
  const sin=Math.sin, cos=Math.cos, PI=Math.PI;
  function begin(c,W,H,t,p,f) {
    g=c;w=W;h=H;u=Math.min(W,H);tm=t;P=p;F=f;
    rand=randomTable(f.seed);
    phase=(rand[1]-.5)*1.5;
    glow=f.glow/20;
    energy=f.energy;
    count=0;
    force=f.pointer.inside && !['none','neural'].includes(f.mouseMode);
    px=f.pointer.x;py=f.pointer.y;
    initRaster(c);g.save();g.globalCompositeOperation=f.blend||'lighter';
    g.lineJoin='round';g.lineCap='butt';
  }
  function sprite(col,kind) {
    const key=col+kind;
    if(lights.has(key))return lights.get(key);
    if(lights.size>140)lights.clear();
    let c=document.createElement('canvas'), n=c.width=c.height=kind===2?128:64;
    let q=c.getContext('2d'),r=n/2;
    let grad=q.createRadialGradient(r,r,0,r,r,r);
    const stops=kind===2?[[0,'ff'],[.25,'c0'],[.6,'43'],[1,'00']]:[[0,'ff'],[.12,'d0'],[.24,'68'],[.47,'23'],[.72,'0b'],[1,'00']];
    for(const [at,a] of stops)grad.addColorStop(at,col+a);
    q.fillStyle=grad;q.fillRect(0,0,n,n);
    if(kind===1){
      grad=q.createRadialGradient(r,r,0,r,r,.24*r);
      grad.addColorStop(0,'white');grad.addColorStop(.41,'#fffffff0');grad.addColorStop(1,'#ffffff00');
      q.fillStyle=grad;q.fillRect(0,0,n,n);
    }
    lights.set(key,c);return c;
  }
  function light(x,y,size,color,a=1,k=1,ys=size) {
    if(a<.002||size<.1||x+size<0||x-size>w||y+ys<0||y-ys>h)return;
    g.globalAlpha=Math.min(1,a);
    g.drawImage(sprite(color,k),x-size,y-ys,2*size,2*ys);
  }
  function dot(x,y,r,col,a) {
    if(x<0||x>w||y<0||y>h)return;
    let s=r*(1+glow*.34);
    if(useRaster){point(x,y,s,col,a);}
    else if(s<2.1){
      g.globalAlpha=Math.min(1,a);g.fillStyle=col;
      g.fillRect(x-s*.5,y-s*.5,s,s);
    } else light(x,y,s*2.7,col,a);
    count++;
  }
  function flare(x,y,r,col,a) {
    light(x,y,r*9,col,a*.24*glow,0);
    light(x,y,r*(2+glow*2.2),col,a*.98);
    if(glow>.05){
      light(x,y,r*6,col,a*.48*glow,1,r*.36);
      light(x,y,r*.34,col,a*.55*glow,1,r*2.8);
    }
    g.globalAlpha=Math.min(1,a);g.fillStyle='#fff';g.beginPath();g.arc(x,y,Math.max(.45,r*.39),0,TAU);g.fill();count++;
  }
  function nebula(x,y,rx,ry,col,a) {
    light(x*w,y*h,w*rx,col,a*(.32+glow*.68),2,ry*h);
  }
  function stars(n){
    for(let i=0;i<n;i++){
      let k=11+i*5,x=((rand[k]+1-tm*.004*(.25+rand[k+4]))%1+1)%1*w,y=rand[k+1]*h;
      const v=rand[k+2], col=P[(rand[k+3]*P.length)|0];
      const a=.32+.19*sin(tm*1.4+rand[k+4]*TAU);
      if(v>.992) light(x,y,(v-.987)*u*1.6,col,a*.68,0);
      else dot(x,y,Math.max(.48,u*.00135)*(.34+v**5*1.85),col,a*(.65+v*.53));
    }
  }
  function shove(x,y) {
    if(!force)return [x,y];
    const dx=px-x,dy=py-y,d=Math.sqrt(dx*dx+dy*dy)/u;
    const f=Math.exp(-d*d*23)*(F.pointer.down?1.5:.85);
    return F.mouseMode==='orbit'?[x+dx*(1-cos(f))-dy*sin(f),y+dy*(1-cos(f))+dx*sin(f)]:
      F.mouseMode==='repel'?[x-dx*f,y-dy*f]:[x+dx*f*.81,y+dy*f*.81];
  }
  function gradLine(p=P){
    let grad=g.createLinearGradient(0,0,w,0);
    p.forEach((c,i)=>grad.addColorStop(i/(p.length-1),c));
    return grad;
  }
  function constellation(points,radius,strength,limit=4) {
    if(strength<=0)return;
    const byX=points.slice().sort((a,b)=>a[0]-b[0]), paths=new Map();
    g.lineWidth=Math.max(.42,u*.00086);
    for(let i=0;i<byX.length;i++){
      const [x,y,c,sz]=byX[i];
      if(!paths.has(c))paths.set(c,Array.from({length:7},()=>new Path2D()));
      const bands=paths.get(c);
      for(let j=i+1,n=0;j<byX.length && n<limit;j++){
        const [x2,y2]=byX[j];
        if(x2-x>radius)break;
        const d=((x2-x)**2+(y2-y)**2)/(radius*radius);
        if(d>1)continue;
        const band=Math.floor((1-d)*(sz>.65?6.99:4.4));
        bands[band].moveTo(x,y);bands[band].lineTo(x2,y2);
        n++;
      }
    }
    for(const [col,bands] of paths){
      g.strokeStyle=col;
      for(let i=0;i<7;i++){
        g.globalAlpha=Math.min(.88,(i+.45)*.167*strength);
        g.stroke(bands[i]);
      }
    }
  }
  function drift(){
    const T=tm*.31+phase+F.signal[0]*.35, Q=F.flow, d=F.density, A=F.signal;
    const s=u/800;
    nebula(.19,.5,.46,.52,P[1],.113);
    nebula(.52,.57,.5,.45,P[3],.16);
    nebula(.89,.42,.45,.53,P[5],.126);
    stars(260+Math.floor(2450*d));
    const grad=gradLine(), pts=[];
    const scale=clamp(w/h,.70,1.05);
    const layers=[1,.86,.84];
    const xpts=clamp(Math.round(w*.074),44,118);
    const power=(.78+.20*Q+energy*.4);
    // The three braids share a moving centreline. Each fibre traces a section of a twisting ellipse.
    for(let b=2;b>=0;b--){
      const countY=Math.ceil([49,25,18][b]*(.22+d*1.15));
      const tt=T*(1-b*.14)+b*2.2;
      const n=(.017+.024*energy)*sin(tt*1.1);
      const paths=[];
      const fn=(x,v,z,f) => {
        const m=x*TAU;
        let mid=.5+.08*cos(m*.8+tt*.6-.62)+.063*sin(m*1.4-tt*.69+1.3)+n;
        let arc= (b===0?.163*sin(m*1.23+.28+tt*.66):b===1?.168*sin(m*1.18+1.29+tt*.59):.209*cos(m*.91+tt*.55-.45));
        const twist=m*(b===0?1.26:.94)+tt*.75+f*.24;
        let offset=(v*(.135+.018*sin(tt))+z*.027)*cos(twist)+.038*v*v*sin(2*twist+tt)+.023*z*sin(m*1.65-tt);
        return h*(.5+scale*(mid-.5+arc+offset*power+(A[2+b]||0)*.03))+h*v*.011*sin(m*2.6+tt);
      };
      for(let j=0;j<countY;j++){
        const k=9100+b*900+j*8,v=(j+.5)/countY*2-1, z=rand[k]*2-1;
        const f=rand[k+1]-.5;
        const a=layers[b]*(.079+.29*rand[k+2]**2)*(.82+glow*.39);
        g.globalAlpha=Math.min(1,a);
        g.strokeStyle=grad;g.lineWidth=Math.max(.32,(.47+.66*rand[k+3])*s);
        g.beginPath();
        const path=[];
        for(let i=0;i<=xpts;i++){
          const x=i/xpts,y=fn(x,v,z,f);
          const p=force?shove(x*w,y):[x*w,y];
          if(!i)g.moveTo(...p);else g.lineTo(...p);
          path.push(p);
        }
        g.stroke();
        if(j%10===0 && glow>.01){
          g.lineWidth=s*8;g.globalAlpha=a*.26*glow;g.stroke();
        }
        paths.push(path);
      }
      const N=Math.floor((.08+d)*[6900,3300,1900][b]);
      for(let j=0;j<N;j++){
        let k=(j*7+13447+b*1598)%65527, z=rand[k+1];
        const x=((rand[k]+1-tm*(.015+.04*rand[k+2])-.018*(F.audioTravel||0))%1+1)%1;
        const a=x*xpts,i=a|0,f=a-i, line=paths[(z*countY)|0];
        const l=line[i],r=line[i+1];
        const noise=rand[k+5]**6;
        const X=l[0]+f*(r[0]-l[0]);
        const Y=l[1]+f*(r[1]-l[1])+u*(.004+.33*noise)*(rand[k+4]*2-1);
        const col=P[clamp(Math.floor(x*P.length+rand[k+6]*1.32-.66),0,P.length-1)];
        const v=rand[k+3],lum=(.52+.29*sin(tm*1.5+rand[k+6]*20)+v*.23)*layers[b];
        if(v>.972){
          pts.push([X,Y,col,(v-.972)/.028,lum]);
        } else {
          const size=(.58+2.76*v**7)*Math.max(.52,s);
          dot(X,Y,size,col,lum*(.7+.44*v));
        }
      }
    }
    constellation(pts,u*.129,F.links*1.1,13);
    for(let [x,y,c,v,l] of pts) {
      if(v>.78)flare(x,y,(1.18+Math.pow(v,12)*8)*s,c,.5+l*.64);
      else dot(x,y,(1.2+v*2.6)*s,c,l+.2);
    }
  }
  function helix(){
    const T=tm*.7+F.signal[2]+.35*(F.flow-1),s=u/780;
    nebula(.4,.5,.5,.58,P[1],.15);nebula(.82,.4,.4,.41,P[5],.14);stars(100+1450*F.density);
    const steps=Math.round((12+F.density*52)*clamp(w/h,.6,1.5)), pts=[];
    const project=(x,angle,r) => {
      let y=h*(.52-.32*(x-.5)+.048*sin(6.28*x-T*.6));
      const a=x*TAU*1.68+T+phase+angle+.14*(F.flow-1)*sin(8*x-T);
      return shove(x*w+.044*u*sin(a),y+cos(a)*u*r);
    };
    for(let j=0;j<2;j++){
      for(let layer=0;layer<28;layer++){
        const th=(j*PI)+(rand[layer]-.5)*.36;
        g.lineWidth=layer===0?2*s:s*.8;g.globalAlpha=layer===0?.85:.098;
        g.strokeStyle=P[j?5:1];g.beginPath();
        for(let i=-10;i<=190;i++){
          const p=project(i/180,th,.21+.038*sin(i*.048+layer+T));
          if(i===-10)g.moveTo(...p);else g.lineTo(...p);
        }
        g.stroke();
      }
    }
    for(let i=-4;i<steps+4;i++){
      const x=(i-(tm*.92%1))/steps;
      const a=project(x,0,.21),b=project(x,PI,.21);
      g.globalAlpha=F.links*.92;g.lineWidth=Math.max(.4,s*1.4);g.beginPath();g.moveTo(...a);g.lineTo(...b);g.strokeStyle=P[3];g.stroke();
      for(let j=0;j<2;j++){
        const p=j?b:a;
        const col=P[j?5:1];
        const depth=.6+.38*sin(x*TAU*1.68+T+phase+j*PI);
        flare(...p,(2.4+depth*3.5)*s,col,.49+depth*.54);
        for(let k=0;k<35;k++){
          const m=((i+5)*183+j*83+k*2)%65530;
          const q=project(x+rand[m]/steps,PI*j+(rand[m+1]-.5)*.42,.183+.062*rand[m+2]);
          dot(...q,(.4+rand[m+3]**3*2.1)*s,col,.21+rand[m+2]*depth);
          if(k%5===0)pts.push([...q,col,.8]);
        }
      }
      for(let k=0;k<15;k++){
        let z=k/14;
        dot(lerp(a[0],b[0],z),lerp(a[1],b[1],z),s*2,P[Math.round(z*6)],F.links);
      }
    }
    constellation(pts,u*.062,F.links*.6,3);
  }
  function vortex(){
    const T=tm*.17+phase, N=Math.floor(600+F.density*13500), s=u/800,pts=[];
    nebula(.5,.5,.55,.66,P[2],.19);stars(120+1200*F.density);
    let twist=1.63+F.flow*.46+F.signal[1]*.23;
    for(let i=0;i<N;i++){
      let k=(i*5+3143)%65530, a=rand[k], b=rand[k+1],v=rand[k+2],z=rand[k+3],q=rand[k+4];
      const r=(.026+a**1.23*.84)*u;
      let theta=T+Math.log(r/u+.001)*twist+Math.floor(b*3)*TAU/3+(v-.5)*(.10+1.62*z*z)+sin(tm*.65+q*TAU)*.087;
      const x=r*cos(theta),y=r*sin(theta)*.73+(q-.5)*u*.072*z;
      const p=shove(w*.5+x*.901+y*.433,h*.5+y*.901-x*.433);
      const col=P[clamp(Math.floor((a+z*.17)*6.4),0,6)];
      if(q>.99)pts.push([...p,col,b]);
      else dot(...p,s*(.45+3*q**6),col,.79-.48*a);
    }
    constellation(pts,u*.112,F.links,4);
    pts.forEach(p=>flare(p[0],p[1],s*(1.35+3*p[3]**4),p[2],.76));
    light(w/2,h/2,u*.25,P[0],.87*glow,0);
    flare(w/2,h/2,u*.016,P[1],1);
  }
  function terrain(){
    const T=tm*.35+phase,s=u/750,N=30+Math.round(F.density*80);
    nebula(.4,.46,.48,.42,P[2],.16);stars(280+F.density*1280);
    const rows=18+Math.round(F.density*68);
    let prev=[];
    for(let j=0;j<rows;j++){
      const z=(j/rows+tm*.055)%1,line=[],color=P[Math.floor(z*6.99)];
      for(let i=0;i<=N;i++){
        const x=i/N-.5,wx=x*10,wy=z*7;
        const y=(.397+.49*z**2.7+(.102*sin(wx+T)*cos(wy-T*.93)+.067*sin(wy+wx*.7+T*1.32)+.036*cos(wx*1.7-wy*.5-T)+.019*F.signal[3])*(.89+F.flow*.17));
        const p=shove(w*(.5+x*(1.1+z*.7)),h*y);
        line.push(p);
        dot(...p,s*(.55+z*1.68),color,.35+z*.54);
        if(rand[(i*111+j)%65535]>.995)flare(...p,3*s,color,.7);
      }
      if(F.links>0){
        g.strokeStyle=color;g.lineWidth=Math.max(.45,s*.8);g.globalAlpha=F.links*.65;
        g.beginPath();g.moveTo(...line[0]);for(let p of line)g.lineTo(...p);g.stroke();
        if(prev.length && z>1/rows){
          g.globalAlpha*=.64;g.beginPath();
          for(let i=0;i<=N;i++){g.moveTo(...line[i]);g.lineTo(...prev[i]);}
          g.stroke();
        }
      }
      prev=line;
    }
  }
  function draw(id,c,W,H,t,p,f){
    begin(c,W,H,t,p,f);
    if(id==='orbit'){ stars(260+f.density*1480);const n=drawOrbital(c,W,H,t,p,f);if(typeof n==='number') count+=n; }
    else ({drift,helix,vortex,terrain})[id]();
    if(useRaster){
      rc.putImageData(buffer,0,0);
      g.globalAlpha=1;g.globalCompositeOperation="lighter";
      g.drawImage(raster,0,0,w,h);
    }
    g.restore();
    return count;
  }
  return {draw};
})();
