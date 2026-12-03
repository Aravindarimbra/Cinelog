(function(){
  const $ = id => document.getElementById(id);
  const VERDICTS = ['poor','average','above-average','good','great'];
  const FULL = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const LABEL = {poor:'Bad',average:'Average','above-average':'Above avg',good:'Good',great:'Great'};
  let movies = [], filter = 'all', editId = null, photoData = '', verdict = '', store = null, uid = null;

  /* ---------- storage: this browser's localStorage ---------- */
  function lsLoad(){ try{ return JSON.parse(localStorage.getItem('aravind-cinelog-movies')||'[]'); }catch(e){ return []; } }
  function lsSave(){ try{ localStorage.setItem('aravind-cinelog-movies', JSON.stringify(movies)); }catch(e){} }

  function init(){
    movies = lsLoad();
    render();
  }

  let synced = false;
  function stat(t){ $('bstat').textContent = t; }
  async function pushAll(list){
    let n = 0;
    for(const m of list){ try{ const {id,...rest}=m; await store.doc(id).set(rest); n++; }catch(e){} }
    return n;
  }

  function dump(){
    return JSON.stringify({app:'movie-library', version:1, exported:new Date().toISOString(), movies:movies});
  }
  $('export').onclick = ()=>{
    try{
      const blob = new Blob([dump()], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'cinelog-backup.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 1000);
      stat('Backup file saved (includes images).');
    }catch(e){ stat('The file was not saved. Please try again.'); }
  };
  $('import').onclick = ()=> $('importfile').click();
  $('importfile').onchange = async e=>{
    const f = e.target.files[0]; e.target.value = ''; if(!f) return;
    try{
      const d = JSON.parse(await f.text());
      const list = (Array.isArray(d) ? d : (d.movies||[])).filter(m=>m && m.name && VERDICTS.includes(m.verdict)).map(m=>({
        id: String(m.id || 'm'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),
        name: String(m.name).slice(0,120),
        year: Number.isFinite(m.year) ? m.year : null,
        photo: (typeof m.photo==='string' && m.photo.indexOf('data:image/')===0 && m.photo.length<250000) ? m.photo : '',
        verdict: m.verdict, venue: (m.venue==='theatre'||m.venue==='ott') ? m.venue : '', watched: /^\d{4}-(0[1-9]|1[0-2])$/.test(m.watched||'') ? m.watched : '', added: m.added || Date.now()}));
      if(!list.length){ stat('No movies found in that file.'); return; }
      if(store){ const n = await pushAll(list); stat('Restored '+n+' of '+list.length+' movies.'); }
      else{
        list.forEach(m=>{ const i = movies.findIndex(x=>x.id===m.id); if(i>=0) movies[i]=m; else movies.push(m); });
        lsSave(); render(); stat('Restored '+list.length+' movies.');
      }
    }catch(err){ stat('That file could not be read.'); }
  };

  async function persist(m){
    if(store){ try{ const {id,...rest}=m; await store.doc(id).set(rest); return true; }catch(e){ note('Could not save to your account. Please try again.'); return false; } }
    const i = movies.findIndex(x=>x.id===m.id);
    if(i>=0) movies[i]=m; else movies.push(m);
    lsSave(); render(); return true;
  }

  /* ---------- image resize to keep records small ---------- */
  function resize(file){
    return new Promise((res,rej)=>{
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = ()=>{
        const MAX = 4400, ratio = 2/3;
        let sw = img.width, sh = Math.round(sw/ratio);
        if(sh > img.height){ sh = img.height; sw = Math.round(sh*ratio); }
        const sx = (img.width-sw)/2, sy = (img.height-sh)/2;
        const c = document.createElement('canvas'), x = c.getContext('2d');
        const fmt = c.toDataURL('image/webp').indexOf('data:image/webp')===0 ? 'image/webp' : 'image/jpeg';
        let best = '';
        for(const W of [110,96,84,72,60,48]){
          c.width = W; c.height = Math.round(W*1.5);
          x.drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);
          for(const q of [0.6,0.45,0.3,0.2]){
            best = c.toDataURL(fmt,q);
            if(best.length <= MAX){ URL.revokeObjectURL(url); res(best); return; }
          }
        }
        URL.revokeObjectURL(url); res(best);
      };
      img.onerror = rej; img.src = url;
    });
  }

  /* ---------- UI ---------- */
  function setVerdict(v){
    verdict = v;
    document.querySelectorAll('#verdicts button').forEach(b=>b.classList.toggle('on', b.dataset.v===v));
  }
  function openForm(m){
    editId = m ? m.id : null;
    $('name').value = m ? m.name : '';
    $('year').value = m ? (m.year || '') : new Date().getFullYear();
    { const now = new Date(); let wy = '', wm = '';
      if(!m){ wy = now.getFullYear(); wm = String(now.getMonth()+1).padStart(2,'0'); }
      else if(m.watched){ const p = m.watched.split('-'); wy = p[0]; wm = p[1]; }
      setMonth(wm); $('wyear').value = wy; }
    setVenue(m ? (m.venue||'') : '');
    photoData = m ? (m.photo||'') : '';
    $('photo').value = '';
    $('prev').style.display = photoData ? 'block' : 'none';
    if(photoData) $('prev').src = photoData;
    setVerdict(m ? m.verdict : '');
    $('save').textContent = m ? 'Update movie' : 'Save movie';
    pending = null; showActions(); note('');
    $('form').classList.add('open');
    $('name').focus();
  }
  let pending = null;
  function note(t){ const n=$('msg'); n.textContent=t; n.style.display=t?'block':'none'; }
  function showActions(){ $('actions').style.display='flex'; $('confirm').style.display='none'; }
  function closeForm(){ $('form').classList.remove('open'); editId = null; pending = null; showActions(); note(''); }

  $('toggle').onclick = ()=> $('form').classList.contains('open') ? closeForm() : openForm();
  $('cancel').onclick = closeForm;
  $('verdicts').onclick = e=>{ const b=e.target.closest('button'); if(b) setVerdict(b.dataset.v); };
  function setMonth(v){ $('wmonth').value = v; $('wbtn').textContent = v ? FULL[+v-1] : 'Month'; }
  (function(){
    const wl = $('wlist');
    FULL.forEach((n,i)=>{ const b = document.createElement('button'); b.type='button'; b.textContent = n;
      b.onclick = ()=>{ setMonth(String(i+1).padStart(2,'0')); wl.hidden = true; }; wl.appendChild(b); });
    $('wbtn').onclick = ()=>{ wl.hidden = !wl.hidden; };
    document.addEventListener('click', e=>{ if(!e.target.closest('#wdd')) wl.hidden = true; });
  })();
  (function(){
    const fl = $('flist');
    const add = (label, v)=>{ const b = document.createElement('button'); b.type='button'; b.textContent = label;
      b.onclick = ()=>{ $('fmonth').value = v; $('fbtn').textContent = label; fl.hidden = true; render(); }; fl.appendChild(b); };
    add('Any month', '');
    FULL.forEach((n,i)=> add(n, String(i+1).padStart(2,'0')));
    $('fbtn').onclick = ()=>{ fl.hidden = !fl.hidden; };
    document.addEventListener('click', e=>{ if(!e.target.closest('#fdd')) fl.hidden = true; });
  })();
  const SV = (inner)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+inner+'</svg>';
  const ICONS = {
    theatre: SV('<circle cx="7" cy="6" r="3.5"/><circle cx="15" cy="6" r="3.5"/><circle cx="7" cy="6" r="0.7"/><circle cx="15" cy="6" r="0.7"/><rect x="3" y="11" width="14" height="7" rx="1.5"/><path d="M17 13.2l4-1.7v6l-4-1.7"/><path d="M6 18v3M14 18v3"/>'),
    ott: SV('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18.5h2"/>')
  };
  const VNAME = {theatre:'Theatre', ott:'OTT'};
  let venue = '';
  function setVenue(v){
    venue = v || '';
    document.querySelectorAll('#wwhere button').forEach(b=>b.classList.toggle('on', b.dataset.w===venue));
  }
  document.querySelectorAll('#wwhere button').forEach(b=>{
    b.innerHTML = ICONS[b.dataset.w] + '<span>' + VNAME[b.dataset.w] + '</span>';
    b.onclick = ()=> setVenue(venue===b.dataset.w ? '' : b.dataset.w);
  });
  $('q').oninput = render;
  $('fyear').oninput = render;
  $('fclear').onclick = ()=>{ $('fmonth').value = ''; $('fbtn').textContent = 'Any month'; $('fyear').value = ''; render(); };
  $('photo').onchange = async e=>{
    const f = e.target.files[0]; if(!f) return;
    try{ photoData = await resize(f); $('prev').src = photoData; $('prev').style.display='block'; }
    catch(err){ note('Could not read that image.'); }
  };
  $('form').onsubmit = async e=>{
    e.preventDefault();
    const name = $('name').value.trim();
    if(!name) return;
    if(!verdict){ note('Please pick a verdict.'); return; }
    const y = parseInt($('year').value,10);
    const wy = parseInt($('wyear').value,10), wm = $('wmonth').value;
    const watched = (!isNaN(wy) && wm) ? wy+'-'+wm : '';
    pending = {id: editId || 'm'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
      name, year: isNaN(y) ? null : y, photo: photoData, verdict, watched, venue,
      added: (movies.find(x=>x.id===editId)||{}).added || Date.now()};
    note('');
    $('yes').onclick();
  };
  $('yes').onclick = async ()=>{
    if(!pending) return;
    $('yes').disabled = true;
    const ok = await persist(pending);
    $('yes').disabled = false;
    if(ok){ closeForm(); } else { showActions(); }
  };
  $('no').onclick = ()=>{ pending = null; showActions(); };

  let dm = null;
  function openDetail(m){
    dm = m;
    const img = $('dimg'), ph = $('dph');
    if(m.photo){ img.src = m.photo; img.alt = m.name; img.style.display='block'; ph.style.display='none'; }
    else { img.removeAttribute('src'); img.style.display='none'; ph.style.display='flex'; }
    $('dname').textContent = m.name;
    { const parts = []; if(m.year) parts.push('Released ' + m.year);
      if(m.watched){ const p = m.watched.split('-'); parts.push('Watched ' + MONTHS[+p[1]-1] + ' ' + p[0]); }
      $('dmeta').textContent = parts.join(' · ') || 'Year not added'; }
    const b = $('dbadge'); b.className = 'badge ' + m.verdict; b.textContent = LABEL[m.verdict] || m.verdict;
    $('dadded').textContent = m.added ? 'Added on ' + new Date(m.added).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : '';
    $('dvenue').innerHTML = (m.venue && ICONS[m.venue]) ? ICONS[m.venue] + '<span>' + VNAME[m.venue] + '</span>' : '';
    resetDel();
    $('detail').hidden = false;
  }
  function resetDel(){ $('dbtns').style.display='flex'; $('dconf').style.display='none'; $('dtext').textContent='Delete this movie permanently?'; $('dyes').disabled=false; }
  async function remove(id){
    try{ const l = lsLoad().filter(x=>x.id!==id); localStorage.setItem('aravind-cinelog-movies', JSON.stringify(l)); }catch(e){}
    if(store){ try{ await store.doc(id).delete(); return true; }catch(e){ return false; } }
    movies = movies.filter(m=>m.id!==id); render(); return true;
  }
  $('ddel').onclick = ()=>{ $('dbtns').style.display='none'; $('dconf').style.display='block'; };
  $('dno').onclick = resetDel;
  $('dyes').onclick = async ()=>{
    if(!dm) return;
    $('dyes').disabled = true;
    const ok = await remove(dm.id);
    if(ok){ closeDetail(); } else { $('dyes').disabled = false; $('dtext').textContent = 'Could not delete. Please try again.'; }
  };
  function closeDetail(){ $('detail').hidden = true; dm = null; resetDel(); }
  $('dclose').onclick = closeDetail;
  $('detail').onclick = e=>{ if(e.target.id==='detail') closeDetail(); };
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeDetail(); });
  $('dedit').onclick = ()=>{ const m = dm; closeDetail(); if(m){ openForm(m); window.scrollTo({top:0,behavior:'smooth'}); } };

  function render(){
    const q = $('q').value.trim().toLowerCase();

    const chips = $('chips'); chips.textContent = '';
    ['all',...VERDICTS].forEach(v=>{
      const n = v==='all' ? movies.length : movies.filter(m=>m.verdict===v).length;
      const b = document.createElement('button');
      b.className = 'chip'+(filter===v?' on':'');
      b.textContent = (v==='all'?'All':LABEL[v])+' · '+n;
      b.onclick = ()=>{ filter=v; render(); };
      chips.appendChild(b);
    });

    const fm = $('fmonth').value, fy = parseInt($('fyear').value,10);
    const noDate = !fm && isNaN(fy);
    const dateOk = m => { if(noDate) return true; if(!m.watched) return false; const p = m.watched.split('-'); return (isNaN(fy) || +p[0]===fy) && (!fm || p[1]===fm); };
    const fc = $('fcount');
    if(noDate){ fc.textContent = ''; }
    else{
      const n = movies.filter(dateOk).length;
      const when = fm ? (FULL[+fm-1] + (isNaN(fy) ? ' (any year)' : ' '+fy)) : String(fy);
      fc.textContent = n + (n===1 ? ' movie' : ' movies') + ' watched in ' + when;
    }
    const list = movies
      .filter(m=>(filter==='all'||m.verdict===filter) && dateOk(m) && (!q || (m.name||'').toLowerCase().includes(q)))
      .sort((a,b)=>{ const wa = a.watched||'', wb = b.watched||''; if(wa!==wb) return wa<wb ? 1 : -1; return (b.added||0)-(a.added||0); });

    const grid = $('grid'); grid.textContent = '';
    if(!list.length){
      const d = document.createElement('div'); d.className='empty';
      d.textContent = movies.length ? 'No movies match.' : 'No movies yet — tap “Add movie” to start your Cinelog.';
      grid.appendChild(d); return;
    }
    list.forEach(m=>{
      const c = document.createElement('div'); c.className='card'; c.style.cursor='pointer'; c.onclick=()=>openDetail(m);
      let p;
      if(m.photo){ p = document.createElement('img'); p.src = m.photo; p.alt = m.name; p.loading='lazy'; }
      else { p = document.createElement('div'); p.textContent = '🎞️'; }
      p.className = 'poster'; c.appendChild(p);

      const i = document.createElement('div'); i.className='info';
      const t = document.createElement('div'); t.className='t'; t.textContent = m.name; t.title = m.name;
      const y = document.createElement('div'); y.className='y'; y.textContent = m.year || '—';
      const b = document.createElement('span'); b.className='badge '+m.verdict; b.textContent = LABEL[m.verdict] || m.verdict;
      i.append(t,y,b); c.appendChild(i);

      grid.appendChild(c);
    });
  }

  init();
})();
