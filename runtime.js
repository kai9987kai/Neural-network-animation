// Playback is a 60 Hz simulation, independent of the display refresh rate.
const dt=1/60;
let leftover=0,elapsed=0,frames=0,ready=false,dirty=false,cleared=false;
function currentValue(k){
  const base={glow:'glowStrength',links:'linkStrength',time:'scrollSpeed',temperature:'temperature'}[k];
  const v=num(base);
  if($('lfoTarget').value!==k)return v;
  return clamp(v*(1+Math.sin(TAU*state.clock/num('lfoPeriod'))*num('lfoAmount')/100),+$(base).min,+$(base).max);
}
function processNetwork(){
  const [output,hidden]=state.network.step(buildInputVector(),state.hidden);
  state.hidden=hidden;
  const temperature=currentValue('temperature');
  state.target=output.slice(0,12).map(v=>Math.tanh(v*temperature));
}
function advance(){
  state.tick++;state.clock=state.tick*dt;
  if(classic()){
    spawnFromNetwork(dt);updateShapes(dt);
  }else{
    const speed=currentValue('time')/.6;
    state.fieldTime+=dt*speed;
    state.audioTravel+=dt*speed*state.audioEnergy;
    state.scrollX+=36*speed*dt;
    if(state.tick%5===0)processNetwork();
    for(let i=0;i<12;i++)state.signal[i]=lerp(state.signal[i],state.target[i],.068);
  }
  cleared=false;
}
function resizeCanvas(redraw=true){
  const box=$('app').getBoundingClientRect();
  const wanted=$('quality').value==='auto'?clamp(window.devicePixelRatio||1,1,2.5):num('quality');
  const w=Math.max(1,Math.round(box.width)),h=Math.max(1,Math.round(box.height));
  const ratio=Math.min(wanted,Math.sqrt(12582912/(w*h)),8192/w,8192/h);
  if(canvas.width===Math.round(w*ratio)&&canvas.height===Math.round(h*ratio)&&DPR===ratio)return;
  const oldW=logicalWidth(),oldH=logicalHeight();
  DPR=ratio;canvas.width=Math.max(1,Math.round(w*DPR));canvas.height=Math.max(1,Math.round(h*DPR));
  ctx.setTransform(DPR,0,0,DPR,0,0);
  for(const s of state.shapes){
    s.x=state.scrollX+(s.x-state.scrollX)*logicalWidth()/oldW;
    s.y*=logicalHeight()/oldH;
  }
  $('resolution').textContent=canvas.width+' × '+canvas.height+' px';
  $('pixelRatio').textContent=DPR.toFixed(2)+'×';
  if(redraw&&ready)renderFrame(true);
}
function applyMode(){
  state.mode=controls.modeSelect.value;
  const dom=state.mode==='dom';
  domLayer.style.display=dom?'block':'none';
  for(const s of state.shapes){
    if(dom&&!s.element)createDomElement(s);
    if(!dom&&s.element){s.element.remove();s.element=null;}
  }
  syncCapture();
}
function clearAll(){
  domLayer.replaceChildren();state.shapes.length=0;state.scrollX=0;state.spawnAccumulator=0;
  cleared=true;renderFrame(true);
}
function refreshPalette(){
  const p=getPalette();
  for(const s of state.shapes){
    [s.fill,s.secondary,s.tertiary]=s.indices.map(i=>p[i]);
    if(s.element)s.element.style.color=s.element.style.background=s.fill;
  }
}
function restart(){
  domLayer.replaceChildren();state.shapes.length=0;state.scrollX=0;
  state.clock=state.tick=state.fieldTime=state.audioTravel=state.lastTime=leftover=0;
  cleared=false;initNetwork(false);applyMode();
  if(classic()){
    if(num('spawnRate')>0){
      const n=$('emitter').value==='scatter'?Math.min(54,Math.ceil(num('spawnRate')*2)):1;
      for(let i=0;i<n&&state.shapes.length<liveLimit();i++){
        const [out,hidden]=state.network.step(buildInputVector(),state.hidden);state.hidden=hidden;
        createShape(out);
      }
    }
  }else{
    processNetwork();state.signal=state.target.slice();
  }
  renderFrame(true);paintGraphs();
}
function renderField(W,H){
  const zoom=num('zoom')/100,ang=num('rotation')*Math.PI/180;
  const x=(state.pointer.x-W/2)/zoom,y=(state.pointer.y-H/2)/zoom;
  const pointer={...state.pointer,x:x*Math.cos(ang)+y*Math.sin(ang)+W/2,y:y*Math.cos(ang)-x*Math.sin(ang)+H/2};
  const f={density:num('density')/100,flow:num('flowStrength'),glow:currentValue('glow'),links:currentValue('links'),energy:state.audioEnergy,
    seed:state.seed,signal:state.signal,audioTravel:state.audioTravel,mouseMode:$('mouseMode').value,pointer,blend:$('blendSelect').value};
  ctx.save();ctx.translate(W/2,H/2);ctx.rotate(ang);ctx.scale(zoom,zoom);ctx.translate(-W/2,-H/2);
  const points=Fields.draw(selectScene(),ctx,W,H,state.fieldTime,getPalette(),f);
  ctx.restore();return points;
}
// One blur pass for the whole layer avoids repeating a large blur for every limb.
const layer=document.createElement('canvas'),layerCtx=layer.getContext('2d');
const halo=document.createElement('canvas'),haloCtx=halo.getContext('2d');
let groupPass=false;
function renderClassic(W,H){
  const main=ctx,blend=$('blendSelect').value,glow=currentValue('glow');
  groupPass=glow>0&&$('bloom').value==='batch'&&'filter' in main;
  if(groupPass){
    if(layer.width!==canvas.width||layer.height!==canvas.height||!layer.dataset.sized){
      layer.width=canvas.width;layer.height=canvas.height;layer.dataset.sized='yes';
      halo.width=Math.ceil(canvas.width/3);halo.height=Math.ceil(canvas.height/3);
    }
    ctx=layerCtx;ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);
  }
  ctx.save();
  try{
    ctx.globalCompositeOperation=blend;
    for(const s of state.shapes){
      const x=s.x-state.scrollX;
      if(x>-320&&x<W+320)drawShape(s,x,s.y);
    }
  }finally{ctx.restore();ctx=main;groupPass=false;}
  if(glow>0&&$('bloom').value==='batch'&&'filter' in main){
    haloCtx.clearRect(0,0,halo.width,halo.height);
    haloCtx.drawImage(layer,0,0,halo.width,halo.height);
    ctx.save();ctx.resetTransform();ctx.globalCompositeOperation=blend;
    ctx.filter='blur('+Math.max(.6,glow*DPR*.45)+'px)';
    ctx.globalAlpha=Math.min(.9,glow*.044);
    ctx.drawImage(halo,0,0,canvas.width,canvas.height);
    ctx.filter='none';ctx.globalAlpha=1;ctx.drawImage(layer,0,0);ctx.restore();
  }
}
function renderFrame(clean=false,captureDOM=false){
  dirty=false;
  const W=logicalWidth(),H=logicalHeight();
  const trail=clean?0:num('trailStrength');
  if(!trail)ctx.clearRect(0,0,W,H);
  drawBackground(W,H,1-trail);
  let amount=0;
  if(!cleared&&classic()){
    if(currentValue('links')>.001)drawLinks(W,H);
    if(state.mode==='canvas'||captureDOM){
      renderClassic(W,H);
    }else renderDOM();
    amount=state.shapes.length;
  }else if(!cleared)amount=renderField(W,H);
  if(classic())drawForeground(W,H);
  const time=state.clock,pad=x=>String(x).padStart(2,'0');
  $('time').firstChild.nodeValue=pad(Math.floor(time/60))+':'+pad(Math.floor(time)%60);
  $('time').lastChild.textContent='.'+pad(Math.floor(state.tick%60*100/60));
  shapeHud.textContent=classic()?String(amount):amount.toLocaleString('en-GB');
}
function updateState(){
  document.body.classList.toggle('paused',!state.running);
  stateReadout.textContent=state.running?'Live':'Paused';
  icon($('toggleAnimation'),state.running?'pause':'play',state.running?'Pause (Space)':'Play (Space)');
  fpsHud.textContent=state.running?'–':'0';elapsed=frames=state.lastTime=0;
}
function startStop(){
  state.running=!state.running;updateState();
}
function step(){
  if(state.running)startStop();
  leftover=0;advance();renderFrame();paintGraphs();
}
function paintGraphs(){
  if(!state.network||player)return;
  if(!$('motion').hidden){
    const q=$('modGraph').getContext('2d');q.clearRect(0,0,580,128);
    const active=$('lfoTarget').value!=='none',d=active?num('lfoAmount')*.48:0;
    const y=f=>64-d*Math.sin(TAU*f);
    q.strokeStyle='#353443';q.lineWidth=2;q.beginPath();q.moveTo(0,64);q.lineTo(580,64);q.stroke();
    q.strokeStyle=active?'#b29aff':'#595966';q.lineWidth=3;q.beginPath();
    for(let i=0;i<=580;i+=2)q.lineTo(i,y(i/580));q.stroke();
    if(active){
      const p=(state.clock/num('lfoPeriod'))%1;
      q.beginPath();q.fillStyle='#dfd2ff';q.arc(p*580,y(p),7,0,TAU);q.fill();
    }
  }
  if(!$('engine').hidden){
    const q=$('scope').getContext('2d');q.clearRect(0,0,580,160);
    const step=556/state.hidden.length;
    q.fillStyle='#333241';q.fillRect(12,79,556,2);
    state.hidden.forEach((v,i)=>{
      q.fillStyle=v>0?'#ae9aff':'#61daff';
      q.fillRect(13+i*step,80,step-2,-v*74);
    });
    $('memory').textContent=state.network.type==='rnn'?'Recurrent':state.network.memory.length+' / '+state.network.memoryLimit+' memory';
  }
}
let lastMeter=0;
function loop(t){
  const delta=state.lastTime?Math.max(0,(t-state.lastTime)/1000):0;state.lastTime=t;
  if(!document.hidden){
    updateAudio();
    let changed=false;
    if(state.running){
      leftover+=Math.min(delta,.2)*num('playSpeed');
      while(leftover+1e-9>=dt){advance();leftover-=dt;changed=true;}
      elapsed+=delta;
    }
    if(changed||dirty){renderFrame(dirty);frames++;}
    if(elapsed>=.55){
      fpsHud.textContent=Math.round(frames/elapsed);elapsed=frames=0;
    }
    if(t-lastMeter>=75){
      lastMeter=t;
      const active=!!state.micStream||!mediaTrack.paused;
      $('openAudio').classList.toggle('active',active);
      $('openAudio').title=state.micStream?'Microphone active':active?'Playing local audio':'Audio reactivity';
      audioHud.textContent=state.audioEnergy.toFixed(2);$('energy').value=state.audioEnergy;
      if(state.running)paintGraphs();
    }
  }
  requestAnimationFrame(loop);
}
