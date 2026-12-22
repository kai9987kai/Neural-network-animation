// Events, presets and playback shortcuts
function handleControl(id,final){
  const el=$(id);
  if(el.type==='number'){
    if(!final&&(el.value===''||!el.validity.valid))return;
    el.value=clamp(Math.round(Number(el.value)||0),+el.min,+el.max);
  }
  if(id==='seedInput'&&final&&!el.value.trim())el.value=newSeed();
  if(id==='sceneSelect'){if(!classic())$('modeSelect').value='canvas';}
  else if((id==='modeSelect'&&el.value==='dom')||id==='grammarSelect'||id==='emitter')$('sceneSelect').value='classic';
  const sceneChanged=saved.sceneSelect!==selectScene();
  if(saved[id]===el.value&&!sceneChanged){if(final){storeNow();editKey='';}return;}
  if(id==='seedInput'&&!final&&!el.value.trim())return;
  updateLabels();
  if(id==='quality')resizeCanvas(false);
  if(sceneChanged||['networkSelect','hiddenSizeSelect','seedInput','emitter','grammarSelect','symmetrySelect'].includes(id)){
    restart();
  }else{
    if(id==='modeSelect')applyMode();
    if(id==='paletteSelect')refreshPalette();
    while(state.shapes.length>liveLimit())state.shapes.pop().element?.remove();
    if(!['playSpeed','audioGain'].includes(id))dirty=true;
  }
  remember(id,final);if(final)editKey='';
}
let focusTimer;
function showExit(){
  if(!document.body.classList.contains('focused')||player)return;
  document.body.classList.add('moving');clearTimeout(focusTimer);
  focusTimer=setTimeout(()=>document.body.classList.remove('moving'),2300);
}
function changeFocus(force){
  if(player)return;
  const on=force??!document.body.classList.contains('focused');
  document.body.classList.toggle('focused',on);showExit();resizeCanvas();
}
async function toggleFullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else throw Error();
  }catch{changeFocus();setStatus('Fullscreen unavailable. H toggles the controls.');}
}
function openPanel(id){
  if(id==='export')syncCapture();
  $(id).showModal();
}
function wireControls(){
  all('[role=tab]').forEach((b,i)=>{
    b.onclick=()=>chooseTab(b);
    b.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
      const other=all('[role=tab]')[(i+(e.key==='ArrowRight'?1:2))%3];
      chooseTab(other);other.focus();e.preventDefault();
    };
  });
  chooseTab($('sceneTab'));
  all('[data-dialog]').forEach(b=>b.onclick=()=>openPanel(b.dataset.dialog));
  all('dialog').forEach(d=>{
    d.querySelector('.close').onclick=()=>d.close();
    d.addEventListener('close',()=>{if(d.contains(statusEl)){statusEl.classList.remove('show');document.body.append(statusEl);}if(d.id==='export')mediaPreview.pause();});
    d.addEventListener('click',e=>{
      const r=d.getBoundingClientRect();
      if(e.target===d && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
    });
  });
  for(const id of configIds){
    $(id).addEventListener('input',()=>handleControl(id,false));
    $(id).addEventListener('change',()=>handleControl(id,true));
  }
  $('undo').onclick=()=>travel(true);$('redo').onclick=()=>travel(false);
  $('shuffle').onclick=()=>{
    const choose=a=>a[Math.floor(Math.random()*a.length)];
    const cfg=sceneConfig(choose(Object.keys(sceneData).filter(k=>k!==selectScene())));
    cfg.paletteSelect=choose(Object.keys(palettes).filter(k=>k!=='custom'&&k!==$('paletteSelect').value));
    cfg.seedInput=newSeed();cfg.temperature=(.7+Math.random()*1.25).toFixed(2);
    applyConfig(cfg);
  };
  $('randomSeed').onclick=()=>{$('seedInput').value=newSeed();handleControl('seedInput',true);};
  $('classicBtn').onclick=()=>pickScene('classic');
  function resetValues(keys){
    const base=sceneConfig(selectScene()),cfg=currentConfig();
    for(const k of keys)cfg[k]=base[k];
    applyConfig(cfg);
  }
  $('resetStyle').onclick=()=>resetValues(['density','spawnRate','glowStrength','linkStrength','trailStrength']);
  $('resetMotion').onclick=()=>resetValues(['scrollSpeed','flowStrength','decay','mouseMode','zoom','rotation']);
  $('savePreset').onclick=savePreset;
  $('presetName').onkeydown=e=>{if(e.key==='Enter')savePreset();};
  $('exportConfig').onclick=exportConfig;$('savePlayer').onclick=savePlayer;
  $('importConfig').onclick=()=>$('importFile').click();
  $('importFile').onchange=e=>{const file=e.target.files[0];e.target.value='';importFile(file);};
  $('toggleAnimation').onclick=startStop;$('step').onclick=step;$('restart').onclick=restart;
  $('clearCanvas').onclick=()=>{clearAll();setStatus('Canvas cleared.');};
  $('resetNetwork').onclick=()=>{initNetwork(false);if(!classic()){processNetwork();state.signal=state.target.slice();}paintGraphs();dirty=true;setStatus('Network memory reset.');};
  $('quickSnap').onclick=snapshot;$('stopBadge').onclick=()=>{stopRecording();openPanel('export');};
  $('fullscreenBtn').onclick=toggleFullscreen;
  $('focus').onclick=()=>changeFocus();$('exitFocus').onclick=()=>changeFocus(false);
  document.addEventListener('fullscreenchange',()=>icon($('fullscreenBtn'),document.fullscreenElement?'exit':'expand',document.fullscreenElement?'Exit fullscreen (F)':'Fullscreen (F)'));
  document.addEventListener('visibilitychange',()=>{state.lastTime=0;if(document.hidden){state.pointer.inside=false;storeNow();}});
  window.addEventListener('pagehide',storeNow);
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.target.closest('audio,video,textarea,input[type=text],input[type=number]')||e.altKey)return;
    const key=e.key.toLowerCase(),dlg=document.querySelector('dialog[open]');
    if(e.ctrlKey||e.metaKey){
      if(!dlg&&!player&&(key==='z'||key==='y')){e.preventDefault();travel(key==='z'&&!e.shiftKey);}return;
    }
    if(isEditableTarget(e)||(dlg && !(key==='r'&&dlg.id==='export')))return;
    if(e.repeat&&key!=='.')return;
    if(key===' '){
      if(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&e.target.id!=='toggleAnimation')return;
      e.preventDefault();startStop();
    }
    else if(key==='f')toggleFullscreen();
    else if(key==='home'){e.preventDefault();restart();}
    else if(player)return;
    else if(key==='r')state.recorder?stopRecording():startRecording();
    else if(key==='s')snapshot();
    else if(key==='c')$('clearCanvas').click();
    else if(key==='h')changeFocus();
    else if(key==='escape'&&document.body.classList.contains('focused'))changeFocus(false);
    else if(key==='.')step();
    else if(key==='?')openPanel('shortcuts');
  });
}
function wireStage(){
  const stage=$('app');
  function track(e){
    showExit();
    const r=canvas.getBoundingClientRect();
    state.pointer.x=(e.clientX-r.left)*logicalWidth()/r.width;
    state.pointer.y=(e.clientY-r.top)*logicalHeight()/r.height;
    state.pointer.inside=e.target===canvas;
  }
  stage.addEventListener('pointermove',track);
  stage.addEventListener('pointerdown',e=>{track(e);state.pointer.down=true;});
  stage.addEventListener('pointerleave',()=>state.pointer.inside=false);
  function release(e){state.pointer.down=false;if(e.pointerType!=='mouse')state.pointer.inside=false;}
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  window.addEventListener('blur',()=>{state.pointer.inside=state.pointer.down=false;});
  window.addEventListener('resize',()=>resizeCanvas());
  if(window.ResizeObserver)new ResizeObserver(()=>resizeCanvas()).observe(stage);
}
function boot(){
  if(player){
    document.body.classList.add('focused','player');
    document.title='HyperLab · '+($('sceneSelect').querySelector('[value="'+embedded.sceneSelect+'"]')?.textContent||'Animation');
  } else makeTools();
  wireControls();wireStage();wireMedia();
  const raw=readStored();
  try{applyConfig(raw??defaults,false);}
  catch{applyConfig(defaults,false);setStatus('Session settings not recognised. Opened Drift.');}
  saved=currentConfig();ready=true;
  renderPresets();state.running=!matchMedia('(prefers-reduced-motion: reduce)').matches;updateState();
  if(player)canvas.addEventListener('click',startStop);
  requestAnimationFrame(loop);
}
boot();
