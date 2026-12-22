// Small inline icon set. Paths use a common 24-unit grid.
const paths={
 undo:'M9 5 4 10l5 5 M5 10h9c6 0 7 7 4 9',
 redo:'M15 5l5 5-5 5 M19 10h-9c-6 0-7 7-4 9',
 bookmark:'M6 4q0-1 1-1h10q1 0 1 1v17l-6-4-6 4Z',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 1 1 1h14q1 0 1-1v-4',
 upload:'M12 16V3M7 8l5-5 5 5M4 15v4q0 1 1 1h14q1 0 1-1v-4',
 layers:'m12 3 10 5-10 5L2 8Z M2 12l10 5 10-5M2 16l10 5 10-5',
 motion:'M2 9q2 0 5-3t5 0 5 0 5-1M2 14q2 0 5-3t5 0 5 0 5-1M2 19q2 0 5-3t5 0 5 0 5-1',
 chip:'M6 5h12q1 0 1 1v12q0 1-1 1H6q-1 0-1-1V6q0-1 1-1ZM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 nodes:'M8 6a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0m13 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M11 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M8 7l8 3M6 9l2 6m3 2 6-4',
 focus:'M9 4H5q-1 0-1 1v4m11-5h4q1 0 1 1v4M4 15v4q0 1 1 1h4m6 0h4q1 0 1-1v-4M9 12h6',
 exit:'M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6',
 expand:'M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4M4 4l6 6m4 4 6 6',
 play:'M7 4.3Q6 4 6 5.2v13.6q0 1.2 1 1L19 13q1.4-1 0-2Z',
 pause:'M5.8 5q0-1 1-1h2.6q1 0 1 1v14q0 1-1 1H6.8q-1 0-1-1ZM13.8 5q0-1 1-1h2.6q1 0 1 1v14q0 1-1 1h-2.6q-1 0-1-1Z',
 restart:'M4 4v6h6 M4.6 9.2A8.5 8.5 0 1 1 4 15',
 step:'M6 5v14l10-7ZM19 5v14',
 wave:'M2 10v4m4-8v12m4-16v20m4-16v12m4-10v8m4-6v4',
 camera:'M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 keyboard:'M3 5h18q1 0 1 1v12q0 1-1 1H3q-1 0-1-1V6q0-1 1-1M6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15h8',
 shuffle:'M3 6h1c8 0 7 12 14 12h3m-3-3 3 3-3 3M3 18h1q3 0 5-3m5-7q2-2 4-2h3m-3-3 3 3-3 3',
 dice:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM8 8h.1M16 8h.1M12 12h.1M8 16h.1M16 16h.1',
 clear:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 shapes:'M12 3l5 8H7Zm-1 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0M14 14h7v7h-7Z',
 close:'M6 6l12 12M6 18 18 6',check:'M5 12l4 4L19 6',code:'M7 7l-5 5 5 5m10-10 5 5-5 5m-4-14-3 18'
};
const all=selector=>Array.from(document.querySelectorAll(selector));
function icon(el,name,title){
  if(title)el.title=title;
  if(el.title && !el.textContent.trim())el.setAttribute('aria-label',el.title);
  el.querySelector('svg')?.remove();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','glyph');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);
  if(name==='play'||name==='pause'){path.setAttribute('fill','currentColor');path.setAttribute('stroke','none');}
  svg.append(path);el.prepend(svg);
}
const selectScene=()=> $('sceneSelect').value;
const classic=()=>selectScene()==='classic';
const num=id=>Number($(id).value);
const sceneData={
  drift:{label:'Drift',seed:'Aether',palette:'prism',density:67,glow:22,links:.56},
  orbit:{label:'Orbit',seed:'helios',palette:'solar',density:65,glow:22,links:.6},
  helix:{label:'Helix',seed:'Indigo',palette:'tide',density:69,glow:19,links:.62},
  vortex:{label:'Vortex',seed:'Rosette',palette:'rose',density:85,glow:19,links:.42},
  terrain:{label:'Terrain',seed:'Tidal',palette:'mint',density:71,glow:22,links:.55},
  classic:{label:'Classic',seed:'Geodesic',palette:'ultra',density:66,glow:16,links:.35}
};
const configIds=['modeSelect','networkSelect','spawnRate','scrollSpeed','maxShapes','decay','paletteSelect','seedInput','temperature','hiddenSizeSelect','shapeCap','grammarSelect','symmetrySelect','trailStrength','linkStrength','flowStrength','glowStrength','backgroundSelect','blendSelect','mouseMode','sceneSelect','density','playSpeed','zoom','rotation','lfoPeriod','lfoTarget','lfoAmount','quality','audioGain','emitter','bloom'];
const defaults=currentConfig();
function currentConfig(){
  const cfg={version:3};
  for(const id of configIds)cfg[id]=$(id).value;
  cfg.custom=palettes.custom.slice();
  return cfg;
}
function sceneConfig(id){
  const d=sceneData[id];
  const cfg={...defaults,sceneSelect:id,seedInput:d.seed,paletteSelect:d.palette,density:d.density,glowStrength:d.glow,linkStrength:d.links,quality:$('quality').value,audioGain:$('audioGain').value,custom:palettes.custom.slice()};
  if(id==='classic')Object.assign(cfg,{spawnRate:12,scrollSpeed:1.1,temperature:1.3,decay:.004,flowStrength:.65,backgroundSelect:'deep'});
  return cfg;
}
const embedded=JSON.parse($('embedded').textContent);
const player=!!embedded;
const templateSource=player?'':'<!doctype html>\n'+document.documentElement.outerHTML;
let statusTimeout;
function setStatus(msg){
  clearTimeout(statusTimeout);
  const parent=document.querySelector('dialog[open]')||document.body;
  if(statusEl.parentElement!==parent)parent.append(statusEl);
  statusEl.textContent=msg;statusEl.classList.add('show');
  statusTimeout=setTimeout(()=>statusEl.classList.remove('show'),2700);
}
function validate(raw){
  if(!raw||Array.isArray(raw)||typeof raw!=='object'||!configIds.some(k=>Object.hasOwn(raw,k)))throw Error('No recognised HyperLab settings.');
  const legacy=!Object.hasOwn(raw,'sceneSelect');
  const cfg=legacy?{...defaults,sceneSelect:'classic',blendSelect:'screen',paletteSelect:'neon',glowStrength:16,linkStrength:.28,flowStrength:.65,backgroundSelect:'deep',emitter:'edge',bloom:'each'}:{...defaults};
  for(const id of configIds){
    if(!Object.hasOwn(raw,id))continue;
    const el=$(id),v=raw[id];
    if(!['number','string'].includes(typeof v))throw Error('Invalid setting for '+id+'.');
    if(el.tagName==='SELECT'){
      if(!Array.from(el.options).some(o=>o.value===String(v)))throw Error('Unknown option for '+id+'.');
      cfg[id]=String(v);
    }else if(el.type==='text'){
      cfg[id]=String(v).slice(0,256);
    }else{
      if(v===''||!Number.isFinite(+v))throw Error('Invalid number for '+id+'.');
      const min=+el.min, step=Number(el.step)||1;
      cfg[id]=Number((min+Math.round((clamp(+v,min,+el.max)-min)/step)*step).toFixed(6));
    }
  }
  if(raw.custom!=null){
    if(!Array.isArray(raw.custom)||raw.custom.length!==7||raw.custom.some(c=>typeof c!=='string'||!/^#[0-9a-fA-F]{6}$/.test(c)))throw Error('Invalid custom palette.');
    cfg.custom=raw.custom.slice();
  }
  if(cfg.modeSelect==='dom')cfg.sceneSelect='classic';
  // v2 always supplied pointer coordinates, even with forces disabled.
  if(legacy && cfg.mouseMode==='none')cfg.mouseMode='neural';
  return cfg;
}
let memoryOnly=false,localPresets=[],presetWarning=false;
const historyList=[],forward=[];
let saved=null,delaySave,editKey='',lastEdit=0;
function storageProblem(){
  if(memoryOnly)return;
  memoryOnly=true;
  $('storageInfo').textContent='Browser storage is unavailable. Changes are temporary. Export JSON before closing.';
  setStatus('Temporary session. Use Export JSON to keep your settings.');
}
function readStored(){
  if(player)return embedded;
  let prior=null;
  try{
    const data=localStorage.getItem('hyperlab_presets');
    if(data){
      try{
        const list=JSON.parse(data);
        if(!Array.isArray(list))throw Error();
        localPresets=list;
      }catch{presetWarning=true;$('storageInfo').textContent='Saved presets could not be read. Export JSON to save this setup separately.';}
    }
    const session=localStorage.getItem('hyperlab_session');
    if(session){try{prior=JSON.parse(session);}catch{setStatus('Session unreadable. Loaded the default scene.');}}
  }catch{storageProblem();}
  return prior;
}
function storeNow(){
  clearTimeout(delaySave);
  if(player||memoryOnly)return;
  try{localStorage.setItem('hyperlab_session',JSON.stringify(saved));}catch{storageProblem();}
}
function syncHistory(){
  $('undo').disabled=!historyList.length;$('redo').disabled=!forward.length;
}
function remember(key='',write=true){
  const next=currentConfig();
  if(JSON.stringify(next)===JSON.stringify(saved))return;
  const now=performance.now();
  if(saved && (key===''||editKey!==key||now-lastEdit>900)){
    historyList.push(saved);
    if(historyList.length>80)historyList.shift();
  }
  editKey=key;lastEdit=now;saved=next;
  forward.length=0;syncHistory();
  if(write)storeNow();
  else {clearTimeout(delaySave);delaySave=setTimeout(storeNow,160);}
}
function travel(back){
  const from=back?historyList:forward,to=back?forward:historyList;
  if(!from.length)return;
  to.push(saved);applyConfig(from.pop(),false);editKey='';saved=currentConfig();syncHistory();storeNow();
}
function applyConfig(raw,record=true){
  const cfg=validate(raw);
  palettes.custom=cfg.custom.slice();
  for(const id of configIds)$(id).value=cfg[id];
  if(!$('seedInput').value.trim())$('seedInput').value=newSeed();
  updateLabels();resizeCanvas(false);restart();
  if(record)remember();
}
const newSeed=()=>Math.random().toString(36).slice(2,10).toUpperCase();
function pickScene(id){applyConfig(sceneConfig(id));}
function exportConfig(){
  const payload={name:'HyperLab Config',exportedAt:new Date().toISOString(),config:currentConfig()};
  downloadBlob(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),'hyperlab_config.json');
}
function savePlayer(){
  const data=JSON.stringify(currentConfig()).replace(/</g,'\\u003c');
  const html=templateSource.replace(/(<script id="embedded" type="application\/json">)null(<\/script>)/,(_,open,close)=>open+data+close);
  downloadBlob(new Blob([html],{type:'text/html'}),'HyperLab-'+selectScene()+'.html');
  setStatus('Player saved. Space pauses playback and F toggles fullscreen.');
}
async function importFile(file){
  if(!file)return;
  try{
    if(file.size>1024*1024)throw Error('File exceeds 1 MB.');
    const raw=JSON.parse(await file.text());
    applyConfig(raw.config??raw);
    if($('presets').open)$('presets').close();
    setStatus('Imported settings.');
  }catch(e){setStatus('Import failed. '+(e instanceof SyntaxError?'Invalid JSON.':e.message));}
}
function writePresets(){
  if(!memoryOnly&&!presetWarning)try{localStorage.setItem('hyperlab_presets',JSON.stringify(localPresets));}catch{storageProblem();}
  renderPresets();
}
function savePreset(){
  if(presetWarning)return;
  const name=$('presetName').value.trim().slice(0,60)||('Preset '+(localPresets.length+1));
  localPresets.push({name,config:currentConfig(),savedAt:new Date().toISOString()});
  $('presetName').value='';writePresets();
  setStatus(memoryOnly?'Kept for this session only.':'Saved “'+name+'”');
}
function renderPresets(){
  const box=$('presetList');box.replaceChildren();$('savePreset').disabled=presetWarning;
  if(!localPresets.length){
    const hint=document.createElement('p');hint.className='hint';hint.textContent=presetWarning?'Presets unavailable.':'Save the current seed, colours and motion settings here.';box.append(hint);
  }
  localPresets.forEach((item,i)=>{
    const row=document.createElement('div');row.className='saved';
    const del=document.createElement('button'),load=document.createElement('button'),swatch=document.createElement('div');
    const name=typeof item?.name==='string' && item.name.trim()?item.name.slice(0,60):('Preset '+(i+1));
    const cfg=item?.config??item;
    swatch.className='preview';
    try{
      const checked=validate(cfg);const p=checked.paletteSelect==='custom'?checked.custom:palettes[checked.paletteSelect];
      swatch.style.background='linear-gradient(90deg,'+p.join(',')+')';
    }catch{swatch.textContent='?';}
    load.textContent=name;load.className='preset';load.title='Load “'+name+'”';
    del.className='icon';icon(del,'clear','Delete '+name);
    load.onclick=()=>{try{applyConfig(cfg);$('presets').close();setStatus('Loaded “'+name+'”');}catch(e){setStatus(e.message);}};
    del.onclick=()=>{if(confirm('Delete “'+name+'”?')){localPresets.splice(i,1);writePresets();}};
    load.oncontextmenu=e=>{e.preventDefault();del.click();};
    row.append(swatch,load,del);box.append(row);
  });
}
function chooseTab(tab){
  all('[role=tab]').forEach(b=>{
    const active=b===tab;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;
    $(b.getAttribute('aria-controls')).hidden=!active;
  });
  $('scrollArea').scrollTop=0;paintGraphs();
}
function updateLabels(){
  const values={
    densityLabel:num('density')+'%',glowLabel:num('glowStrength'),linkLabel:Math.round(num('linkStrength')*100)+'%',trailLabel:Math.round(num('trailStrength')*100)+'%',
    spawnRateLabel:num('spawnRate')+'/s',scrollSpeedLabel:num('scrollSpeed').toFixed(1),decayLabel:num('decay').toFixed(4),
    tempLabel:num('temperature').toFixed(2),flowLabel:num('flowStrength').toFixed(2),periodLabel:num('lfoPeriod')+'s',lfoLabel:num('lfoAmount')+'%',
    zoomLabel:num('zoom')+'%',rotationLabel:num('rotation')+'°'
  };
  for(const [id,v] of Object.entries(values))$(id).textContent=v;
  $('speedTitle').textContent=classic()?'Scroll speed':'Drift speed';
  $('scrollSpeed').title=classic()?'Pixels per simulation frame':'0.6 is the original speed';
  $('sceneTitle').textContent=$('sceneSelect').selectedOptions[0].textContent;
  $('unit').textContent=classic()?'shapes':'particles';
  $('lfoPeriod').disabled=$('lfoAmount').disabled=$('lfoTarget').value==='none';
  document.body.classList.toggle('classic',classic());
  for(const el of all('.tile'))el.setAttribute('aria-pressed',String(el.dataset.scene===selectScene()));
  all('input[type=range]').forEach(el=>{
    el.style.setProperty('--p',100*(Number(el.value)-Number(el.min))/(Number(el.max)-Number(el.min))+'%');
  });
  const p=getPalette();
  all('#swatches input').forEach((el,i)=>{
    if(el.value!==p[i].toLowerCase())el.value=p[i];
    el.style.setProperty('--colour',p[i]);el.title='Edit colour '+(i+1)+' · '+p[i];
  });
  paintGraphs();
}
function makeTools(){
  all('[data-icon]').forEach(el=>icon(el,el.dataset.icon));
  all('dialog').forEach(el=>el.setAttribute('aria-label',el.querySelector('h2').textContent));
  all('.row input[type=range]').forEach(el=>{const out=el.parentElement.querySelector('output');if(out)out.setAttribute('for',el.id);});
  for(const [id,d] of Object.entries(sceneData)){
    const el=document.createElement('button');el.className='tile';el.dataset.scene=id;
    el.title=$('sceneSelect').querySelector('[value="'+id+'"]').textContent;
    const label=document.createElement('span');label.textContent=d.label;
    const thumb=document.createElement('canvas');thumb.width=294;thumb.height=216;
    el.append(thumb,label);icon(el,'check');el.onclick=()=>pickScene(id);$('scenes').append(el);
    const q=thumb.getContext('2d'),p=palettes[d.palette];
    q.fillStyle='#05071a';q.fillRect(0,0,294,216);
    if(id==='classic'){
      const r=createSeededRNG('shapes');
      for(let i=0;i<48;i++){
        const x=r()*294,y=r()*216,rad=3+r()**3*34;
        q.save();q.translate(x,y);q.rotate(r()*TAU);q.shadowColor=q.fillStyle=q.strokeStyle=p[i%7];
        q.globalAlpha=.42+r()*.58;q.shadowBlur=13;q.lineWidth=2.6;
        if(i%3===0){q.beginPath();q.arc(0,0,rad,0,TAU);q.stroke();}
        else if(i%3===1){q.beginPath();q.moveTo(-rad,rad*.65);q.lineTo(rad,rad*.65);q.lineTo(0,-rad);q.closePath();q.fill();}
        else q.fillRect(-rad*.6,-rad*.6,rad*1.2,rad*1.2);
        q.restore();
      }
    }else{
      q.save();q.translate(147,92);const z=id==='orbit'?1.12:id==='terrain'?1.33:1.18;q.scale(z,z);q.translate(-147,-108);
      Fields.draw(id,q,294,216,id==='drift'?9:0,p,{seed:d.seed,density:id==='drift'?.43:d.density/100,glow:27,links:.77,flow:1,energy:.06,signal:Array(12).fill(.1),pointer:{inside:false},mouseMode:'none'});
      q.restore();
    }
  }
  for(let i=0;i<7;i++){
    const el=document.createElement('input');el.type='color';el.setAttribute('aria-label','Edit palette colour '+(i+1));$('swatches').append(el);
    el.oninput=()=>{palettes.custom=getPalette().slice();palettes.custom[i]=el.value;$('paletteSelect').value='custom';refreshPalette();updateLabels();remember('color'+i,false);renderFrame(true);};
    el.onchange=()=>{editKey='';storeNow();};
  }
  const keys={'Space':'Play or pause','Home':'Restart from seed','.':'Step one frame','S':'Save a PNG','R':'Start or stop recording','H':'Hide or show controls','F':'Toggle fullscreen','C':'Clear canvas','Ctrl Z':'Undo settings','Ctrl Shift Z':'Redo settings','?':'Show shortcuts'};
  for(const [key,label] of Object.entries(keys)){
    const line=document.createElement('div'),k=document.createElement('kbd');k.textContent=key;line.append(label,k);$('shortcutList').append(line);
  }
}
