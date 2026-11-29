(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const title = 'Lightwell Observatory';
  const icon = name => '<svg aria-hidden="true" class="icon"><use href="#' + name + '"/></svg>';
  const home = $('#home'), game = $('#game'), modal = $('#dialog');
  let engine, state = {}, panel = '', playing = false, starting = false;
  let closeMap;
  let toastTimer, soundEnabled = true;
  let mouseSensitivity = 100, volume = 40, graphics = 'auto';
  let lastInput = 'keyboard';
  document.addEventListener('pointerdown',e=>{lastInput=e.pointerType;},true);
  document.addEventListener('keydown',()=>{lastInput='keyboard';},true);
  try {
    soundEnabled = localStorage.getItem('stillframe.sound') !== 'off';
    const savedGraphics = localStorage.getItem('stillframe.graphics');
    if (['auto','performance','high'].includes(savedGraphics)) graphics = savedGraphics;
    const saved = Number.parseInt(localStorage.getItem('stillframe.mouseSensitivity'), 10);
    if (Number.isFinite(saved)) mouseSensitivity = Math.max(50, Math.min(200, saved));
    const savedVolume = Number.parseInt(localStorage.getItem('stillframe.volume'), 10);
    if (Number.isFinite(savedVolume)) volume = Math.max(0, Math.min(100, savedVolume));
  } catch {}

  function message(text) {
    clearTimeout(toastTimer);
    $('#message').textContent = text;
    $('#message').classList.add('visible');
    toastTimer = setTimeout(() => $('#message').classList.remove('visible'), 3100);
  }
  const audio = new window.CameraAudio();
  audio.setVolume(volume / 100);
  function setupAudio() { if (soundEnabled) audio.start(); }
  function sound(event) { if (soundEnabled) audio.play(event); }
  function syncSound() {
    $('#sound-button span').textContent = soundEnabled ? 'Sound on' : 'Sound off';
    $('#sound-button use').setAttribute('href', soundEnabled ? '#sound' : '#mute');
    $('#sound-button').setAttribute('aria-pressed', String(soundEnabled));
  }
  function changeSound() {
    soundEnabled = !soundEnabled;
    if (soundEnabled) setupAudio();
    else audio.mute();
    try {localStorage.setItem('stillframe.sound',soundEnabled ? 'on' : 'off');} catch {}
    syncSound();
  }
  const roll = $('#film-roll');
  const kit = new Map();
  let selectedKey;
  function refreshKit(data) {
    const inventory = data.inventory || [];
    const ids = new Set(inventory.map(photo => photo.id));
    for (const [id, button] of kit) {
      if (!ids.has(id)) { button.remove(); kit.delete(id); }
    }
    inventory.forEach((photo, index) => {
      let button = kit.get(photo.id);
      if (!button) {
        button = document.createElement('button');
        const thumb = document.createElement('img'), key = document.createElement('kbd');
        thumb.alt = ''; thumb.draggable = false; key.textContent = '2';
        button.append(thumb, key);
        button.setAttribute('aria-label', 'Equip photograph ' + photo.id);
        button.addEventListener('click', () => { engine?.equipPhoto(photo.id); $('#scene').focus({preventScroll:true}); });
        kit.set(photo.id, button);
      }
      // An undo can return an older exposure to the middle of the strip.
      if (roll.children[index] !== button) roll.insertBefore(button, roll.children[index] || null);
      if (button.firstChild.getAttribute('src') !== photo.image) button.firstChild.src = photo.image;
      button.firstChild.style.transform = 'rotate(' + (photo.rotation || 0) + 'deg)';
      const active = data.equipment === 'photo' && data.selectedPhotoId === photo.id;
      button.setAttribute('aria-pressed', String(active));
      button.disabled = !!data.locked;
      button.lastChild.hidden = photo.id !== data.selectedPhotoId;
      button.title = 'Photograph ' + photo.id;
    });
    $('#film-count').textContent = inventory.length + (inventory.length === 1 ? ' photo' : ' photos');
    $('#camera-slot').setAttribute('aria-pressed', String(data.equipment !== 'photo'));
    $('#camera-slot').disabled = !!data.locked;
    $('#discard-print').hidden = !data.hasPhoto || !!data.locked;
    const activeId = data.equipment === 'photo' ? data.selectedPhotoId : null;
    if (activeId !== selectedKey) {
      const chosen = kit.get(activeId);
      if (chosen) {
        const item = chosen.getBoundingClientRect(), frame = roll.getBoundingClientRect();
        if (item.left < frame.left) roll.scrollLeft += item.left - frame.left;
        else if (item.right > frame.right) roll.scrollLeft += item.right - frame.right;
      }
      selectedKey = activeId;
    }
  }
  function update(data) {
    const old = state;
    state = data;
    if (data.phase !== old.phase) game.dataset.phase = data.phase;
    const inventory = data.inventory || [], previous = old.inventory || [];
    if (data.equipment !== old.equipment || data.selectedPhotoId !== old.selectedPhotoId ||
        data.hasPhoto !== old.hasPhoto || data.locked !== old.locked || inventory.length !== previous.length ||
        inventory.some((p, i) => p.id !== previous[i]?.id || p.rotation !== previous[i]?.rotation || p.image !== previous[i]?.image)) refreshKit(data);
    // The optical pose moves every frame. Rewrite HUD text only when its meaning changes.
    if (old.phase === data.phase && old.level === data.level && old.shots === data.shots &&
        old.equipment === data.equipment && old.canUndo === data.canUndo && old.aligned === data.aligned &&
        old.placements === data.placements && old.carriesSpan === data.carriesSpan &&
        old.hasPhoto === data.hasPhoto && old.section === data.section &&
        old.placementLabel === data.placementLabel && old.completed === data.completed && previous.length === inventory.length) return;
    $('#hud-title').textContent = data.section || 'The approach';
    $('#rotate-print').hidden = !data.hasPhoto || !['held','carried'].includes(data.phase) || data.locked;
    $('#undo-button').disabled = !data.canUndo || data.locked;
    const placement = data.placementLabel || 'Place photograph';
    const phaseLabels = { carried:'Raise photograph', held:placement, raising:'Raising…', lowering:'Lowering…', equipping:'Equipping…', holstering:'Stowing…', ejecting:'Printing…', placing:'Placing…' };
    $('#use-camera span').textContent = phaseLabels[data.phase] || (data.mode === 'place' ? placement :
      data.mode === 'aim' ? 'Take photograph' : data.hasPhoto ? 'Hold up print' : 'Raise camera');
    $('#use-camera use').setAttribute('href', data.equipment === 'photo' ? '#frames' : '#camera');
    $('#use-camera').disabled = !!data.locked;
  }
  function closePanel() {
    if (modal.open) modal.close();
    panel = '';
  }
  function showPanel(name, label, title, html, actions) {
    panel = name;
    modal.dataset.panel = name;
    $('#dialog-eyebrow').textContent = label;
    $('#dialog-title').textContent = title;
    if (typeof html === 'string') $('#dialog-content').innerHTML = html;
    else $('#dialog-content').replaceChildren(html);
    const row = $('#dialog-actions'); row.replaceChildren();
    actions.forEach(([caption, handler, primary]) => {
      const button = document.createElement('button');
      button.className = primary ? 'primary' : 'panel-button'; button.textContent = caption;
      button.addEventListener('click',handler); row.append(button);
    });
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0; row.querySelector('button')?.focus({preventScroll:true});
  }
  function fieldMap() {
    const previous = panel;
    if (engine?.active) engine.pause();
    closeMap = previous === 'guide' ? guide : previous === 'pause' ? pauseMenu : playing ? resume : closePanel;
    const player = playing && engine ? {x:engine.feet.x,z:engine.feet.z,yaw:engine.yaw} : null;
    const map = window.createFieldMap(window.lightwellPlan,player,playing ? state : {});
    const back = previous === 'guide' ? 'Camera manual' : previous === 'pause' ? 'Pause menu' : playing ? 'Back to game' : 'Title screen';
    showPanel('map', title, 'Field map', map, [[back,closeMap,true]]);
  }
  function guide() {
    const touch = matchMedia('(pointer:coarse)').matches;
    const controls = touch ? '<p>Use the thumbstick to walk and drag the garden to look around. Tap the camera icon to take more pictures.</p>' :
      '<div class="key-guide"><span><kbd>W A S D</kbd> Walk</span><span><kbd>Mouse</kbd> or <kbd>↑ ↓ ← →</kbd> Look</span><span><kbd>Click</kbd> or <kbd>F</kbd> Use item</span><span><kbd>1</kbd> Camera</span><span><kbd>2</kbd> Photograph</span><span><kbd>Scroll</kbd> Switch item</span><span><kbd>[</kbd><kbd>]</kbd> Browse photographs</span><span><kbd>Space</kbd> Jump</span><span><kbd>V</kbd> Viewfinder</span><span><kbd>RMB</kbd> Raise / lower item</span><span><kbd>R</kbd> Rotate</span><span><kbd>Z</kbd> Undo placement</span><span><kbd>Delete</kbd> Discard print</span><span><kbd>H</kbd> Hint</span><span><kbd>M</kbd> Field map</span><span><kbd>Esc</kbd> or <kbd>P</kbd> Pause</span></div>';
    const shot = touch ? 'Tap Raise camera to look through the finder. Drag to frame the shot, then tap Take photograph.' :
      'Click or press F to lift the camera to your eye. Frame your shot in the finder, then click again to release the shutter.';
    const store = touch ? 'The print floats to your left. Tap Raise photograph when you want to line it up.' :
      'The print floats to your left. Click or press F to line it up. Press 1 for the camera or 2 for a print.';
    const place = touch ? 'Walk and turn until the image lines up, then tap Place photograph. Undo lets you try another angle.' :
      'Move and turn to align the image. Click again to place exactly what you framed. Press Z to undo and try another angle.';
    showPanel('guide','Camera manual','How to play',
      '<div class="guide-step">'+icon('camera')+'<p><strong>Frame a photograph.</strong> '+shot+'</p></div>'+
      '<div class="guide-step">'+icon('frames')+'<p><strong>Carry your print.</strong> '+store+'</p></div>'+
      '<div class="guide-step">'+icon('frames')+'<p><strong>Place the print.</strong> '+place+'</p></div>'+
      '<div class="guide-step">'+icon('corner')+'<p><strong>Reach the observatory.</strong> A print changes the space up to its backdrop. Stone can bridge a gap, open sky can cut a wall, and a loose cube falls under its own weight.</p></div>'+controls,
      playing ? [['Back to game',resume,true],['Field map',fieldMap],['Pause menu',pauseMenu]] : [['Start game',start,true],['Field map',fieldMap],['Back',closePanel]]);
  }
  function resume() {
    closePanel(); engine?.resume(); $('#scene').focus({preventScroll:true});
    if (lastInput !== 'touch' && lastInput !== 'pen') engine?.lock();
  }
  function pauseMenu() {
    engine?.pause();
    const mouse = matchMedia('(pointer:fine)').matches;
    const setting = mouse ? '<p><label for="mouse-sensitivity">Mouse sensitivity <output for="mouse-sensitivity">'+mouseSensitivity+'%</output></label><input id="mouse-sensitivity" type="range" min="50" max="200" step="5" value="'+mouseSensitivity+'" aria-valuetext="'+mouseSensitivity+' percent"></p>' : '';
    const volumeControl = '<p><label for="volume">Sound volume <output for="volume">'+volume+'%</output></label><input id="volume" type="range" min="0" max="100" step="5" value="'+volume+'" aria-valuetext="'+volume+' percent"></p>';
    const graphicsControl = '<p class="graphics-setting"><label for="graphics-quality">Graphics quality</label><select id="graphics-quality"><option value="auto">Adaptive</option><option value="performance">Performance</option><option value="high">High</option></select></p>';
    showPanel('pause',title,'Paused',
      '<p>'+(state.objective || 'Reach the observatory.')+'</p>'+graphicsControl+setting+volumeControl,
      [['Resume',resume,true],['Field map',fieldMap],['Camera manual',guide],['Restart level',start],['Title screen',returnHome], [soundEnabled ? 'Sound off' : 'Sound on', () => {changeSound();pauseMenu();}]]);
    const quality = $('#graphics-quality'); quality.value = graphics;
    quality.addEventListener('change',() => {
      graphics = quality.value;
      engine.setRenderQuality(graphics);
      try { localStorage.setItem('stillframe.graphics',graphics); } catch {}
    });
    $('#mouse-sensitivity')?.addEventListener('input',e=>{
      mouseSensitivity = Number(e.currentTarget.value);
      engine.mouseSensitivity = mouseSensitivity / 100;
      $('output[for="mouse-sensitivity"]').textContent = mouseSensitivity+'%';
      e.currentTarget.setAttribute('aria-valuetext',mouseSensitivity+' percent');
      try {localStorage.setItem('stillframe.mouseSensitivity',String(mouseSensitivity));} catch {}
    });
    $('#volume').addEventListener('input',e=>{
      volume = Number(e.currentTarget.value);
      audio.setVolume(volume / 100);
      $('output[for="volume"]').textContent = volume+'%';
      e.currentTarget.setAttribute('aria-valuetext',volume+' percent');
      try {localStorage.setItem('stillframe.volume',String(volume));} catch {}
    });
  }
  function returnHome() {
    closePanel(); playing = false;
    engine?.dispose(); engine = null;
    game.hidden = true; home.hidden = false; document.body.dataset.screen = 'home';
    $('#message').classList.remove('visible'); clearTimeout(toastTimer);
    $('#start').focus({preventScroll:true});
  }
  function complete() {
    const content = document.createElement('div');
    const strip = document.createElement('ol');
    strip.className = 'finished-prints';
    strip.setAttribute('aria-label', 'Your last placed photographs');
    for (const {photo} of engine.history.slice(-3)) {
      const item = document.createElement('li');
      const image = new Image();
      image.src = photo.image;
      image.alt = 'Your photograph ' + photo.serial;
      image.style.transform = 'rotate(' + (photo.quarterTurns * 90) + 'deg)';
      item.append(image);
      strip.append(item);
    }
    const stats = document.createElement('p');
    stats.textContent = state.shots + (state.shots === 1 ? ' photograph taken' : ' photographs taken') +
      ' · ' + state.placements + (state.placements === 1 ? ' print placed' : ' prints placed');
    if (strip.childElementCount) content.append(strip);
    content.append(stats);
    showPanel('complete','Level complete','Observatory reached',content,
      [['Play again',start,true],['Title screen',returnHome]]);
  }
  function start() {
    if (starting) return;
    starting = true;
    closePanel(); setupAudio(); home.hidden = true; game.hidden = false;
    document.body.dataset.screen = 'game'; playing = true; state = {};
    clearTimeout(toastTimer); $('#message').classList.remove('visible');
    try {
      if (!engine) engine = new window.StillframeEngine($('#scene'), {state:update,sound,message,complete,pause:pauseMenu});
      engine.setRenderQuality(graphics);
      engine.mouseSensitivity = mouseSensitivity / 100;
      if (lastInput !== 'touch' && lastInput !== 'pen') engine.lock();
      engine.start(0); $('#scene').focus({preventScroll:true});
    } catch (err) {
      console.error(err);
      showPanel('error','Graphics','Garden unavailable',
        '<p>The 3D garden needs WebGL. Enable hardware acceleration in your browser or open the game in a browser with WebGL support.</p>',[['Title screen',returnHome,true]]);
    } finally {starting=false;}
  }
  function hint() {
    if (!engine?.active) return;
    const tip = engine.focusHint();
    if (tip) message(tip);
  }
  function dismiss() {
    if (panel === 'complete') return;
    if (panel === 'map') closeMap();
    else if (panel === 'error') returnHome();
    else if (playing) resume();
    else closePanel();
  }
  $('#start').addEventListener('click',start); $('#instructions').addEventListener('click',guide);
  $('#field-map').addEventListener('click',fieldMap); $('#title-map').addEventListener('click',fieldMap);
  window.addEventListener('keydown',e=>{
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input,textarea,select')) return;
    if (panel === 'map') { e.preventDefault(); closeMap(); }
    else if (engine?.active || panel === 'pause' || (!playing && !panel)) { e.preventDefault(); fieldMap(); }
  });
  $('#sound-button').addEventListener('click',changeSound);
  $('#fullscreen').addEventListener('click',async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      showPanel('fullscreen','Display','Fullscreen unavailable','<p>This browser view controls its own window size. Open the game directly in a browser tab to use fullscreen.</p>',[['Back',closePanel,true]]);
    }
  });
  document.addEventListener('fullscreenchange',() => {
    const label=document.fullscreenElement?'Exit fullscreen':'Enter fullscreen';
    $('#fullscreen').title=label; $('#fullscreen').setAttribute('aria-label',label);
  });
  document.addEventListener('visibilitychange',() => {
    if (!audio.context) return;
    if (document.hidden) audio.context.suspend().catch(() => {});
    else if (soundEnabled) setupAudio();
  });
  $('.dialog-close').addEventListener('click',dismiss);
  modal.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  modal.addEventListener('click',e => {if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss();}});
  $('button#pause').addEventListener('click',pauseMenu); $('#hint').addEventListener('click',hint);
  $('#use-camera').addEventListener('click',() => {engine?.action();$('#scene').focus({preventScroll:true});});
  $('#camera-slot').addEventListener('click',() => {engine?.equipCamera();$('#scene').focus({preventScroll:true});});
  $('#discard-print').addEventListener('click',() => {engine?.discardPhoto();$('#scene').focus({preventScroll:true});});
  $('#undo-button').addEventListener('click',() => engine?.undo());
  $('#rotate-print').addEventListener('click',() => engine?.rotatePrint());
  $('#touch-jump').addEventListener('click',() => engine?.jump());
  window.addEventListener('keydown',e=>{if(engine?.active&&e.code==='KeyH'&&!e.repeat){e.preventDefault();hint();}});
  const joystick = $('#touch-move');
  let stickPointer = null;
  function moveStick(e) {
    if(stickPointer!==e.pointerId)return;
    const r=joystick.getBoundingClientRect();const x=(e.clientX-r.left-r.width/2)/30,y=(e.clientY-r.top-r.height/2)/30;
    const length=Math.max(1,Math.hypot(x,y));const dx=x/length,dy=y/length;
    joystick.firstElementChild.style.transform='translate('+dx*25+'px,'+dy*25+'px)';
    engine?.setMove(dx,-dy);
  }
  joystick.addEventListener('pointerdown',e=>{stickPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);moveStick(e);});
  joystick.addEventListener('pointermove',moveStick);
  function releaseStick(e){if(e.pointerId!==stickPointer)return;stickPointer=null;joystick.firstElementChild.style.transform='';engine?.setMove(0,0);}
  joystick.addEventListener('pointerup',releaseStick);joystick.addEventListener('pointercancel',releaseStick);
  $('#scene').setAttribute('aria-label','Garden view. Move the mouse or use arrow keys to look. Walk with WASD, press F to use the camera, H for a hint, or P to pause.');
  for (const [id, keys] of [['hint','H'],['pause','Escape P'],['use-camera','F'],['camera-slot','1'],['discard-print','Delete Backspace'],['rotate-print','R'],['undo-button','Z'],['touch-jump','Space']]) {
    $('button#'+id).setAttribute('aria-keyshortcuts',keys);
  }
  $('#hint').title = 'Look toward the next puzzle step (H)';
  $('button#pause').title = 'Pause and release mouse (Esc or P)';
  syncSound();
})();
