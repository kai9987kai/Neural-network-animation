/* Seeded 3D stellar shell and orbital dust. All geometry is sampled once
   in object space. Animation is evaluated at simulation time. */
const drawOrbital = (() => {
  const TAU = Math.PI * 2, cos = Math.cos, sin = Math.sin;
  const models = new Map(), brushes = new Map();
  function cached(store, key, limit, build) {
    if (!store.has(key)) {
      if (store.size >= limit) store.delete(store.keys().next().value);
      store.set(key, build());
    }
    return store.get(key);
  }

  function model(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0),16777619);
    const rand = () => {
      h = (Math.imul(h,1664525) + 1013904223) >>> 0;
      return h / 4294967296;
    };
    const jitter = () => rand() + rand() + rand() - 1.5;
    const origin = rand() * TAU;
    const shell = [], edges = [], rings = [];
    for (let i=0; i<1150; ++i) {
      const angle = TAU * rand(), y = rand() * 2 - 1;
      const v = Math.sqrt(1 - y*y), x = cos(angle) * v, z = sin(angle) * v;
      const r = 1 + jitter() * .061 + .023*sin(7*angle+origin)*sin(y*11);
      const p = {
        x:x*r, y:y*r, z:z*r, phase:rand()*TAU, shade:Math.floor(rand()*7),
        size:.42 + 2.1*rand()**5, hot:rand()<.032
      };
      // Immutable local connectivity avoids flickering links during rotation.
      for (let j=0; j<i; ++j) {
        const q = shell[j];
        const d = (q.x-p.x)**2 + (q.y-p.y)**2 + (q.z-p.z)**2;
        if (d < .046 && (d < .022 || rand() > .52)) {
          edges.push({p, q, i, bright:rand()<.16});
        }
      }
      shell.push(p);
    }

    // Orbital radius, position angle, foreshortening, speed, population, spread, light.
    [
      [2.04,-.46,.31,.20,900,.038,.49],
      [1.90,-.49,.31,.24,500,.009,.32],
      [1.64,-.46,.34,.32,1450,.068,.92],
      [1.57,-.465,.34,.34,780,.006,.84],
      [1.41,-.48,.30,.40,500,.008,.42],
      [1.51,.72,.40,-.28,730,.032,.58],
      [1.54,.72,.38,-.23,340,.012,.34],
      [1.27,-1.20,.46,.41,640,.032,.54],
      [1.18,-1.23,.44,.51,310,.01,.29]
    ].forEach(([r,a,k,speed,count,spread,light],idx) => {
      const dust = [], phase = TAU*rand();
      for (let i=0; i<count; ++i) {
        const main = i === 0;
        const tail = !main && rand() < .23;
        const phi = main ? 0 : tail ? -Math.sign(speed)*.85*rand()**2 : rand()*TAU;
        const radius = r + (main ? 0 : jitter()*spread*(tail ? .43 : 1));
        const fuzz = rand() < .12 ? .085 : .84*spread;
        dust.push({
          x: cos(phi)*radius, y: sin(phi)*radius,
          drift: main ? 0 : jitter() * fuzz * (tail ? .18 : 1),
          size:main ? 3.4 : (.28 + rand()**6 * 1.1) * (tail ? 1.42 : 1),
          shade: Math.floor(rand()*7), hot:main && light > .4
        });
      }
      rings.push({r,a,k,speed,light,phase,dust,idx});
    });
    return {shell, edges, rings, origin};
  }

  // A radial sprite has a sub-pixel bright core even when glow is zero.
  function brush(color, glow, hot) {
    return cached(brushes, color+'-'+glow+'-'+hot, 72, () => {
      const c = document.createElement('canvas');
      const n = hot ? 192 : 64;
      c.width = c.height = n;
      const g = c.getContext('2d'), half = n/2;
      const grad = g.createRadialGradient(half,half,0,half,half,half);
      const tint = x => color + Math.round(255*x).toString(16).padStart(2,'0');
      if (hot) {
        grad.addColorStop(0,'#ffffff');
        grad.addColorStop(.045,'#ffffff');
        grad.addColorStop(.081,color);
        grad.addColorStop(.144,tint(.53*glow));
        grad.addColorStop(.26,tint(.27*glow));
        grad.addColorStop(.52,tint(.092*glow));
      } else {
        grad.addColorStop(0,'#ffffff');
        grad.addColorStop(.105,color);
        grad.addColorStop(.19,tint(.88));
        grad.addColorStop(.27,tint(.31*glow));
        grad.addColorStop(.46,tint(.14*glow));
      }
      grad.addColorStop(1,tint(0));
      g.fillStyle=grad;
      g.fillRect(0,0,n,n);
      if (hot && glow) {
        const ray = g.createLinearGradient(0,0,n,0);
        ray.addColorStop(0,tint(0)); ray.addColorStop(.5,'#ffffff'); ray.addColorStop(1,tint(0));
        g.translate(half,half); g.rotate(-.32);
        g.globalAlpha = glow*.91; g.translate(-half,-half);
        g.fillStyle=ray;
        for(let i=0;i<2;++i) {
          g.beginPath();
          g.moveTo(half,half-1.7); g.lineTo(n,half);
          g.lineTo(half,half+1.7); g.lineTo(0,half); g.fill();
          g.translate(half,half); g.rotate(Math.PI/2); g.scale(.6,1); g.translate(-half,-half);
        }
      }
      return c;
    });
  }
  return function drawOrbital(ctx,W,H,t,palette,f) {
    const {seed, energy, pointer, mouseMode, links, flow, signal} = f;
    const {shell,edges,rings,origin} = cached(models,seed,8,()=>model(seed));
    const val = i => signal?.[i] || 0;
    const density = Math.max(0, Math.min(1,f.density)) * Math.min(1,.67 + Math.min(W,H)/580);
    const glow = Math.round(Math.max(0,Math.min(1,f.glow/32))*8)/8;
    const dots = palette.map(c=>brush(c,glow,false));
    const stars = palette.map(c=>brush(c,glow,true));
    const R = Math.min(W*.25,H*.30) * (1+.056*energy+.021*val(0));
    if (!(R>0)) return;
    const zoom = Math.max(.28,Math.min(1.8,Math.pow(R/180,.62)));
    const cursor = pointer?.inside && !['none','neural'].includes(mouseMode);
    const dx = cursor ? pointer.x-W/2 : 0, dy = cursor ? pointer.y-H/2 : 0;
    const attract = mouseMode === 'repel' ? -.14 : mouseMode === 'attract' ? .16 : 0;
    const orbit = mouseMode === 'orbit' ? .55 : 0;
    const spin = t * (.4 + .6*flow);
    const rot = origin + spin*.16 + .09*val(1) + orbit*dx/R;
    const tilt = .41 + .18*sin(.17*spin) + .10*val(2) + orbit*dy/R;
    const c = cos(rot), s = sin(rot), u = cos(tilt), v = sin(tilt);
    const roll = -.16+.06*cos(spin*.14);
    ctx.save();
    ctx.translate(W/2+dx*attract,H/2+dy*attract);
    ctx.rotate(roll);
    ctx.globalCompositeOperation=f.blend||'lighter';

    function spark(x,y,size,shade,hot,alpha) {
      if (!hot && size < 1.08) {
        const r = zoom*size*1.05;
        ctx.fillStyle = palette[shade];
        ctx.globalAlpha = Math.max(0,Math.min(1,alpha*.86));
        ctx.fillRect(x-r,y-r,r*2,r*2);
        return;
      }
      const half = zoom * size * (hot ? 11 : 4.4);
      ctx.globalAlpha = Math.max(0,Math.min(1,alpha));
      ctx.drawImage(hot ? stars[shade] : dots[shade],x-half,y-half,half*2,half*2);
    }
    if (glow) {
      // Limb brightening leaves the interior of the lattice translucent.
      const g = ctx.createRadialGradient(0,0,0,0,0,R*1.46);
      g.addColorStop(0,palette[1]+'05'); g.addColorStop(.51,palette[4]+'16');
      g.addColorStop(.67,palette[1]+'31'); g.addColorStop(.736,palette[0]+'1f');
      g.addColorStop(1,palette[0]+'00');
      ctx.fillStyle=g;
      ctx.globalAlpha=glow*(.65+density*.7+energy*.5);
      ctx.fillRect(-R*1.46,-R*1.46,R*2.92,R*2.92);
    }

    const n = Math.floor(shell.length * density);
    for(let i=0;i<n;++i) {
      const p = shell[i], a = p.x*c + p.z*s, b = p.z*c - p.x*s;
      p.depth = p.y*v + b*u;
      const r = R * (1+.015*flow*sin(3*a+2*b+spin*.45) + .011*sin(p.phase+t));
      p.sx = a*r; p.sy = (p.y*u-b*v)*r;
    }
    if(links>0) {
      for(let band=0;band<3;++band) {
        ctx.beginPath();
        for(const edge of edges) {
          if (edge.i>=n) break;
          const {p,q,bright}=edge;
          if ((p.depth < -.12 ? 0 : bright ? 2 : 1) !== band) continue;
          ctx.moveTo(p.sx,p.sy);
          ctx.lineTo(q.sx,q.sy);
        }
        ctx.globalAlpha = Math.min(1,[.18,.46,.88][band]*links*(1+.7*energy));
        ctx.strokeStyle = palette[[4,1,2][band]];
        ctx.lineWidth = Math.max(.55,zoom*.70);
        ctx.stroke();
      }
    }
    for(let i=0;i<n;++i) {
      const p=shell[i], near=(1+p.depth)*.5;
      const pulse = .79+.21*sin(t*2+p.phase);
      spark(p.sx,p.sy,p.size*(.74+.5*near)*pulse*(1+energy*.55),p.shade,p.hot,
            (.29+.81*near)*(p.hot ? 1.25 : 1));
    }

    for(const ring of rings) {
      const {r,phase,idx,light,dust}=ring;
      const plane = ring.a - roll + .094*sin(spin*.16 + r*2) + .055*val(3+idx%3) + .15*orbit*dy/R;
      const k = ring.k + .068*sin(spin*.27 + ring.a*3) + val(6)*.05;
      const angle = spin*ring.speed + phase + .12*val(7);
      const ca=cos(angle), sa=sin(angle);
      ctx.save();
      ctx.rotate(plane);
      ctx.lineWidth=Math.max(.53,zoom*.78);
      ctx.strokeStyle=palette[idx%7];
      ctx.globalAlpha=.58*light*(.6+.7*density);
      ctx.beginPath();
      ctx.ellipse(0,0,R*r,R*r*k,0,0,TAU);
      ctx.stroke();
      for(let i=0,m=Math.floor(dust.length*density);i<m;++i) {
        const p=dust[i];
        const a=p.x*ca-p.y*sa, b=p.y*ca+p.x*sa;
        const depth=.72+.28*b/r;
        const opacity=light*(.35+.91*depth);
        spark(R*a,R*(k*b+p.drift),p.size*(.79+.33*depth)*(1+energy*.47),p.shade,p.hot,
              p.hot ? .98 : opacity);
      }
      ctx.restore();
    }
    ctx.restore();
    return n + rings.reduce((sum,r)=>sum+Math.floor(r.dust.length*density),0);
  };
})();
