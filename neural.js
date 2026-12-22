    // ------------------------------------------------------------
    // Utilities
    // ------------------------------------------------------------
    const $ = id => document.getElementById(id);
    const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
    const lerp = (a,b,t) => a + (b-a) * t;
    const TAU = Math.PI * 2;

    function hashSeed(seed){
      const text = String(seed || 'hyperlab-' + Date.now());
      let h = 2166136261 >>> 0;
      for(let i=0;i<text.length;i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
      return h >>> 0;
    }

    function createSeededRNG(seed){
      let state = (hashSeed(seed) + 0x6D2B79F5) >>> 0;
      return function(){
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function randn(rng){
      const u = 1 - rng();
      const v = 1 - rng();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
    }

    function squash(v){ return (Math.tanh(v) + 1) * 0.5; }
    function sigmoid(v){ return 1 / (1 + Math.exp(-v)); }
    function nowSeconds(){ return state.clock; }
    function isEditableTarget(e){ return e.target && ['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName); }

    function downloadBlob(blob, filename){
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 1500);
    }

    // ------------------------------------------------------------
    // Vector/matrix helpers for small neural networks
    // ------------------------------------------------------------
    function randomMatrix(rows, cols, rng, scale){
      const s = scale == null ? 0.55 : scale;
      const out = new Array(rows);
      for(let r=0;r<rows;r++){
        const row = new Array(cols);
        for(let c=0;c<cols;c++) row[c] = randn(rng) * s / Math.sqrt(cols || 1);
        out[r] = row;
      }
      return out;
    }

    function randomVector(size, rng, scale){
      const s = scale == null ? 0.16 : scale;
      const out = new Array(size);
      for(let i=0;i<size;i++) out[i] = randn(rng) * s;
      return out;
    }

    function matVec(W, v){
      const out = new Array(W.length);
      for(let r=0;r<W.length;r++){
        const row = W[r];
        let sum = 0;
        for(let c=0;c<row.length;c++) sum += row[c] * v[c];
        out[r] = sum;
      }
      return out;
    }

    function vecAdd(a,b){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = a[i] + b[i];
      return out;
    }

    function vecMul(a,b){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = a[i] * b[i];
      return out;
    }

    function vecScale(a,s){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = a[i] * s;
      return out;
    }

    function vecBlend(a,b,t){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = lerp(a[i], b[i], t);
      return out;
    }

    function vecTanh(a){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = Math.tanh(a[i]);
      return out;
    }

    function vecSigmoid(a){
      const out = new Array(a.length);
      for(let i=0;i<a.length;i++) out[i] = sigmoid(a[i]);
      return out;
    }

    function dot(a,b){
      let s = 0;
      for(let i=0;i<a.length;i++) s += a[i] * b[i];
      return s;
    }

    function softmax(scores){
      let max = -Infinity;
      for(const s of scores) if(s > max) max = s;
      const exps = scores.map(s => Math.exp(s - max));
      const total = exps.reduce((a,b)=>a+b, 0) || 1;
      return exps.map(v => v / total);
    }

    // ------------------------------------------------------------
    // Neural engines: Classic RNN, GRU-Attention, Hybrid Memory
    // ------------------------------------------------------------
    class GenerativeNetwork{
      constructor(type, inputSize, hiddenSize, outputSize, rng){
        this.type = type;
        this.inputSize = inputSize;
        this.hiddenSize = hiddenSize;
        this.outputSize = outputSize;
        this.rng = rng;
        this.memory = [];
        this.memoryLimit = type === 'hybrid' ? 18 : 10;

        this.Wxh = randomMatrix(hiddenSize, inputSize, rng, 0.9);
        this.Whh = randomMatrix(hiddenSize, hiddenSize, rng, 0.72);
        this.bh = randomVector(hiddenSize, rng, 0.08);

        this.Wz = randomMatrix(hiddenSize, inputSize, rng, 0.75);
        this.Uz = randomMatrix(hiddenSize, hiddenSize, rng, 0.65);
        this.bz = randomVector(hiddenSize, rng, 0.05);
        this.Wr = randomMatrix(hiddenSize, inputSize, rng, 0.75);
        this.Ur = randomMatrix(hiddenSize, hiddenSize, rng, 0.65);
        this.br = randomVector(hiddenSize, rng, 0.05);
        this.Wh = randomMatrix(hiddenSize, inputSize, rng, 0.82);
        this.Uh = randomMatrix(hiddenSize, hiddenSize, rng, 0.72);
        this.bhh = randomVector(hiddenSize, rng, 0.06);

        this.Wq = randomMatrix(hiddenSize, hiddenSize, rng, 0.55);
        this.Wk = randomMatrix(hiddenSize, hiddenSize, rng, 0.55);
        this.Wv = randomMatrix(hiddenSize, hiddenSize, rng, 0.55);
        this.Why = randomMatrix(outputSize, hiddenSize, rng, 1.15);
        this.by = randomVector(outputSize, rng, 0.22);
      }

      initialHidden(){ return randomVector(this.hiddenSize, this.rng, 0.2); }

      step(input, hidden){
        let h;
        if(this.type === 'rnn'){
          h = vecTanh(vecAdd(vecAdd(matVec(this.Wxh, input), matVec(this.Whh, hidden)), this.bh));
        } else {
          const z = vecSigmoid(vecAdd(vecAdd(matVec(this.Wz, input), matVec(this.Uz, hidden)), this.bz));
          const r = vecSigmoid(vecAdd(vecAdd(matVec(this.Wr, input), matVec(this.Ur, hidden)), this.br));
          const candidate = vecTanh(vecAdd(vecAdd(matVec(this.Wh, input), matVec(this.Uh, vecMul(r, hidden))), this.bhh));
          h = new Array(this.hiddenSize);
          for(let i=0;i<this.hiddenSize;i++) h[i] = (1 - z[i]) * hidden[i] + z[i] * candidate[i];
        }

        this.memory.push(h.slice());
        while(this.memory.length > this.memoryLimit) this.memory.shift();

        let mixed = h;
        if(this.type !== 'rnn' && this.memory.length > 1){
          const q = matVec(this.Wq, h);
          const keys = this.memory.map(m => m.key || (m.key=matVec(this.Wk,m)));
          const vals = this.memory.map(m => m.val || (m.val=matVec(this.Wv,m)));
          const scores = keys.map(k => dot(q, k) / Math.sqrt(this.hiddenSize));
          const weights = softmax(scores);
          const ctx = new Array(this.hiddenSize).fill(0);
          for(let i=0;i<vals.length;i++){
            for(let j=0;j<this.hiddenSize;j++) ctx[j] += vals[i][j] * weights[i];
          }
          mixed = vecBlend(h, ctx, this.type === 'hybrid' ? 0.42 : 0.28);
        }

        if(this.type === 'hybrid'){
          const t = nowSeconds();
          mixed = mixed.map((v,i) => v + 0.08 * Math.sin(t * 0.7 + i * 0.618) + 0.035 * Math.cos(t * 0.21 + i));
        }

        const y = vecAdd(matVec(this.Why, mixed), this.by);
        return [y, h];
      }
    }

    // ------------------------------------------------------------
    // DOM references and app state
    // ------------------------------------------------------------
    const canvas = $('animationCanvas');
    let ctx = canvas.getContext('2d', { alpha:true });
    const domLayer = $('domLayer');
    const statusEl = $('status');
    const fpsHud = $('fpsHud');
    const shapeHud = $('shapeHud');
    const netHud = $('netHud');
    const audioHud = $('audioHud');
    const stateReadout = $('stateReadout');

    const controls = {
      modeSelect:$('modeSelect'), networkSelect:$('networkSelect'), spawnRate:$('spawnRate'), spawnRateLabel:$('spawnRateLabel'),
      scrollSpeed:$('scrollSpeed'), scrollSpeedLabel:$('scrollSpeedLabel'), maxShapes:$('maxShapes'), decay:$('decay'), decayLabel:$('decayLabel'),
      paletteSelect:$('paletteSelect'), seedInput:$('seedInput'), temperature:$('temperature'), tempLabel:$('tempLabel'), hiddenSizeSelect:$('hiddenSizeSelect'),
      shapeCap:$('shapeCap'), grammarSelect:$('grammarSelect'), symmetrySelect:$('symmetrySelect'), trailStrength:$('trailStrength'), trailLabel:$('trailLabel'),
      linkStrength:$('linkStrength'), linkLabel:$('linkLabel'), flowStrength:$('flowStrength'), flowLabel:$('flowLabel'), glowStrength:$('glowStrength'), glowLabel:$('glowLabel'),
      backgroundSelect:$('backgroundSelect'), blendSelect:$('blendSelect'), mouseMode:$('mouseMode'), toggleAnimation:$('toggleAnimation'), resetNetwork:$('resetNetwork'),
      clearCanvas:$('clearCanvas'), startRecord:$('startRecord'), stopRecord:$('stopRecord'), downloadLast:$('downloadLast'), snapshotPng:$('snapshotPng'),
      toggleMic:$('toggleMic'), fullscreenBtn:$('fullscreenBtn'), presetList:$('presetList'), presetName:$('presetName'), savePreset:$('savePreset'),
      exportConfig:$('exportConfig'), importConfig:$('importConfig'), importFile:$('importFile')
    };

    const palettes = {
      prism:['#4de1ff','#00aaff','#317bff','#7955ff','#a062ff','#ec6acb','#ffb3d1'],
      solar:['#ff7044','#ff9b5b','#ffcf91','#fff1d2','#ff6984','#f86f52','#ffd598'],
      tide:['#18b5ff','#29f2fc','#95feef','#ddfcff','#67c1ff','#2a80ff','#7c78ff'],
      rose:['#fff7cc','#ffa74c','#ff514b','#ff257a','#ef429a','#ae2979','#561367'],
      mint:['#07897b','#20d9b4','#6afcc5','#9affaf','#4be2ae','#36b9a5','#197b98'],
      ultra:['#8b74ff','#bb66ff','#f4adff','#ffc0e8','#aa88ff','#8dc4ff','#6965ff'],
      custom:['#4de1ff','#00aaff','#317bff','#7955ff','#a062ff','#ec6acb','#ffb3d1'],
      neon:['#00f5ff','#00ffd5','#7c4dff','#ff2d95','#00ffd1','#00b3ff','#f5ff4d'],
      pastel:['#ffd1dc','#bfe4ff','#e7ffd9','#fff1b8','#f6d7ff','#cfe8ff','#d3ffe8'],
      mono:['#e6eef3','#b9c6d0','#8fa3b3','#6d8290','#495a66','#27343a','#ffffff'],
      vintage:['#ffb88c','#ffd7a8','#d4b483','#b08b57','#8c5a3c','#6e3a2c','#f7e7c4'],
      aurora:['#69f0ae','#40c4ff','#7c4dff','#ff80ab','#b2ff59','#18ffff','#e040fb'],
      ember:['#ffd166','#ff9f1c','#ff4d6d','#d90429','#8d0801','#ffba08','#f48c06'],
      bio:['#b8ff5c','#44ff99','#19d3a2','#00a896','#65def1','#d8ff3e','#00f5d4'],
      ice:['#ffffff','#caf0f8','#90e0ef','#48cae4','#00b4d8','#ade8f4','#e0fbfc']
    };

    const state = {
      running:false,
      mode:'canvas',
      rng:createSeededRNG('boot'),
      network:null,
      hidden:null,
      spawnAccumulator:0,
      shapes:[],
      scrollX:0,
      lastTime:0,
      frames:0,
      fps:0,
      fpsTime:0,
      totalSpawned:0,
      recorder:null,
      recordedBlobs:[],
      lastRecordingURL:null,
      audioCtx:null,
      analyser:null,
      micStream:null,
      audioEnergy:0,
      pointer:{x:innerWidth/2,y:innerHeight/2,down:false,inside:false},
      bootedAt:0, clock:0, tick:0, fieldTime:0, signal:[], target:[], seed:"",
      wasRunningBeforeHidden:false
    };

    const INPUT_SIZE = 8;
    const OUTPUT_SIZE = 34;
    let DPR = Math.max(1, window.devicePixelRatio || 1);

    // ------------------------------------------------------------
    // Canvas sizing and status
    // ------------------------------------------------------------
    function logicalWidth(){ return canvas.width / DPR; }
    function logicalHeight(){ return canvas.height / DPR; }
    // ------------------------------------------------------------
    // Neural init and input construction
    // ------------------------------------------------------------
    function initNetwork(resetShapes){
      const seed = controls.seedInput.value.trim() || ('unseeded-' + Math.random().toString(36).slice(2));
      state.seed = seed; state.rng = createSeededRNG(seed);
      const hiddenSize = parseInt(controls.hiddenSizeSelect.value, 10) || 32;
      const type = controls.networkSelect.value;
      state.network = new GenerativeNetwork(type, INPUT_SIZE, hiddenSize, OUTPUT_SIZE, state.rng);
      state.hidden = state.network.initialHidden();
      state.spawnAccumulator = 0;
      state.totalSpawned = 0;
      state.signal=state.hidden.slice();
      state.target=state.signal.slice();
      if(resetShapes) clearAll();
      netHud.textContent = controls.networkSelect.options[controls.networkSelect.selectedIndex].text;
    }

    function buildInputVector(){
      const t = nowSeconds() - state.bootedAt;
      const W = Math.max(1, logicalWidth());
      const H = Math.max(1, logicalHeight());
      const audio = state.audioEnergy;
      return [
        state.rng() * 2 - 1,
        Math.sin(t * 0.73),
        Math.cos(t * 0.37),
        ((state.scrollX / W) % 2) - 1,
        state.pointer.inside && controls.mouseMode.value !== 'none' ? (state.pointer.x / W) * 2 - 1 : 0,
        state.pointer.inside && controls.mouseMode.value !== 'none' ? (state.pointer.y / H) * 2 - 1 : 0,
        audio * 2 - 1,
        clamp(state.shapes.length / Math.max(1, parseInt(controls.maxShapes.value, 10)||300), 0, 1) * 2 - 1
      ];
    }

    // ------------------------------------------------------------
    // Shape mapping and spawning
    // ------------------------------------------------------------
    function getPalette(){ return palettes[controls.paletteSelect.value] || palettes.neon; }

    function colorFromOutput(out, offset){
      const pal = getPalette();
      const temp = currentValue('temperature');
      const idx = Math.floor(clamp(squash(out[offset] * temp), 0, 0.9999) * pal.length);
      return pal[idx % pal.length];
    }

    function shapeTypeFromGrammar(raw){
      const grammar = controls.grammarSelect.value;
      const n = clamp(Math.floor(squash(raw) * 8), 0, 7);
      if(grammar === 'neurons') return [0,3,6][n % 3];
      if(grammar === 'geometry') return [0,1,2,3,4,7][n % 6];
      if(grammar === 'glyphs') return [2,4,7,8][n % 4];
      if(grammar === 'wires') return [3,5,6][n % 3];
      return n;
    }

    function liveLimit(){
      const a = parseInt(controls.maxShapes.value, 10) || 300;
      const b = parseInt(controls.shapeCap.value, 10) || a;
      return clamp(Math.min(a,b), 1, 5000);
    }

    function spawnFromNetwork(dt){
      if(!state.network) initNetwork(false);
      const baseRate = parseFloat(controls.spawnRate.value) || 0;
      const audioBoost = state.audioEnergy * 30;
      const spawnRate = baseRate + audioBoost;
      state.spawnAccumulator += spawnRate * dt;
      const count = Math.min(16, Math.floor(state.spawnAccumulator));
      state.spawnAccumulator -= count;
      for(let i=0;i<count;i++){
        if(state.shapes.length >= liveLimit()) break;
        const input = buildInputVector();
        const result = state.network.step(input, state.hidden);
        const out = result[0];
        state.hidden = result[1];
        createShape(out);
      }
    }

    function createShape(rawOut, cloneOptions){
      const temp = currentValue('temperature');
      const out = rawOut.map(v => v * temp);
      const W = logicalWidth();
      const H = logicalHeight();
      const sideBand = W * (0.12 + 0.9 * squash(out[4]));
      const layout = $('emitter').value;
      const relativeX=layout==='band' ? W+sideBand :
        layout==='edge' ? W-Math.min(W*.08,14+Math.abs(out[4])*33) :
        W*(.04+.92*((squash(out[4])+.61803398875*state.totalSpawned)%1));
      const x = cloneOptions && cloneOptions.x != null ? cloneOptions.x : state.scrollX + relativeX;
      const y = cloneOptions && cloneOptions.y != null ? cloneOptions.y :
         (layout==='scatter'? H*(.05+.9*((squash(out[5])+.41421356237*state.totalSpawned)%1)):clamp(squash(out[5])*H,-80,H+80));
      const audioScale = 1 + state.audioEnergy * 1.8;
      const scatter=layout==='scatter';
      const mix=(state.totalSpawned*.754877666+squash(out[28]))%1;
      const size = scatter ? (14+Math.min(1.6,Math.abs(out[6]))*33+mix*48)*clamp(Math.min(W,H)/700,.45,1.3)*audioScale : clamp(8 + Math.abs(out[6]) * 92 * audioScale, 4, 260);
      const shapeType = cloneOptions && cloneOptions.shapeType != null ? cloneOptions.shapeType : shapeTypeFromGrammar(scatter ? out[7]+(mix-.5)*3.6 : out[7]);
      const animType = clamp(Math.floor(squash(out[8]) * 5), 0, 4);
      const duration = clamp(0.55 + Math.abs(out[9]) * 6, 0.35, 14);
      const opacity = clamp((scatter?.45:.08) + Math.abs(out[10]) * 0.75, 0.035, 0.98);
      const rotate = out[11] * Math.PI;
      const rotSpeed = out[12] * 1.4;
      const scaleX = clamp(0.25 + Math.abs(out[13]) * 1.4, 0.16, 3.2);
      const scaleY = clamp(0.25 + Math.abs(out[14]) * 1.4, 0.16, 3.2);
      const skew = out[15] * 0.55;
      const vx = -parseFloat(controls.scrollSpeed.value || 0) * 0.10 + out[16] * 8;
      const vy = out[17] * 10;
      const hueShift = squash(out[18]);
      const secondary = colorFromOutput(out, 19);
      const tertiary = colorFromOutput(out, 20);
      const fill = scatter ? getPalette()[Math.floor(7*((squash(out[1])+mix)%1))] : colorFromOutput(out, 1);
      const lifespan = clamp(2.4 + Math.abs(out[21]) * 24, 2, 42);
      const connectionRadius = clamp(40 + Math.abs(out[22]) * 170, 30, 260);
      const wobble = clamp(Math.abs(out[23]) * 2.4, 0, 4);
      const lineWidth = clamp(0.8 + Math.abs(out[24]) * 5, 0.5, 9);
      const sides = 3 + Math.floor(squash(out[25]) * 7);
      const neuralWeight = squash(out[26]);
      const dash = squash(out[27]) > 0.58;
      const spinPhase = out[28] * Math.PI;
      const glyphCode = Math.floor(squash(out[29]) * 12);
      const gradientBias = squash(out[30]);
      const orbit = out[31] * 0.8;
      const seedJitter = out[32];
      const linkBias = squash(out[33]);

      const shape = {
        id:state.totalSpawned++, x, y, baseY:y, vx, vy, size, shapeType, animType, duration, opacity, fill, secondary, tertiary,
        rotate, rotSpeed, scaleX:scatter?clamp(scaleX,.7,1.25):scaleX, scaleY:scatter?clamp(scaleY,.7,1.25):scaleY, skew, born:nowSeconds(), age:0, lifespan, connectionRadius, wobble, lineWidth, sides,
        neuralWeight, dash, spinPhase, glyphCode, gradientBias, orbit, seedJitter, linkBias, element:null
      };

      shape.indices=[fill,secondary,tertiary].map(c=>getPalette().indexOf(c));
      state.shapes.push(shape);
      if(state.mode === 'dom') createDomElement(shape);

      const symmetry = cloneOptions ? 'none' : controls.symmetrySelect.value;
      if(symmetry !== 'none' && state.shapes.length < liveLimit()) spawnSymmetryClones(shape, rawOut, symmetry, W, H);
    }

    function spawnSymmetryClones(shape, rawOut, symmetry, W, H){
      const screenX = shape.x - state.scrollX;
      const clones = [];
      if(symmetry === 'mirror-y' || symmetry === 'quad') clones.push({ x: state.scrollX + (W - screenX), y: shape.y });
      if(symmetry === 'mirror-x' || symmetry === 'quad') clones.push({ x: shape.x, y: H - shape.y });
      if(symmetry === 'quad') clones.push({ x: state.scrollX + (W - screenX), y: H - shape.y });
      if(symmetry === 'kaleido'){
        const cx = state.scrollX + W / 2;
        const cy = H / 2;
        for(let i=1;i<6;i++){
          const a = (TAU / 6) * i;
          const dx = shape.x - cx;
          const dy = shape.y - cy;
          clones.push({ x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) });
        }
      }
      for(const c of clones){
        if(state.shapes.length >= liveLimit()) break;
        createShape(rawOut, { x:c.x, y:c.y, shapeType:shape.shapeType });
      }
    }

    function createDomElement(shape){
      const el = document.createElement('div');
      el.className = 'dom-shape';
      const typeClass = shape.shapeType === 0 ? 'dom-circle' : shape.shapeType === 2 ? 'dom-triangle' : shape.shapeType === 3 ? 'dom-ring' : shape.shapeType === 4 || shape.shapeType === 8 ? 'dom-star' : 'dom-rect';
      el.classList.add(typeClass);
      const s = Math.max(3, shape.size / 2);
      el.style.setProperty('--s', s + 'px');
      el.style.left = shape.x + 'px';
      el.style.top = shape.y + 'px';
      el.style.width = shape.size + 'px';
      el.style.height = shape.size + 'px';
      el.style.marginLeft = (-shape.size / 2) + 'px';
      el.style.marginTop = (-shape.size / 2) + 'px';
      el.style.background = shape.fill;
      el.style.color = shape.fill;
      el.style.opacity = shape.opacity;
      domLayer.appendChild(el);
      shape.element = el;
    }

    // ------------------------------------------------------------
    // Physics update
    // ------------------------------------------------------------
    function updateShapes(dt){
      const W = logicalWidth();
      const H = logicalHeight();
      const speed = currentValue('time');
      const flow = parseFloat(controls.flowStrength.value) || 0;
      const decay = parseFloat(controls.decay.value) || 0;
      const mouseMode = controls.mouseMode.value;
      const mouseWorldX = state.scrollX + state.pointer.x;
      const mouseY = state.pointer.y;

      state.scrollX += speed * dt * 60;

      for(let i=0;i<state.shapes.length;i++){
        const s = state.shapes[i];
        s.age = nowSeconds() - s.born;
        const screenX = s.x - state.scrollX;

        if(flow > 0){
          const n1 = Math.sin((s.x * 0.003) + (s.y * 0.007) + nowSeconds() * 0.8 + s.seedJitter);
          const n2 = Math.cos((s.x * 0.005) - (s.y * 0.004) + nowSeconds() * 0.55 + s.seedJitter);
          s.vx += n1 * flow * dt * 3.2;
          s.vy += n2 * flow * dt * 3.2;
        }

        if(mouseMode !== 'none' && mouseMode!=='neural' && state.pointer.inside){
          const dx = mouseWorldX - s.x;
          const dy = mouseY - s.y;
          const d2 = dx*dx + dy*dy + 80;
          const d = Math.sqrt(d2);
          const force = clamp(28000 / d2, 0, 18) * dt;
          if(mouseMode === 'attract'){
            s.vx += (dx / d) * force;
            s.vy += (dy / d) * force;
          } else if(mouseMode === 'repel'){
            s.vx -= (dx / d) * force;
            s.vy -= (dy / d) * force;
          } else if(mouseMode === 'orbit'){
            s.vx += (-dy / d) * force * 0.8 + (dx / d) * force * 0.08;
            s.vy += ( dx / d) * force * 0.8 + (dy / d) * force * 0.08;
          }
        }

        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= Math.pow(0.985, dt * 60);
        s.vy *= Math.pow(0.985, dt * 60);
        s.y += Math.sin(s.age * (0.8 + s.wobble) + s.spinPhase) * s.orbit;
        s.rotate += s.rotSpeed * dt;

        const faded = s.opacity - decay * s.age * 8;
        const expired = s.age > s.lifespan || faded <= 0.008 || screenX < -420 || s.y < -520 || s.y > H + 520;
        if(expired){
          if(s.element) s.element.remove();
          state.shapes.splice(i,1);
          i--;
        }
      }

    }

    function renderDOM(){

      if(state.mode === 'dom'){
        domLayer.style.transform = 'translate3d(' + (-state.scrollX) + 'px,0,0)';
        for(const s of state.shapes){
          if(!s.element) continue;
          const localOpacity = clamp(s.opacity - (parseFloat(controls.decay.value) || 0) * s.age * 8, 0, 1);
          const pulse = pulseForShape(s);
          s.element.style.opacity = localOpacity.toFixed(3);
          s.element.style.left=s.x+'px'; s.element.style.top=s.y+'px';
          s.element.style.filter='drop-shadow(0 0 '+currentValue('glow')+'px currentColor)';
          s.element.style.mixBlendMode=controls.blendSelect.value==='source-over'?'normal':controls.blendSelect.value==='lighter'?'plus-lighter':controls.blendSelect.value;
          s.element.style.transform = 'translate3d(0,0,0) rotate(' + s.rotate + 'rad) scale(' + (s.scaleX * pulse) + ',' + (s.scaleY * pulse) + ') skewX(' + s.skew + 'rad)';
        }
      }
    }

    function pulseForShape(s){
      if(s.animType === 0) return 1;
      if(s.animType === 1) return 1 + 0.13 * Math.sin((s.age / s.duration) * TAU + s.spinPhase);
      if(s.animType === 2) return 0.88 + 0.28 * squash(Math.sin((s.age / s.duration) * TAU));
      if(s.animType === 3) return 1 + 0.08 * Math.sin(s.age * 8 + s.seedJitter * 10);
      return 1 + state.audioEnergy * 0.55;
    }
    function drawBackground(W,H,alpha){
      const mode = controls.backgroundSelect.value;
      const pal = getPalette();
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0.02, 1);
      if(mode === 'cosmos'){
        ctx.fillStyle='#030513';ctx.fillRect(0,0,W,H);
      }else if(mode === 'void'){
        ctx.fillStyle = 'rgba(2,7,12,.96)';
        ctx.fillRect(0,0,W,H);
      } else if(mode === 'aurora'){
        const g = ctx.createLinearGradient(0,0,W,H);
        g.addColorStop(0,'rgba(2,10,18,.95)');
        g.addColorStop(.45,'rgba(5,18,30,.92)');
        g.addColorStop(1,'rgba(2,5,10,.96)');
        ctx.fillStyle = g;
        ctx.fillRect(0,0,W,H);
        ctx.globalAlpha *= 0.20;
        for(let i=0;i<4;i++){
          const rg = ctx.createRadialGradient(W*(0.15+i*.28), H*(0.25+0.1*Math.sin(nowSeconds()+i)), 0, W*(0.15+i*.28), H*.45, W*.55);
          rg.addColorStop(0, pal[i % pal.length]);
          rg.addColorStop(1, 'transparent');
          ctx.fillStyle = rg;
          ctx.fillRect(0,0,W,H);
        }
      } else {
        const g = ctx.createLinearGradient(0,0,0,H);
        g.addColorStop(0, mode === 'grid' ? 'rgba(5,18,26,.97)' : 'rgba(5,12,22,.98)');
        g.addColorStop(1, 'rgba(1,5,10,.98)');
        ctx.fillStyle = g;
        ctx.fillRect(0,0,W,H);
      }

      if(mode === 'grid' || mode === 'deep'){
        const grid = mode === 'grid' ? 38 : 64;
        const offset = -((state.scrollX * 0.25) % grid);
        ctx.globalAlpha = (mode === 'grid' ? 0.18 : 0.06) * clamp(alpha + 0.2, 0, 1);
        ctx.strokeStyle = '#9eeeff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for(let x=offset;x<W;x+=grid){ ctx.moveTo(x,0); ctx.lineTo(x,H); }
        for(let y=0;y<H;y+=grid){ ctx.moveTo(0,y); ctx.lineTo(W,y); }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawLinks(W,H){
      const strength = currentValue('links');
      const maxPairs = state.shapes.length > 650 ? 2400 : 5200;
      let pairs = 0;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.lineWidth = 1;
      for(let i=0;i<state.shapes.length;i++){
        const a = state.shapes[i];
        const ax = a.x - state.scrollX;
        if(ax < -260 || ax > W + 260) continue;
        for(let j=i+1;j<state.shapes.length;j++){
          if(pairs++ > maxPairs) break;
          const b = state.shapes[j];
          const bx = b.x - state.scrollX;
          if(bx < -260 || bx > W + 260) continue;
          const dx = ax - bx;
          const dy = a.y - b.y;
          const d2 = dx*dx + dy*dy;
          const radius = (a.connectionRadius + b.connectionRadius) * 0.5 * (0.72 + a.linkBias * 0.8);
          if(d2 < radius * radius){
            const d = Math.sqrt(d2);
            const alpha = (1 - d / radius) * strength * 0.34 * (0.5 + a.neuralWeight);
            const grad = ctx.createLinearGradient(ax,a.y,bx,b.y);
            grad.addColorStop(0, a.secondary);
            grad.addColorStop(1, b.tertiary);
            ctx.globalAlpha = clamp(alpha,0,0.48);
            ctx.strokeStyle = grad;
            ctx.beginPath();
            const mx = (ax + bx) * 0.5;
            const my = (a.y + b.y) * 0.5 + Math.sin(nowSeconds() + a.id * 0.1) * 12;
            ctx.moveTo(ax,a.y);
            ctx.quadraticCurveTo(mx,my,bx,b.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    function drawShape(s, x, y){
      const localOpacity = clamp(s.opacity - (parseFloat(controls.decay.value) || 0) * s.age * 8, 0, 1);
      const pulse = pulseForShape(s);
      const size = s.size * pulse;
      const glow = groupPass ? 0 : currentValue('glow');
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.rotate + Math.sin(s.age * 0.6 + s.spinPhase) * 0.06 * s.wobble);
      if(Math.abs(s.skew) > 0.001) ctx.transform(1, 0, Math.tan(s.skew), 1, 0, 0);
      ctx.scale(s.scaleX, s.scaleY);
      ctx.globalAlpha = localOpacity;
      ctx.shadowBlur = glow * (0.4 + s.neuralWeight);
      ctx.shadowColor = s.fill;
      ctx.lineWidth = s.lineWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if(s.dash) ctx.setLineDash([s.lineWidth * 2.2, s.lineWidth * 2.8]);

      const grad = ctx.createRadialGradient(-size*.18,-size*.24,1,0,0,size*.78);
      grad.addColorStop(0, s.tertiary);
      grad.addColorStop(clamp(s.gradientBias, .1, .9), s.fill);
      grad.addColorStop(1, s.secondary);
      ctx.fillStyle = grad;
      ctx.strokeStyle = s.secondary;

      switch(s.shapeType){
        case 0: drawCircle(size); break;
        case 1: drawRoundedRect(size); break;
        case 2: drawTriangle(size); break;
        case 3: drawRing(size); break;
        case 4: drawStar(size, 5 + (s.sides % 4)); break;
        case 5: drawWire(size, s); break;
        case 6: drawNeuron(size, s); break;
        case 7: drawPolygon(size, s.sides); break;
        default: drawGlyph(size, s.glyphCode); break;
      }
      ctx.restore();
    }

    function drawCircle(size){ ctx.beginPath(); ctx.arc(0,0,size/2,0,TAU); ctx.fill(); }

    function drawRoundedRect(size){
      const r = Math.min(size * 0.28, 28);
      ctx.beginPath();
      ctx.moveTo(-size/2 + r, -size/2);
      ctx.arcTo(size/2, -size/2, size/2, size/2, r);
      ctx.arcTo(size/2, size/2, -size/2, size/2, r);
      ctx.arcTo(-size/2, size/2, -size/2, -size/2, r);
      ctx.arcTo(-size/2, -size/2, size/2, -size/2, r);
      ctx.closePath();
      ctx.fill();
    }

    function drawTriangle(size){
      ctx.beginPath();
      ctx.moveTo(0, -size/2);
      ctx.lineTo(size/2, size/2);
      ctx.lineTo(-size/2, size/2);
      ctx.closePath();
      ctx.fill();
    }

    function drawRing(size){
      ctx.beginPath();
      ctx.arc(0,0,size/2,0,TAU);
      ctx.stroke();
      ctx.globalAlpha *= .45;
      ctx.beginPath();
      ctx.arc(0,0,size*0.29,0,TAU);
      ctx.stroke();
    }

    function drawStar(size, points){
      const outer = size / 2;
      const inner = outer * 0.45;
      ctx.beginPath();
      for(let i=0;i<points*2;i++){
        const r = i % 2 ? inner : outer;
        const a = -Math.PI/2 + i * Math.PI / points;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawWire(size, s){
      const n = 3 + (s.sides % 5);
      ctx.beginPath();
      for(let i=0;i<n;i++){
        const a = (i/(n-1)-0.5) * Math.PI;
        const px = Math.cos(a) * size * 0.55;
        const py = Math.sin(a) * size * 0.35;
        if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.stroke();
      for(let i=0;i<n;i++){
        const a = (i/(n-1)-0.5) * Math.PI;
        const px = Math.cos(a) * size * 0.55;
        const py = Math.sin(a) * size * 0.35;
        ctx.beginPath();
        ctx.arc(px,py,Math.max(2,size*.045),0,TAU);
        ctx.fill();
      }
    }

    function drawNeuron(size, s){
      const arms = 4 + (s.sides % 6);
      ctx.strokeStyle = s.secondary;
      for(let i=0;i<arms;i++){
        const a = i / arms * TAU + Math.sin(s.age + i) * 0.15;
        const r1 = size * 0.16;
        const r2 = size * (0.45 + 0.16 * Math.sin(s.age * 0.8 + i));
        ctx.beginPath();
        ctx.moveTo(Math.cos(a)*r1, Math.sin(a)*r1);
        ctx.quadraticCurveTo(Math.cos(a+.35)*size*.32, Math.sin(a+.35)*size*.32, Math.cos(a)*r2, Math.sin(a)*r2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(Math.cos(a)*r2, Math.sin(a)*r2, Math.max(2,size*.045), 0, TAU);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0,0,size*.19,0,TAU);
      ctx.fill();
      ctx.globalAlpha *= .35;
      ctx.beginPath();
      ctx.arc(0,0,size*.31,0,TAU);
      ctx.stroke();
    }

    function drawPolygon(size, sides){
      const n = clamp(sides || 6, 3, 12);
      ctx.beginPath();
      for(let i=0;i<n;i++){
        const a = -Math.PI/2 + i / n * TAU;
        const x = Math.cos(a) * size / 2;
        const y = Math.sin(a) * size / 2;
        if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.closePath();
      ctx.fill();
    }

    function drawGlyph(size, code){
      const glyphs = ['✦','✧','◈','◆','⬡','⌁','∞','✺','✹','⟡','◌','✶'];
      ctx.save();
      ctx.shadowBlur *= 1.4;
      ctx.font = '900 ' + Math.max(12, size) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyphs[code % glyphs.length], 0, 0);
      ctx.restore();
    }

    function drawForeground(W,H){
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const vignette = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.15,W/2,H/2,Math.max(W,H)*0.7);
      vignette.addColorStop(0,'rgba(0,0,0,0)');
      vignette.addColorStop(1,'rgba(0,0,0,.34)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0,0,W,H);
      ctx.restore();
    }
