// App script (no frameworks) - Organizador TDAH
(function(){
  const state = {
    tasks: JSON.parse(localStorage.getItem('tasks_v2')||'[]'),
    stars: Number(localStorage.getItem('stars_v2')||'0'),
    badges: Number(localStorage.getItem('badges_v2')||'0'),
    draggingId: null,
    timer: {running:false,remaining:0,interval:null}
  };

  // selectors
  const q = s => document.querySelector(s);
  const qs = s => Array.from(document.querySelectorAll(s));

  // theme
  function applyTheme(theme){
    document.body.setAttribute('data-theme', theme);
    localStorage.setItem('theme_v1', theme);
    q('#themeToggle').textContent = theme === 'dark' ? 'Tema claro' : 'Tema escuro';
  }
  function initTheme(){
    const saved = localStorage.getItem('theme_v1') || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(saved);
  }

  // persistence
  function save(){
    localStorage.setItem('tasks_v2', JSON.stringify(state.tasks));
    localStorage.setItem('stars_v2', String(state.stars));
    localStorage.setItem('badges_v2', String(state.badges));
  }

  // init
  function init(){
    bind();
    initTheme();
    render();
    resetTimer();
    updateBadges();
  }

  // bind UI
  function bind(){
    q('#taskForm').addEventListener('submit', e=>{ e.preventDefault(); addTaskFromForm(); });
    q('#resetBtn').addEventListener('click', resetAll);
    q('#exportBtn').addEventListener('click', exportState);
    q('#filter').addEventListener('change', render);
    q('#quickFocus').addEventListener('click', ()=> startTimer());
    qs('.colorBtn').forEach(b=>b.addEventListener('click', e=>{
      const varName = e.currentTarget.dataset.color;
      q('#title').style.borderLeft = `6px solid var(${varName})`;
      q('#title').dataset.color = varName;
    }));

    // theme toggle
    q('#themeToggle').addEventListener('click', ()=>{
      const t = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(t);
    });

    // timer controls (large)
    q('#startTimer').addEventListener('click', startTimer);
    q('#pauseTimer').addEventListener('click', pauseTimer);
    q('#resetTimer').addEventListener('click', resetTimer);

    // compact timer controls
    q('#startTimerCompact').addEventListener('click', startTimer);
    q('#pauseTimerCompact').addEventListener('click', pauseTimer);
    q('#resetTimerCompact').addEventListener('click', resetTimer);

    q('#pomodoroDuration').addEventListener('change', ()=> { if(!state.timer.running) updateTimerDisplay(); });

    // keyboard accessibility quick add: Enter in title submits form (native)
  }

  // task handlers
  function addTaskFromForm(){
    const title = q('#title').value.trim();
    if(!title) return briefToast('Título obrigatório');
    const notes = q('#notes').value.trim();
    const priority = q('#priority').value;
    const colorVar = q('#title').dataset.color || '--accent';
    const t = {id: Date.now().toString(36),title,notes,priority,done:false,created:Date.now(),colorVar};
    state.tasks.unshift(t);
    save();
    q('#taskForm').reset();
    q('#title').style.borderLeft = 'none';
    render();
    briefToast('Tarefa adicionada — divida em passos curtos.');
  }

  function toggleDone(id){
    const t = state.tasks.find(x=>x.id===id); if(!t) return;
    t.done = !t.done;
    if(t.done){
      state.stars += 1;
      if(state.stars % 10 === 0) state.badges += 1;
      cleverAlert('Tarefa concluída! 🎉', {sound:true});
    }
    save(); render(); updateBadges();
  }

  function removeTask(id){
    state.tasks = state.tasks.filter(x=>x.id!==id); save(); render();
  }

  function editTask(id){
    const t = state.tasks.find(x=>x.id===id); if(!t) return;
    const nTitle = prompt('Editar título', t.title); if(!nTitle) return;
    t.title = nTitle; save(); render();
  }

  // render
  function render(){
    const container = q('#cards'); container.innerHTML = '';
    const filter = q('#filter').value;
    let list = state.tasks.slice();
    if(filter==='incomplete') list = list.filter(x=>!x.done);
    if(['high','medium','low'].includes(filter)) list = list.filter(x=>x.priority===filter);

    q('#count').textContent = state.tasks.length;
    q('#doneCount').textContent = state.tasks.filter(x=>x.done).length;
    const prog = state.tasks.length ? Math.round((state.tasks.filter(x=>x.done).length/state.tasks.length)*100) : 0;
    q('#progress').textContent = prog + '%';

    q('#stars').textContent = '⭐ ' + state.stars;
    q('#badges').textContent = '🏅 ' + state.badges;

    list.forEach(task=>{
      const el = document.createElement('article');
      el.className = 'card';
      el.setAttribute('draggable','true');
      el.dataset.id = task.id;
      const color = getComputedStyle(document.documentElement).getPropertyValue(task.colorVar || '--accent') || '#3b82f6';
      el.style.borderLeft = `6px solid ${color.trim()}`;

      el.innerHTML = `
        <div class="title">${escapeHtml(task.title)}</div>
        <div class="meta"><div class="prio">${priorityLabel(task.priority)}</div><div style="flex:1"></div><div>${task.done ? '✅' : ''}</div></div>
        <div class="notes">${escapeHtml(task.notes || '')}</div>
        <div class="actions">
          <button class="btn small toggleBtn">${task.done ? 'Desmarcar' : 'Concluir'}</button>
          <button class="btn ghost small editBtn">Editar</button>
          <button class="btn ghost small removeBtn">Remover</button>
        </div>
      `;

      if(task.done) { el.style.opacity = 0.7; el.style.textDecoration='line-through'; }

      el.querySelector('.toggleBtn').addEventListener('click', ()=> toggleDone(task.id));
      el.querySelector('.removeBtn').addEventListener('click', ()=> { if(confirm('Remover tarefa?')) removeTask(task.id); });
      el.querySelector('.editBtn').addEventListener('click', ()=> editTask(task.id));

      // drag/drop
      el.addEventListener('dragstart', dragStart);
      el.addEventListener('dragend', dragEnd);
      el.addEventListener('dragover', dragOver);
      el.addEventListener('drop', dropOn);

      container.appendChild(el);
    });
  }

  function priorityLabel(p){
    if(p==='high') return '<span style="color:var(--danger)">Alta</span>';
    if(p==='medium') return '<span style="color:var(--accent)">Média</span>';
    return '<span style="color:var(--success)">Baixa</span>';
  }

  // drag/drop
  function dragStart(e){ e.currentTarget.classList.add('dragging'); state.draggingId = e.currentTarget.dataset.id; }
  function dragEnd(e){ e.currentTarget.classList.remove('dragging'); state.draggingId = null; }
  function dragOver(e){ e.preventDefault(); }
  function dropOn(e){
    e.preventDefault();
    const toId = e.currentTarget.dataset.id;
    const fromId = state.draggingId;
    if(!fromId || fromId===toId) return;
    const fromIndex = state.tasks.findIndex(x=>x.id===fromId);
    const toIndex = state.tasks.findIndex(x=>x.id===toId);
    const [item] = state.tasks.splice(fromIndex,1);
    state.tasks.splice(toIndex,0,item);
    save(); render();
  }

  // utils
  function escapeHtml(s){ return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'); }
  function briefToast(msg){ if(q('#timerMeta')) q('#timerMeta').textContent = msg; setTimeout(()=> updateTimerMeta(),3500); }

  function updateBadges(){ q('#stars').textContent = '⭐ ' + state.stars; q('#badges').textContent = '🏅 ' + state.badges; }

  // export/share
  function exportState(){
    const data = {tasks:state.tasks,stars:state.stars,badges:state.badges,exportedAt:new Date().toISOString()};
    const text = JSON.stringify(data,null,2);
    navigator.clipboard?.writeText(text).then(()=>{ alert('JSON copiado para área de transferência.'); })
      .catch(()=> {
        const blob = new Blob([text],{type:'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'tarefas-tdah.json'; a.click(); URL.revokeObjectURL(url);
      });
  }

  function resetAll(){ if(!confirm('Reiniciar e apagar todos os dados locais?')) return; localStorage.clear(); location.reload(); }

  // alerts
  function cleverAlert(message, opts={sound:false}){
    const soundOk = q('#soundToggle').checked && opts.sound;
    const visualOk = q('#visualToggle').checked;
    if(visualOk) { try{ if(window.Notification && Notification.permission === 'granted') { new Notification(message); } else { alert(message); } } catch(e){ alert(message); } }
    if(soundOk) playBeep();
  }
  function playBeep(){ try{ const o = new Audio(); o.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA='; o.play(); }catch(e){} }

  // Timer Pomodoro
  function updateTimerDisplay(){
    const mins = parseInt(q('#pomodoroDuration').value || '25',10);
    if(!state.timer.remaining) state.timer.remaining = mins*60;
    const mm = Math.floor(state.timer.remaining/60).toString().padStart(2,'0');
    const ss = Math.floor(state.timer.remaining%60).toString().padStart(2,'0');
    q('#timerDisplay').textContent = mm+':'+ss;
    q('#timerCompactDisplay').textContent = mm+':'+ss;
    updateTimerMeta();
  }
  function updateTimerMeta(){ if(state.timer.running) q('#timerMeta').textContent = 'Focado — evite interrupções'; else q('#timerMeta').textContent = 'Pronto'; }

  function tick(){
    if(state.timer.remaining <= 0){ clearInterval(state.timer.interval); state.timer.interval = null; state.timer.running = false; q('#timerMeta').textContent='Concluído'; cleverAlert('Pomodoro concluído! Faça uma pausa curta.', {sound:true}); return; }
    state.timer.remaining -= 1; updateTimerDisplay();
  }

  function startTimer(){
    if(state.timer.running) return;
    const mins = parseInt(q('#pomodoroDuration').value || '25',10);
    if(!state.timer.remaining) state.timer.remaining = mins*60;
    state.timer.running = true;
    state.timer.interval = setInterval(tick,1000);
    updateTimerDisplay();
  }
  function pauseTimer(){
    if(!state.timer.running) return;
    clearInterval(state.timer.interval); state.timer.interval = null; state.timer.running = false; updateTimerDisplay();
  }
  function resetTimer(){
    clearInterval(state.timer.interval); state.timer.interval = null; state.timer.running = false;
    const mins = parseInt(q('#pomodoroDuration').value || '25',10);
    state.timer.remaining = mins*60;
    updateTimerDisplay();
  }

  // init app
  document.addEventListener('DOMContentLoaded', ()=>{
    initTheme();
    init();
  });

})();