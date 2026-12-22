    // Audio sources stay separate. Only a local file can feed the recording bus.
    const mediaLab = {
      fileURL:null, fileNode:null, micNode:null, analyserData:null, micRequest:0,
      requestingMic:false, pending:false, clip:null, extension:'webm', ready:false, previousGain:null
    };
    const mediaTrack = $('audioTrack');
    const mediaPreview = $('recordPreview');
    function mediaMessage(msg){
      $('captureInfo').textContent = msg;
      setStatus(msg);
    }
    function audioMessage(msg){
      $('audioHint').textContent = msg;
      setStatus(msg);
    }
    function mediaContext(){
      if(!state.audioCtx){
        const AudioAPI = window.AudioContext || window.webkitAudioContext;
        if(!AudioAPI) throw new Error('Web Audio is unavailable here.');
        state.audioCtx = new AudioAPI();
      }
      if(!state.analyser){
        state.analyser = state.audioCtx.createAnalyser();
        state.analyser.fftSize = 512;
        state.analyser.smoothingTimeConstant = 0.86;
        mediaLab.analyserData = new Uint8Array(state.analyser.frequencyBinCount);
      }
      return state.audioCtx;
    }
    function releaseMic(){
      mediaLab.micRequest++;
      if(mediaLab.micNode) mediaLab.micNode.disconnect();
      mediaLab.micNode = null;
      if(state.micStream) state.micStream.getTracks().forEach(t => t.stop());
      state.micStream = null;
      controls.toggleMic.textContent = 'Enable mic';
      controls.toggleMic.setAttribute('aria-pressed','false');
      mediaLab.requestingMic = false;
    }
    async function toggleMic(){
      if(state.micStream || mediaLab.requestingMic){
        releaseMic();
        audioMessage('Microphone off.');
        return;
      }
      if(!navigator.mediaDevices?.getUserMedia){
        audioMessage('Microphone access needs a supported browser and a secure context.');
        return;
      }
      const request = ++mediaLab.micRequest;
      mediaLab.requestingMic = true;
      controls.toggleMic.textContent = 'Cancel mic';
      $('audioHint').textContent = 'Waiting for microphone permission…';
      let stream;
      try{
        const ac = mediaContext();
        if(ac.state !== 'running') await ac.resume();
        if(request !== mediaLab.micRequest) return;
        stream = await navigator.mediaDevices.getUserMedia({audio:true});
        if(request !== mediaLab.micRequest){
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        const source = ac.createMediaStreamSource(stream);
        source.connect(state.analyser);
        mediaTrack.pause();
        mediaLab.micNode = source;
        state.micStream = stream;
        stream.getAudioTracks()[0].addEventListener('ended', () => {
          if(state.micStream === stream){
            releaseMic();
            audioMessage('Microphone disconnected.');
          }
        });
        controls.toggleMic.textContent = 'Disable mic';
        controls.toggleMic.setAttribute('aria-pressed','true');
        audioMessage('Microphone active. Its sound is excluded from video.');
      }catch(error){
        stream?.getTracks().forEach(t => t.stop());
        if(request === mediaLab.micRequest){
          releaseMic();
          audioMessage('Could not start the microphone. ' + error.message);
        }
      }finally{
        if(request === mediaLab.micRequest) mediaLab.requestingMic = false;
      }
    }
    function unloadAudio(){
      mediaTrack.pause();
      mediaTrack.removeAttribute('src');
      mediaTrack.load();
      if(mediaLab.fileURL) URL.revokeObjectURL(mediaLab.fileURL);
      mediaLab.fileURL = null;
      mediaLab.ready = false;
      $('filePlayer').hidden = true;
      $('audioName').textContent = '';
      $('recordSound').checked = false;
      syncCapture();
    }
    function loadAudio(file){
      if(!file || mediaLab.pending || state.recorder) return;
      try{
        const ac = mediaContext();
        if(!mediaLab.fileNode){
          const source = ac.createMediaElementSource(mediaTrack);
          source.connect(ac.destination);
          source.connect(state.analyser);
          mediaLab.fileNode = source;
        }
        unloadAudio();
        mediaLab.fileURL = URL.createObjectURL(file);
        $('audioName').textContent = file.name;
        $('audioName').title = file.name;
        $('filePlayer').hidden = false;
        mediaTrack.src = mediaLab.fileURL;
        mediaTrack.load();
        $('audioHint').textContent = 'Press play to use the file. Playback switches off the mic.';
      }catch(error){
        audioMessage('Could not load audio. ' + error.message);
      }
    }
    async function onTrackPlay(){
      releaseMic();
      mediaPreview.pause();
      try{
        const ac = mediaContext();
        if(ac.state !== 'running') await ac.resume();
        if(!mediaTrack.paused) $('audioHint').textContent = 'Local audio is driving the animation.';
      }catch(error){
        mediaTrack.pause();
        audioMessage('Audio is unavailable. ' + error.message);
      }
    }
    function updateAudio(){
      // The copy is made on the animation clock. Capture size remains fixed if the window resizes.
      const clip = mediaLab.clip;
      if(clip && state.recorder?.state === 'recording'){
        if(state.mode !== 'canvas'){
          stopRecording();
          mediaMessage('Recording stopped because the renderer changed.');
        }else{
          const elapsed = performance.now() - clip.started;
          // A small tolerance prevents clock jitter near the refresh interval dropping frames.
          if(elapsed + 2 >= clip.nextFrame){
            clip.nextFrame = (Math.floor((elapsed + 2) / clip.interval) + 1) * clip.interval;
            copyMediaFrame(clip.screen);
          }
        }
      }
      const factor = Number($('audioGain').value);
      if(mediaLab.previousGain !== factor){
        mediaLab.previousGain = factor;
        $('audioGainLabel').textContent = factor.toFixed(2) + '×';
      }
      if(!state.analyser || (!state.micStream && mediaTrack.paused)){
        state.audioEnergy = state.audioEnergy < 0.0001 ? 0 : state.audioEnergy * 0.92;
        return;
      }
      const bins = mediaLab.analyserData;
      state.analyser.getByteFrequencyData(bins);
      let sum = 0;
      for(let i=0;i<bins.length;i++) sum += bins[i];
      const level = clamp((sum / (bins.length * 255)) * 2.2 * factor, 0, 1);
      state.audioEnergy = lerp(state.audioEnergy, level, 0.18);
    }

    // Real-time capture. Preserve native PNG pixels and use even dimensions for video encoders.
    function captureDimensions(video=false){
      const scale = $('captureSize').value === '1920' ? 1920 / Math.max(canvas.width, canvas.height) : 1;
      const dimension = value => video ? Math.max(2, 2 * Math.round(value * scale / 2)) : Math.max(1, Math.round(value * scale));
      return [dimension(canvas.width), dimension(canvas.height)];
    }
    function makeMediaScreen(video=false){
      const surface = document.createElement('canvas');
      [surface.width, surface.height] = captureDimensions(video);
      const dc = surface.getContext('2d', {alpha:!video});
      if(!dc) throw new Error('Could not initialise the capture surface.');
      // Keep the real-time video path bilinear. PNG export can afford higher quality sampling.
      dc.imageSmoothingQuality = video ? 'low' : 'high';
      return dc;
    }
    function copyMediaFrame(dc){
      const {width:w,height:h} = dc.canvas;
      const scale = Math.min(w / canvas.width, h / canvas.height);
      const cw = Math.round(canvas.width * scale), ch = Math.round(canvas.height * scale);
      if(cw < w || ch < h){
        dc.fillStyle = '#000';
        dc.fillRect(0,0,w,h);
      }
      dc.drawImage(canvas, Math.floor((w-cw)/2), Math.floor((h-ch)/2), cw, ch);
    }
    function snapshot(){
      const dom = state.mode === 'dom';
      try{
        if(dirty)renderFrame(true);
        if(dom) renderFrame(true, true);
        let surface = canvas;
        if($('captureSize').value !== 'native'){
          const screen = makeMediaScreen();
          copyMediaFrame(screen);
          surface = screen.canvas;
        }
        const size = surface.width + ' × ' + surface.height;
        surface.toBlob(blob => {
          if(!blob) return mediaMessage('PNG export failed. Try a smaller canvas.');
          downloadBlob(blob, 'hyperlab_snapshot_' + Date.now() + '.png');
          if(!state.recorder) mediaMessage('Saved ' + size + ' PNG.' + (dom ? ' DOM shapes use the Canvas renderer.' : ''));
        }, 'image/png');
      }catch(error){
        mediaMessage('PNG export failed. ' + error.message);
      }finally{
        if(dom) renderFrame(true, false);
      }
    }
    function recorderMimeType(sound=false){
      const suffix = sound ? ',opus' : '';
      const types = ['video/webm;codecs=vp8' + suffix, 'video/webm;codecs=vp9' + suffix, 'video/webm', 'video/mp4'];
      return types.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
    }
    function syncCapture(){
      const busy = Boolean(state.recorder || mediaLab.pending);
      const dom = state.mode === 'dom';
      const canRecord = Boolean(window.MediaRecorder && canvas.captureStream);
      const canMix = mediaLab.ready && !!state.audioCtx?.createMediaStreamDestination;
      const dims = captureDimensions();
      const videoDims = captureDimensions(true);
      $('captureResolution').textContent = dims.join(' × ') + ' px' + ($('captureSize').value === '1920' ? ' · resampled' : '') +
        (dims.join() === videoDims.join() ? '' : ' · Video ' + videoDims.join(' × '));
      for(const id of ['captureSize','recordFps','recordSeconds','loadAudio','unloadAudio']) $(id).disabled = busy;
      $('recordSound').disabled = busy || !canMix;
      $('captureHelp').textContent = !canRecord ? 'Video recording is unavailable in this browser.' :
        (canMix ? 'Selected audio starts at the playhead. ' : (mediaLab.ready ? 'This browser cannot mix a soundtrack. ' : 'Load a file to include audio. ')) +
        'Microphone sound is excluded.';
      $('captureModeNotice').hidden = !dom;
      controls.startRecord.disabled = busy || dom || !canRecord;
      controls.stopRecord.disabled = state.recorder?.state !== 'recording';
      controls.downloadLast.disabled = busy || !state.lastRecordingURL;
      mediaPreview.hidden = busy || !state.lastRecordingURL;
      document.body.classList.toggle('recording', Boolean(state.recorder));
      $('captureInfo').setAttribute('aria-live', busy ? 'off' : 'polite');
    }
    function disposeClip(clip){
      if(!clip) return;
      clearTimeout(clip.timeout);
      clearInterval(clip.timer);
      if(clip.bus){
        try{ mediaLab.fileNode.disconnect(clip.bus); }catch{}
        clip.bus.stream.getTracks().forEach(t => t.stop());
      }
      clip.stream?.getTracks().forEach(t => t.stop());
      if(clip.startedTrack) mediaTrack.pause();
      if(clip.screen){
        clip.screen.canvas.width = 1;
        clip.screen.canvas.height = 1;
      }
      if(clip === mediaLab.clip) mediaLab.clip = null;
    }
    function finishRecording(rec, clip){
      if(state.recorder !== rec) return;
      disposeClip(clip);
      state.recorder = null;
      const chunks = state.recordedBlobs;
      state.recordedBlobs = [];
      if(chunks.length){
        const type = chunks[0].type || rec.mimeType || 'video/webm';
        const blob = new Blob(chunks, {type});
        mediaLab.extension = type.includes('mp4') ? 'mp4' : 'webm';
        if(state.lastRecordingURL) URL.revokeObjectURL(state.lastRecordingURL);
        state.lastRecordingURL = URL.createObjectURL(blob);
        mediaPreview.src = state.lastRecordingURL;
        controls.downloadLast.textContent = 'Download ' + (mediaLab.extension === 'mp4' ? 'MP4' : 'WebM');
        mediaMessage((clip.error ? 'Partial recording. ' : 'Recording ready. ') +
          (blob.size / 1048576).toFixed(2) + ' MB · ' + clip.size);
      }else{
        mediaMessage((clip.error || 'No frames captured. Record for longer or choose another size.') +
          (state.lastRecordingURL ? ' The previous recording is still available.' : ''));
      }
      syncCapture();
    }
    async function startRecording(){
      if(state.recorder || mediaLab.pending) return;
      if(state.mode !== 'canvas') return mediaMessage('Switch to Canvas to record video.');
      if(!window.MediaRecorder || !canvas.captureStream) return mediaMessage('Recording is unavailable in this browser.');
      const fps = Number($('recordFps').value) === 30 ? 30 : 60;
      const seconds = clamp(Math.round(Number($('recordSeconds').value) || 0), 0, 3600);
      $('recordSeconds').value = seconds;
      const withSound = $('recordSound').checked && !$('recordSound').disabled;
      const clip = {nextFrame:0, interval:1000/fps};
      mediaLab.pending = true;
      mediaPreview.pause();
      syncCapture();
      try{
        clip.screen = makeMediaScreen(true);
        clip.size = clip.screen.canvas.width + ' × ' + clip.screen.canvas.height;
        clip.stream = clip.screen.canvas.captureStream(fps);
        if(withSound){
          const ac = mediaContext();
          if(ac.state !== 'running') await ac.resume();
          clip.bus = ac.createMediaStreamDestination();
          mediaLab.fileNode.connect(clip.bus);
          clip.stream.addTrack(clip.bus.stream.getAudioTracks()[0]);
        }
        const mimeType = recorderMimeType(withSound);
        const opts = {videoBitsPerSecond:fps === 60 ? 12000000 : 8000000};
        if(mimeType) opts.mimeType = mimeType;
        const rec = new MediaRecorder(clip.stream, opts);
        state.recordedBlobs = [];
        rec.ondataavailable = e => {
          if(state.recorder === rec && e.data?.size) state.recordedBlobs.push(e.data);
        };
        rec.onstop = () => finishRecording(rec, clip);
        rec.onerror = e => {
          clip.error = 'Recording failed. ' + (e.error?.message || 'Try 30 fps or a smaller canvas.');
          if(state.recorder === rec){
            mediaMessage(clip.error);
            stopRecording();
          }
        };
        if(withSound && mediaTrack.paused){
          clip.startedTrack = true;
          await mediaTrack.play();
        }
        if(state.mode !== 'canvas') throw new Error('Switch back to Canvas.');
        if(!state.running) startStop();
        rec.start(250);
        state.recorder = rec;
        mediaLab.clip = clip;
        clip.started = performance.now();
        copyMediaFrame(clip.screen);
        if(seconds) clip.timeout = setTimeout(stopRecording, seconds * 1000);
        const showTime = () => {
          const elapsed = ((performance.now() - clip.started) / 1000).toFixed(1);
          $('captureInfo').textContent = 'Recording · ' + elapsed + (seconds ? ' / ' + seconds : '') + ' s · ' + clip.size;
        };
        clip.timer = setInterval(showTime, 250);
        showTime();
        setStatus('Recording. Press R to stop.');
      }catch(error){
        if(state.recorder) stopRecording();
        else disposeClip(clip);
        mediaMessage('Could not record. ' + error.message);
      }finally{
        mediaLab.pending = false;
        syncCapture();
      }
    }
    function stopRecording(){
      const rec = state.recorder;
      if(!rec || rec.state === 'inactive') return;
      clearInterval(mediaLab.clip.timer);
      clearTimeout(mediaLab.clip.timeout);
      controls.stopRecord.disabled = true;
      $('captureInfo').textContent = 'Finishing video…';
      rec.stop();
    }
    function downloadRecording(){
      if(!state.lastRecordingURL) return;
      const link = document.createElement('a');
      link.href = state.lastRecordingURL;
      link.download = 'hyperlab_animation_' + Date.now() + '.' + mediaLab.extension;
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
    function wireMedia(){
      controls.toggleMic.addEventListener('click', toggleMic);
      controls.startRecord.addEventListener('click', startRecording);
      controls.stopRecord.addEventListener('click', stopRecording);
      controls.downloadLast.addEventListener('click', downloadRecording);
      controls.snapshotPng.addEventListener('click', snapshot);
      $('captureSize').addEventListener('change', syncCapture);
      $('captureCanvasMode').addEventListener('click', () => {
        controls.modeSelect.value = 'canvas';
        controls.modeSelect.dispatchEvent(new Event('input', {bubbles:true}));
        syncCapture();
      });
      $('loadAudio').addEventListener('click', () => $('audioFile').click());
      $('audioFile').addEventListener('change', e => {
        loadAudio(e.target.files[0]);
        e.target.value = '';
      });
      $('unloadAudio').addEventListener('click', () => {
        unloadAudio();
        audioMessage(state.micStream ? 'Microphone active.' : 'Local file removed.');
      });
      mediaTrack.addEventListener('play', onTrackPlay);
      mediaTrack.addEventListener('pause', () => {
        if(mediaLab.fileURL && !state.micStream) $('audioHint').textContent = 'Press play to resume audio reactivity.';
      });
      mediaTrack.addEventListener('loadedmetadata', () => {
        if(!mediaLab.fileURL) return;
        mediaLab.ready = true;
        syncCapture();
      });
      mediaTrack.addEventListener('error', () => {
        if(!mediaLab.fileURL || !mediaTrack.error) return;
        if(mediaLab.clip?.bus) stopRecording();
        unloadAudio();
        audioMessage('Could not decode that file. Try MP3 or WAV.');
      });
      mediaPreview.addEventListener('play', () => mediaTrack.pause());
      controls.modeSelect.addEventListener('input', () => queueMicrotask(syncCapture));
      window.addEventListener('resize', () => requestAnimationFrame(syncCapture));
      if(window.ResizeObserver) new ResizeObserver(syncCapture).observe(canvas);
      window.addEventListener('pagehide', event => {
        releaseMic();
        mediaTrack.pause();
        mediaPreview.pause();
        stopRecording();
        if(!event.persisted){
          if(mediaLab.fileURL) URL.revokeObjectURL(mediaLab.fileURL);
          if(state.lastRecordingURL) URL.revokeObjectURL(state.lastRecordingURL);
          state.audioCtx?.close().catch(()=>{});
        }
      });
      syncCapture();
    }
