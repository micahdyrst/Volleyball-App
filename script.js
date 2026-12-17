const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const STAT_KEYS = [['kill','Kill',0],['ace','Ace',0],['block','Block',0],['dig','Dig',0],['assist','Assist',0],['error','Error',1]];

let state = {players:[], lineup:[null,null,null,null,null,null], rot:0, stats:{}, history:[], board:{}, strokes:[], ratings:{}, savedLineups:[], activeLineupId:null, errorEvents:[]};
try { const s = JSON.parse(localStorage.getItem('courtside')); if (s) state = Object.assign(state, s); } catch(e){}
state.savedLineups = state.savedLineups || [];
state.errorEvents = state.errorEvents || [];
const save = () => { try { localStorage.setItem('courtside', JSON.stringify(state)); } catch(e){} };
const player = id => state.players.find(p => p.id === id);

/* ---------- Tabs ---------- */
const TABS = [['roster','Roster'],['gameday','Game-day'],['lineup','Lineup'],['rotations','Rotations'],['stats','Match stats'],['practice','Practice planner'],['drills','Drills'],['board','Whiteboard'],['analytics','Season analytics']];
function showTab(id){
  TABS.forEach(([t]) => $('#'+t).hidden = t !== id);
  document.body.classList.toggle('stats-active', id === 'stats');
  keepAwake(id === 'stats');
  document.querySelectorAll('#tabs button[data-t]').forEach(b => b.setAttribute('aria-current', b.dataset.t === id ? 'page' : 'false'));
  if (id==='lineup') renderLineup();
  if (id==='rotations') renderRotations();
  if (id==='stats') renderStats();
  if (id==='board') renderBoard();
  if (id==='gameday') renderGameDay();
  if (id==='practice') renderPractice();
  if (id==='analytics') renderAnalytics();
}
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t) showTab(b.dataset.t);
  if (b.dataset.g){
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', open);
    $('#sub-'+b.dataset.g).hidden = !open;
  }
});

/* ---------- Roster ---------- */
const POSITIONS = ['Outside hitter','Middle blocker','Setter','Opposite','Libero','Defensive specialist'];
let editId = null;
let selectedRosterPlayer = null;
function renderRoster(){
  const el = $('#rosterList');
  if (!state.players.length){ el.innerHTML = '<p class="empty">No players yet. Add your first player above.</p>'; $('#playerProfile').hidden = true; return; }
  const sorted = [...state.players].sort((a,b) => (a.num??999)-(b.num??999));
  el.innerHTML = '<table><tr><th>#</th><th>Name</th><th>Position</th><th></th></tr>' + sorted.map(p => p.id === editId
    ? `<tr><td><input data-f="num" type="number" min="0" max="99" value="${esc(p.num ?? '')}" style="width:70px" aria-label="Number"></td>
       <td><input data-f="name" value="${esc(p.name)}" aria-label="Name"></td>
       <td><select data-f="pos" aria-label="Position">${POSITIONS.map(o => `<option ${o===p.pos?'selected':''}>${o}</option>`).join('')}</select></td>
       <td><div class="row" style="flex-wrap:nowrap"><button class="btn" data-save="${p.id}">Save</button><button class="btn alt" data-cancel="1">Cancel</button></div></td></tr>`
    : `<tr class="roster-player-row"><td>${esc(p.num ?? '')}</td><td><button type="button" class="player-name-link" data-profile="${p.id}" aria-label="View ${esc(p.name)}'s drill history and skill averages">${esc(p.name)}</button></td><td>${esc(p.pos)}</td>
       <td><div class="row" style="flex-wrap:nowrap"><button class="btn alt" data-edit="${p.id}">Edit</button><button class="btn del" data-del="${p.id}">Remove</button></div></td></tr>`
  ).join('') + '</table>';
  if (editId) el.querySelector('[data-f=name]').focus();
  if (selectedRosterPlayer && player(selectedRosterPlayer)) renderPlayerProfile(selectedRosterPlayer);
  else $('#playerProfile').hidden = true;
}

// A player is listed as having completed a drill when a coach has entered their 1–10 drill rating.
// Receiving and Ball Control drill ratings are grouped into Defense for the requested skill summary.
const PROFILE_SKILLS = [
  {name:'Hitting', categories:['Hitting']},
  {name:'Setting', categories:['Setting']},
  {name:'Defense', categories:['Defense','Receiving','Ball Control']},
  {name:'Serving', categories:['Serving']},
  {name:'Blocking', categories:['Blocking']}
];
function getPlayerDrillRecords(id){
  return DRILLS.map((d, idx) => {
    const rating = state.ratings[d[0]] && state.ratings[d[0]][id];
    return rating ? {name:d[0], category:d[1], rating, index:idx} : null;
  }).filter(Boolean);
}
function renderPlayerProfile(id){
  const p = player(id);
  if (!p) { $('#playerProfile').hidden = true; return; }
  selectedRosterPlayer = id;
  const records = getPlayerDrillRecords(id);
  $('#profileName').textContent = `${p.num != null ? '#'+p.num+' · ' : ''}${p.name}`;
  $('#profileMeta').textContent = p.pos || 'Player';
  $('#profileSkills').innerHTML = PROFILE_SKILLS.map(skill => {
    const scores = records.filter(r => skill.categories.includes(r.category)).map(r => r.rating);
    const avg = scores.length ? (scores.reduce((sum,n)=>sum+n,0)/scores.length).toFixed(1) : '—';
    const count = scores.length;
    return `<div class="profile-skill"><span>${skill.name}</span><strong>${avg}<small>${count ? ` / 10 · ${count} ${count===1?'drill':'drills'}` : 'No ratings'}</small></strong></div>`;
  }).join('');
  $('#profileDrills').innerHTML = records.length
    ? records.map(r => `<div class="profile-drill"><div><strong>${esc(r.name)}</strong><small>${esc(r.category)}</small></div><strong class="profile-rating">${r.rating}/10</strong></div>`).join('')
    : '<p class="empty">No completed drills recorded yet. Open a drill in the Drills tab and enter a 1–10 rating for this player to add it to their history.</p>';
  $('#playerProfile').hidden = false;
}
$('#closePlayerProfile').addEventListener('click', () => {
  selectedRosterPlayer = null;
  $('#playerProfile').hidden = true;
});
$('#addPlayer').onclick = () => {
  const name = $('#pName').value.trim();
  if (!name){ $('#pName').focus(); return; }
  const n = $('#pNum').value;
  state.players.push({id:'p'+Date.now(), name, num: n === '' ? null : +n, pos: $('#pPos').value});
  $('#pName').value = ''; $('#pNum').value = '';
  save(); renderRoster(); $('#pName').focus();
};
function saveEdit(id, row){
  const name = row.querySelector('[data-f=name]').value.trim();
  if (!name){ row.querySelector('[data-f=name]').focus(); return; }
  const n = row.querySelector('[data-f=num]').value;
  const p = player(id);
  p.name = name; p.num = n === '' ? null : +n; p.pos = row.querySelector('[data-f=pos]').value;
  editId = null; save(); renderRoster();
}
$('#rosterList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.profile){ renderPlayerProfile(d.profile); }
  else if (d.edit){ editId = d.edit; renderRoster(); }
  else if (d.cancel){ editId = null; renderRoster(); }
  else if (d.save){ saveEdit(d.save, b.closest('tr')); }
  else if (d.del){
    const id = d.del;
    state.players = state.players.filter(p => p.id !== id);
    state.lineup = state.lineup.map(x => x === id ? null : x);
    delete state.stats[id]; delete state.board[id]; Object.values(state.ratings).forEach(r => delete r[id]);
    state.errorEvents=(state.errorEvents||[]).filter(ev=>ev.playerId!==id);
    state.savedLineups=(state.savedLineups||[]).map(l=>({...l,lineup:l.lineup.map(x=>x===id?null:x)}));
    if (editId === id) editId = null;
    if (selectedRosterPlayer === id) selectedRosterPlayer = null;
    save(); renderRoster();
  }
});
$('#rosterList').addEventListener('keydown', e => {
  const row = e.target.closest('tr');
  if (!row || !editId) return;
  if (e.key === 'Enter' && e.target.tagName === 'INPUT'){ e.preventDefault(); saveEdit(editId, row); }
  if (e.key === 'Escape'){ editId = null; renderRoster(); }
});

/* ---------- Lineup ---------- */
// Slots are indexed 0-5 for positions 1-6. Court shows front row 4,3,2 and back row 5,6,1.
const ORDER = [3,2,1,4,5,0];
function renderLineup(){
  $('#lineupHint').textContent = state.players.length ? 'Pick a player for each position. Save named starting sixes so you can switch between formations.' : 'Add players on the Roster tab first.';
  const opts = id => '<option value="">Empty</option>' + state.players.map(p => `<option value="${p.id}" ${p.id===id?'selected':''}>${esc(p.num!=null?'#'+p.num+' ':'')}${esc(p.name)}</option>`).join('');
  $('#court').innerHTML = ORDER.map(i => `<div class="slot ${i===0?'server':''}"><b>Position ${i+1}</b><div class="ldot">${state.lineup[i] && player(state.lineup[i]) ? dotHTML(player(state.lineup[i])) : '<span class="circ none"></span>'}</div><select data-slot="${i}" aria-label="Position ${i+1}">${opts(state.lineup[i])}</select></div>`).join('');
  $('#rotNum').textContent = state.rot + 1;
  const select=$('#savedLineupSelect');
  select.innerHTML='<option value="">Current lineup (unsaved)</option>'+state.savedLineups.map(l=>`<option value="${esc(l.id)}" ${l.id===state.activeLineupId?'selected':''}>${esc(l.name)}</option>`).join('');
  $('#deleteLineup').disabled=!state.activeLineupId;
}
function renderRotations(){
  const labels = [1,2,3,4,5,6];
  const makeCourt = (target,mode) => {
    const lineup=state.lineup;
    target.innerHTML=ORDER.map(pos=>{
      const p=player(lineup[pos]);
      const role=mode==='receive' ? (pos===0||pos===4||pos===5?'PASS':'FRONT') : (pos===0?'SERVER':'READY');
      return `<div class="rotation-position ${pos===0?'server-position':''}"><small>POS ${pos+1}</small><strong>${p?esc(p.num!=null?'#'+p.num+' '+p.name:p.name):'Position '+(pos+1)}</strong><em>${role}</em></div>`;
    }).join('');
  };
  makeCourt($('#rotationPositionCourt'),'normal');
  makeCourt($('#rotationServeCourt'),'serve');
  makeCourt($('#rotationReceiveCourt'),'receive');
}
$('#savedLineupSelect').addEventListener('change',e=>{
  const saved=state.savedLineups.find(l=>l.id===e.target.value);
  if(!saved){state.activeLineupId=null;save();renderLineup();return;}
  state.lineup=[...saved.lineup];state.rot=0;state.activeLineupId=saved.id;
  save();renderLineup();renderRotations();renderMatch();$('#lineupMessage').textContent=`Loaded ${saved.name}.`;
});
$('#saveLineup').onclick=()=>{
  const name=$('#lineupName').value.trim();
  if(!name){$('#lineupMessage').textContent='Enter a name for this starting lineup.';$('#lineupName').focus();return;}
  if(state.lineup.filter(Boolean).length!==6 || new Set(state.lineup.filter(Boolean)).size!==6){$('#lineupMessage').textContent='Assign six different players before saving a starting lineup.';return;}
  const id='lineup-'+Date.now();
  state.savedLineups.push({id,name,lineup:[...state.lineup]});state.activeLineupId=id;
  save();renderLineup();$('#lineupName').value='';$('#lineupMessage').textContent=`Saved ${name}.`;
};
$('#deleteLineup').onclick=()=>{
  if(!state.activeLineupId)return;
  state.savedLineups=state.savedLineups.filter(l=>l.id!==state.activeLineupId);state.activeLineupId=null;
  save();renderLineup();$('#lineupMessage').textContent='Saved lineup deleted. Current court lineup was left unchanged.';
};
$('#rotationsToLineup').onclick=()=>showTab('lineup');
$('#court').addEventListener('change', e => {
  if (e.target.dataset.slot === undefined) return;
  const v = e.target.value || null;
  if (v) state.lineup = state.lineup.map(x => x === v ? null : x);
  state.lineup[+e.target.dataset.slot] = v;
  save(); renderLineup();renderRotations();renderMatch();
});
$('#rotate').onclick = () => {
  const o = state.lineup;
  state.lineup = [o[1],o[2],o[3],o[4],o[5],o[0]];
  state.rot = (state.rot + 1) % 6;
  save(); renderLineup();renderRotations();renderMatch();
};
$('#clearLineup').onclick = () => { state.lineup = [null,null,null,null,null,null]; state.rot = 0; state.activeLineupId=null; save(); renderLineup();renderRotations();renderMatch(); };

/* ---------- Match stats: action-first courtside entry ---------- */
const STAT_ACTIONS = [
  ['kill','KILL','Attack winner'],
  ['ace','ACE','Service winner'],
  ['block','BLOCK','Stuff or solo block'],
  ['dig','DIG','Defensive save'],
  ['assist','ASSIST','Set leading to a kill'],
  ['error','ERROR','Player error']
];
let selectedStatAction = null;
let selectedErrorCategory = null;
let selectedErrorType = null;
const ERROR_TYPES = {
  Kill:['Attack out','Attack into net','Hit blocked out','Illegal back-row attack'],
  Ace:['Serve out','Serve into net','Foot fault','Wrong server'],
  Dig:['Shanked pass','Dig out of bounds','Free-ball control error','Coverage error'],
  Block:['Net touch','Over-the-net fault','Block out','Blocking assignment error'],
  Assist:['Double contact','Lift / carry','Set out of bounds','Poor set location']
};
const getStat = (id,k) => (state.stats[id] && state.stats[id][k]) || 0;
function statPlayerLabel(p){ return `${p.num != null ? '#'+p.num+' ' : ''}${p.name}`; }
function renderErrorWorkflow(){
  const wrap=$('#errorWorkflow');
  wrap.hidden=selectedStatAction!=='error';
  if(selectedStatAction!=='error')return;
  $('#errorCategories').innerHTML=['Kill','Ace','Dig','Block','Assist'].map(c=>`<button type="button" class="error-choice ${selectedErrorCategory===c?'selected':''}" data-error-category="${c}">${c}</button>`).join('');
  $('#errorTypes').innerHTML=selectedErrorCategory ? ERROR_TYPES[selectedErrorCategory].map(t=>`<button type="button" class="error-choice ${selectedErrorType===t?'selected':''}" data-error-type="${esc(t)}">${esc(t)}</button>`).join('') : '<p class="empty">Choose a play category first.</p>';
}
function renderErrorSummary(){
  const rows=state.players.map(p=>{
    const events=(state.errorEvents||[]).filter(ev=>ev.playerId===p.id);
    const detail=events.length?events.map(ev=>`${ev.category}: ${ev.type}`).reduce((acc,x)=>{acc[x]=(acc[x]||0)+1;return acc;},{}):{};
    const text=Object.entries(detail).map(([label,n])=>`${label}${n>1?' ×'+n:''}`).join(' · ');
    return `<tr><td>${esc(statPlayerLabel(p))}</td><td>${events.length}</td><td>${text?esc(text):'<span class="empty">—</span>'}</td></tr>`;
  });
  $('#errorSummary').innerHTML=rows.length?`<div class="totals-scroll"><table><tr><th>Player</th><th>Errors</th><th>Error details</th></tr>${rows.join('')}</table></div>`:'<p class="empty">No players on the roster.</p>';
}
function renderStats(){
  const actionEl = $('#statActions');
  const playerEl = $('#statPlayers');
  if (!state.players.length){ actionEl.innerHTML='<p class="empty">Add players on the Roster tab before recording stats.</p>';playerEl.innerHTML='';$('#statPrompt').textContent='Your roster will appear here.';$('#statTotals').innerHTML='';$('#matchCourtRoster').innerHTML='';$('#matchBench').innerHTML='';renderErrorWorkflow();renderErrorSummary();return; }
  actionEl.innerHTML=STAT_ACTIONS.map(([key,label,help])=>`<button type="button" class="stat-action ${selectedStatAction===key?'selected':''}" data-stat-action="${key}" aria-pressed="${selectedStatAction===key}"><strong>${label}</strong><span>${help}</span></button>`).join('');
  const activeIds=state.lineup.filter(id=>id&&player(id));
  const onCourt=ORDER.map(pos=>({pos,id:state.lineup[pos]})).filter(x=>x.id&&player(x.id));
  $('#matchCourtRoster').innerHTML=onCourt.length?onCourt.map(({pos,id})=>{const p=player(id);return `<div class="match-court-player ${pos===0&&match.servingSide==='our'?'is-server':''}"><small>POS ${pos+1}${pos===0&&match.servingSide==='our'?' · SERVER':''}</small><strong>${esc(statPlayerLabel(p))}</strong></div>`;}).join(''):'<p class="empty">Choose a saved or current starting six in the Lineup tab.</p>';
  const bench=state.players.filter(p=>!activeIds.includes(p.id)).sort((a,b)=>(a.num??999)-(b.num??999));
  $('#matchBench').innerHTML=bench.length?`<span>BENCH</span> ${bench.map(p=>`<b>${esc(statPlayerLabel(p))}</b>`).join('')}`:'<span>BENCH</span> <b>—</b>';
  $('#subOut').innerHTML=onCourt.map(({pos,id})=>`<option value="${pos}">Pos ${pos+1} · ${esc(statPlayerLabel(player(id)))}</option>`).join('');
  $('#subIn').innerHTML=bench.map(p=>`<option value="${p.id}">${esc(statPlayerLabel(p))}</option>`).join('');
  const ordered=[];onCourt.forEach(({id})=>{const p=player(id);if(p&&!ordered.some(x=>x.id===id))ordered.push(p);});bench.forEach(p=>ordered.push(p));
  playerEl.innerHTML=ordered.map(p=>{
    const pos=state.lineup.indexOf(p.id);const total=STAT_KEYS.reduce((n,[k])=>n+getStat(p.id,k),0);
    const ready=selectedStatAction && (selectedStatAction!=='error'||(selectedErrorCategory&&selectedErrorType));
    return `<button type="button" class="stat-player ${pos>=0?'on-court-player':'bench-player'}" data-stat-player="${p.id}" ${ready?'':'disabled'}><span class="player-number">${p.num!=null?'#'+esc(p.num):'—'}</span><strong>${esc(p.name)}</strong><small>${pos>=0?'Position '+(pos+1):'Bench'} · ${total} recorded</small></button>`;
  }).join('');
  let prompt='Select an action above to begin.';
  if(selectedStatAction==='error')prompt=selectedErrorCategory?(selectedErrorType?`Now tap the player responsible for: ${selectedErrorType}.`:`Choose the specific ${selectedErrorCategory.toLowerCase()} error.`):'Choose the play category, then the specific error.';
  else if(selectedStatAction)prompt=`Now tap the player who recorded the ${STAT_ACTIONS.find(a=>a[0]===selectedStatAction)[1].toLowerCase()}.`;
  $('#statPrompt').textContent=prompt;
  const last=state.history[state.history.length-1];
  $('#lastStatEvent').textContent=last?`Last recorded: ${statPlayerLabel(player(last[0])||{name:'Unknown'})} · ${last[1]==='error'?(last[2]+' error · '+last[3]):(STAT_KEYS.find(k=>k[0]===last[1])?.[1]||'Stat')}`:'No stats recorded yet.';
  $('#statTotals').innerHTML='<div class="totals-scroll"><table><tr><th>Player</th>'+STAT_KEYS.map(k=>`<th>${k[1]}</th>`).join('')+'<th>Total</th></tr>'+state.players.map(p=>`<tr><td>${esc(statPlayerLabel(p))}</td>${STAT_KEYS.map(([k])=>`<td>${getStat(p.id,k)}</td>`).join('')}<td><strong>${STAT_KEYS.reduce((n,[k])=>n+getStat(p.id,k),0)}</strong></td></tr>`).join('')+'</table></div>';
  renderErrorWorkflow();renderErrorSummary();renderMatch();
}
$('#statActions').addEventListener('click',e=>{
  const b=e.target.closest('[data-stat-action]');if(!b)return;
  selectedStatAction=b.dataset.statAction;selectedErrorCategory=null;selectedErrorType=null;renderStats();
});
$('#errorCategories').addEventListener('click',e=>{
  const b=e.target.closest('[data-error-category]');if(!b)return;
  selectedErrorCategory=b.dataset.errorCategory;selectedErrorType=null;renderStats();
});
$('#errorTypes').addEventListener('click',e=>{
  const b=e.target.closest('[data-error-type]');if(!b)return;
  selectedErrorType=b.dataset.errorType;renderStats();
});
$('#statPlayers').addEventListener('click',e=>{
  const b=e.target.closest('[data-stat-player]');if(!b||!selectedStatAction)return;
  const id=b.dataset.statPlayer,key=selectedStatAction;
  (state.stats[id]=state.stats[id]||{})[key]=getStat(id,key)+1;
  if(key==='error'){
    state.errorEvents=state.errorEvents||[];
    state.errorEvents.push({playerId:id,category:selectedErrorCategory,type:selectedErrorType});
    state.history.push([id,'error',selectedErrorCategory,selectedErrorType]);
  }else state.history.push([id,key]);
  selectedStatAction=null;selectedErrorCategory=null;selectedErrorType=null;save();renderStats();
});
$('#undoStat').onclick=()=>{
  const last=state.history.pop();if(!last)return;
  if(state.stats[last[0]]&&state.stats[last[0]][last[1]]>0)state.stats[last[0]][last[1]]--;
  if(last[1]==='error'){
    let idx=-1;for(let i=(state.errorEvents||[]).length-1;i>=0;i--){const ev=state.errorEvents[i];if(ev.playerId===last[0]&&ev.category===last[2]&&ev.type===last[3]){idx=i;break;}}
    if(idx>=0)state.errorEvents.splice(idx,1);
  }
  selectedStatAction=null;selectedErrorCategory=null;selectedErrorType=null;save();renderStats();
};
let resetTimer=null;
function disarmReset(){clearTimeout(resetTimer);resetTimer=null;$('#resetStats').textContent='Reset stats';}
$('#resetStats').onclick=()=>{
  if(!resetTimer){$('#resetStats').textContent='Tap again to confirm';resetTimer=setTimeout(disarmReset,4000);return;}
  disarmReset();state.stats={};state.history=[];state.errorEvents=[];selectedStatAction=null;selectedErrorCategory=null;selectedErrorType=null;save();renderStats();
};

/* ---------- Drills ---------- */
const DRILLS = [
  ['Partner pass and set','Receiving','Beginner','2+','Partners stand 3 meters apart. One tosses, the other passes to a target, catches, and swaps. Focus on platform angle and moving to the ball.'],
  ['Serve and receive 6v6','Serving','Intermediate','12','One team serves, the other passes to a target at the net. Score a point for each pass that reaches the setter in the target zone.'],
  ['Target serving','Serving','Beginner','Any','Place cones or towels in zones 1, 5, and 6. Each player serves 10 balls and tracks how many hit a zone.'],
  ['Wall setting','Setting','Beginner','1','Set to a spot on the wall above head height. Do 20 clean contacts, then step back one stride and repeat.'],
  ['Hitting lines','Hitting','Intermediate','6+','Hitters line up at position 4. A coach or setter tosses, the hitter takes a full approach and swings to the open court.'],
  ['Block and cover','Blocking','Advanced','8','Middle and outside block a live hitter while back-row players cover tips and deflections. Rotate roles every 5 attacks.'],
  ['Pepper','Defense','Beginner','2-3','Pass, set, hit in a continuous rally with control. Keep the ball alive as long as you can.'],
  ['Queen of the court','Defense','Intermediate','9+','One side defends against a stream of attackers. Win a rally to stay on court, lose and rotate out.'],
  ['Transition footwork','Hitting','Advanced','6','From a block at the net, players backpedal off the net and take the approach on a free ball. Work on three-step and four-step timing.'],
  ['Serve receive triangle','Receiving','Intermediate','3','Three passers in a triangle receive serves from the opposite side. Call "mine" and communicate on every ball.'],
  ['Down Ball Hitting Drill','Hitting','Beginner','Any','Warm up your players’ hitting hands with this simple drill. Athletes position the ball in front of their hitting shoulder, then strike the ball against the floor using the entire area of their hitting hand.'],
  ['Toss Up Setting Drill','Setting','Beginner','Any','Train players on proper ball and body position while setting. Athletes place one foot slightly ahead of the other, then toss the ball above their heads and catch it with fingers spread.'],
  ['Fizzles Setting Drill','Setting','Beginner','Any','Help players get a feel for the ball in their hands with "fizzles." Players toss the ball above their heads, then set a low ball to themselves for three reps.'],
  ['Four Sets Drill','Setting','Beginner','Any','Work on low-to-high ball control with this basic setting drill. Players set a low ball to themselves for three reps, then finish with one high set.'],
  ['Low Catch Passing Drill','Receiving','Beginner','Any','Get players used to handling the ball in a low body position with this beginner passing drill. Athletes toss the ball high into the air, allow it to bounce once, then catch it just before it hits the floor a second time while in a low base.'],
  ['Volleyball Burpee Passing Drill','Receiving','Beginner','Any','A progression of the low catch passing drill that teaches players to move with the ball. After catching the ball in a low position, players tap it on the floor to the right, middle, and left of their bodies, then pop up to a standing position.'],
  ['Deliver and Pop Serve Drill','Serving','Beginner','Any','Get players comfortable with the overhand serve toss by teaching them to "deliver" the ball at the top of their reach, then drop the ball to the floor. Next, have them add a small toss at the delivery point, then contact the ball with a "pop" from their serving hand.'],
  ['10 to Kill Ball Control Drill','Ball Control','Intermediate','12','Practice ball control with this cooperative 6 vs. 6 drill that encourages both teams to work together. Once the ball has crossed the net 10 times, either side can attempt a kill to win a big point. The first team to score five big points wins!'],
  ['Popcorn Ball Control Drill','Ball Control','Beginner','Any','Get athletes comfortable with ball control using "long and strong" arms. Players bounce a volleyball from arm to arm using a single bounce, then progress to a double bounce.'],
  ['Big Kernel Little Kernel Ball Control Drill','Ball Control','Beginner','Any','In this variation on the popcorn drill, players practice control by bouncing a ball from arm to arm using a little bounce, big bounce pattern.'],
  ['Five-Second Rule Ball Control Drill','Ball Control','Intermediate','Any','Challenge your players with this variation on the popcorn drill that requires them to touch the floor on alternating high bounces.'],
  ['Muscle Memory Throws Drill','Hitting','Beginner','2','In this partner drill, players practice four muscle memory throws that help them develop proper hitting and serving technique.'],
  ['Serve Receive Wave Drill','Receiving','Intermediate','Any','Servers send balls across the net and opposing passers return the ball to a target player. After 10 good passes, servers and passers swap positions and the drill repeats for another 10 points.'],
  ['Flip Flop Passing Drill','Receiving','Beginner','3','Two players take turns tossing balls to a passer between them. After passing the ball to the first tosser, the passer rotates 180° to receive and return the ball to the second tosser.']
];
const SKILLS = ['Serving','Receiving','Setting','Hitting','Blocking','Defense','Ball Control'];
const DETAILS = {
  "Partner pass and set": "Partners start 3 meters apart. The tosser feeds an easy ball, the passer sends it to a target with a steady platform, then the partner sets it back. Swap roles every 10 reps. Coach the feet first: get behind the ball and stay low.",
  "Serve and receive 6v6": "Split into two teams of six. Servers rotate through the back row while the receiving team passes to the setter at the net. Play to a set number of good passes, such as 15. Coach target-zone awareness and clear communication on the seams.",
  "Target serving": "Place cones or towels in zones 1, 5, and 6 on the far side. Each player serves 10 balls and tracks how many land in a zone. Have players call their target before each serve and use the same routine every time.",
  "Wall setting": "Stand a stride from the wall and set to a spot above head height for 20 clean contacts. Step back one stride and repeat. Coach a stable base, hands shaped like a window above the forehead, and full leg and arm extension.",
  "Hitting lines": "Hitters line up at position 4 and take turns. A setter or coach tosses, and the hitter takes a full approach, jumps, and swings to the open court. Start with a three-step approach and watch the last two steps, the arm swing, and a balanced landing on two feet.",
  "Block and cover": "The middle and outside blockers face a live hitter while back-row players cover tips and deflections. Run 5 attacks per round, then rotate roles. Coach hands over the net, jumping after the hitter, and covering behind the block.",
  "Pepper": "Partners pass, set, and hit in a continuous controlled rally. The hit should be easy enough for the partner to dig. Count total contacts and try to beat the record. Coach quiet hands and keeping every ball playable.",
  "Queen of the court": "One side defends against a stream of attackers. Win a rally to stay on the court, lose and rotate out. Coach reading the hitter, staying low, and moving quickly into attack after a dig.",
  "Transition footwork": "Start at the net in a blocking posture. After the block, backpedal off the net, turn, and take the approach on a free ball from the setter. Coach opening up to the court on the way back and balanced timing into the three- or four-step approach.",
  "Serve receive triangle": "Three passers stand in a triangle across from a server. Passers call 'mine' on every serve and pass to a target. Coach seam communication, angled platforms, and a stable base before contact.",
  "Down Ball Hitting Drill": "Stand with the ball in front of your hitting shoulder, then strike it down to the floor with the whole palm of your hitting hand. Do 15 reps. Coach a high elbow, a quick wrist snap, and a full follow-through.",
  "Toss Up Setting Drill": "Take a stance with one foot slightly ahead of the other. Toss the ball above your forehead and catch it with your fingers spread in a window shape. Do 10 reps. Coach getting under the ball and bending the knees.",
  "Fizzles Setting Drill": "Toss the ball above your head, then set a low ball to yourself three times in a row. Coach soft hands, bent knees, and keeping the ball in the same spot above the forehead.",
  "Four Sets Drill": "Set a low ball to yourself three times, then finish with one high set. Repeat for 5 rounds. Coach even control on the low sets and extending the legs on the high one.",
  "Low Catch Passing Drill": "Toss the ball high, let it bounce once, then catch it just before the second bounce while in a low base with your arms out front. Coach staying low, quick feet, and watching the ball all the way into the hands.",
  "Volleyball Burpee Passing Drill": "After the low catch, tap the ball on the floor to your right, middle, and left, then pop up to a standing position. Move your feet to the ball each time. Coach moving with the ball and keeping a low base.",
  "Deliver and Pop Serve Drill": "First, hold the ball at the top of your reach and let it drop to the floor to practice the delivery. Next, add a small toss at that delivery point. Finally, contact the ball with a pop from your serving hand. Coach a consistent toss and contact out in front.",
  "10 to Kill Ball Control Drill": "Two teams of six keep the ball in play over the net with controlled contacts. After 10 crossings, either side may attack for a kill and a big point. First team to five big points wins. Coach controlled three-contact sequences and talking.",
  "Popcorn Ball Control Drill": "Bounce the ball from forearm to forearm with a single bounce, keeping your arms long and strong, then progress to a double bounce. Coach a flat platform and small, controlled bounces.",
  "Big Kernel Little Kernel Ball Control Drill": "Bounce the ball arm to arm with a little bounce, then a big bounce, and repeat the pattern. Coach arm angle and a steady platform for each size of bounce.",
  "Five-Second Rule Ball Control Drill": "Bounce the ball arm to arm and touch the floor on alternating high bounces. Coach getting back up quickly and regaining control of the ball.",
  "Muscle Memory Throws Drill": "Partners take turns with each of the four throws, copying the arm motion of a hit or serve. Switch after each throw. Coach elbow height and a full follow-through.",
  "Serve Receive Wave Drill": "Servers send balls across the net and the passers send each one to a target player. After 10 good passes, servers and passers swap and the drill starts again. Coach target accuracy and stable platforms.",
  "Flip Flop Passing Drill": "Two tossers stand opposite each other with a passer between them. The passer returns a pass to the first tosser, turns 180 degrees, then receives and returns a ball to the second tosser. Coach quick turns and resetting the platform."
};
let drillSkill = SKILLS[0], openDrill = null;
function ratingHTML(idx){
  if (!state.players.length) return '<p class="empty">Add players on the Roster tab to rate them.</p>';
  const r = state.ratings[DRILLS[idx][0]] || {};
  const sorted = [...state.players].sort((a,b) => (a.num??999)-(b.num??999));
  return sorted.map(p => `<div class="rate"><div class="rname">${esc(p.num != null ? '#'+p.num+' ' : '')}${esc(p.name)}</div><div class="scale" role="group" aria-label="Rating for ${esc(p.name)}">` +
    [1,2,3,4,5,6,7,8,9,10].map(n => `<button class="sc ${r[p.id]===n?'on':''}" data-rate="${idx}" data-p="${p.id}" data-n="${n}" aria-pressed="${r[p.id]===n}">${n}</button>`).join('') + '</div></div>').join('') +
    `<button class="btn alt" data-clearrate="${idx}">Clear ratings</button>`;
}
function renderDrills(){
  const q = $('#dSearch').value.toLowerCase();
  const list = DRILLS.filter(d => !q || (d[0]+d[4]).toLowerCase().includes(q));
  $('#drillPills').innerHTML = SKILLS.map(s => `<button class="pill" role="tab" data-s="${s}" aria-selected="${s===drillSkill}">${s}<small>${list.filter(d => d[1]===s).length}</small></button>`).join('');
  const g = list.filter(d => d[1] === drillSkill);
  $('#drillList').innerHTML = `<div class="group"><h2>${drillSkill}</h2>` + (g.length ? g.map(d => {
    const idx = DRILLS.indexOf(d), open = openDrill === idx;
    return `<div class="drill"><button class="dhead" data-open="${idx}" aria-expanded="${open}"><span class="dname">${esc(d[0])}</span><span class="tag">${esc(d[3])} players</span></button><p style="margin:8px 0 0">${esc(d[4])}</p>` +
      (open ? `<div class="dmore"><h4>How to run it</h4><p style="margin:0 0 14px">${esc(DETAILS[d[0]] || '')}</p><h4>Rate each player (1 to 10)</h4>${ratingHTML(idx)}</div>` : '') + '</div>';
  }).join('') : '<p class="empty">No drills in this skill match your search.</p>') + '</div>';
}
$('#drillList').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.open !== undefined){ openDrill = openDrill === +d.open ? null : +d.open; }
  else if (d.rate !== undefined){
    const name = DRILLS[+d.rate][0], r = (state.ratings[name] = state.ratings[name] || {});
    if (r[d.p] === +d.n) delete r[d.p]; else r[d.p] = +d.n;
    save();
  }
  else if (d.clearrate !== undefined){ delete state.ratings[DRILLS[+d.clearrate][0]]; save(); }
  else return;
  renderDrills();
});
$('#dSearch').addEventListener('input', renderDrills);
$('#drillPills').addEventListener('click', e => {
  const b = e.target.closest('.pill'); if (!b) return;
  drillSkill = b.dataset.s; renderDrills();
  $('#drillPills').querySelector('[aria-selected=true]').scrollIntoView({inline:'center', block:'nearest', behavior:'smooth'});
});

/* ---------- Whiteboard ---------- */
const POS_COLOR = {'Outside hitter':'#2563eb','Middle blocker':'#dc2626','Setter':'#facc15','Opposite':'#facc15','Libero':'#dc2626','Defensive specialist':'#0891b2'};
const dotHTML = p => `<span class="circ" style="background:${POS_COLOR[p.pos] || '#6b7280'};color:${POS_COLOR[p.pos] === '#facc15' ? '#111' : '#fff'}">${esc(p.num ?? p.name.slice(0,1))}</span><span class="lbl">${esc(p.name.split(' ')[0])}</span>`;
const cv = $('#cv'), ctx = cv.getContext('2d');
let penColor = '#f3f4f6', cur = null;
function drawCourt(){
  ctx.fillStyle = '#16181d'; ctx.fillRect(0,0,720,440);
  ctx.fillStyle = '#22252c'; ctx.fillRect(20,20,680,320);
  ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 2; ctx.strokeRect(20,20,680,320);
  ctx.beginPath(); ctx.moveTo(247,20); ctx.lineTo(247,340); ctx.moveTo(473,20); ctx.lineTo(473,340); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(360,12); ctx.lineTo(360,348); ctx.stroke();
  ctx.strokeStyle = '#333843'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(20,360); ctx.lineTo(700,360); ctx.stroke();
  ctx.fillStyle = '#9aa0aa'; ctx.font = '14px system-ui, sans-serif'; ctx.fillText('Bench', 20, 380);
}
function redraw(){
  drawCourt(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = 3;
  [...state.strokes, ...(cur ? [cur] : [])].forEach(st => {
    ctx.strokeStyle = st.c === '#111111' ? '#f3f4f6' : st.c; ctx.beginPath();
    st.pts.forEach((q,i) => i ? ctx.lineTo(q[0],q[1]) : ctx.moveTo(q[0],q[1]));
    if (st.pts.length === 1) ctx.lineTo(st.pts[0][0]+.1, st.pts[0][1]);
    ctx.stroke();
  });
}
function renderBoard(){
  redraw();
  const n = state.players.length;
  const sorted = [...state.players].sort((a,b) => (a.num??999)-(b.num??999));
  const step = Math.min(0.08, 0.9 / Math.max(n,1));
  $('#boardHint').textContent = n ? 'Drag a dot to move a player. Draw lines with your mouse or finger.' : 'Add players on the Roster tab to see them here.';
  $('#legend').innerHTML = POSITIONS.map(o => `<span class="lg"><i style="background:${POS_COLOR[o]}"></i>${o}</span>`).join('');
  $('#dots').innerHTML = sorted.map((p,i) => {
    const q = state.board[p.id] || {x: 0.05 + i*step, y: 0.91};
    return `<div class="dot" data-id="${p.id}" style="left:${q.x*100}%;top:${q.y*100}%">${dotHTML(p)}</div>`;
  }).join('');
}
let drag = null;
$('#dots').addEventListener('pointerdown', e => {
  const d = e.target.closest('.dot'); if (!d) return;
  d.setPointerCapture(e.pointerId); drag = {el:d, id:d.dataset.id, pos:null}; d.classList.add('drag'); e.preventDefault();
});
$('#dots').addEventListener('pointermove', e => {
  if (!drag) return;
  const r = $('#boardWrap').getBoundingClientRect();
  const x = Math.min(.97, Math.max(.03, (e.clientX-r.left)/r.width));
  const y = Math.min(.94, Math.max(.05, (e.clientY-r.top)/r.height));
  drag.el.style.left = x*100 + '%'; drag.el.style.top = y*100 + '%'; drag.pos = {x,y};
});
['pointerup','pointercancel'].forEach(ev => $('#dots').addEventListener(ev, () => {
  if (!drag) return;
  drag.el.classList.remove('drag');
  if (drag.pos){ state.board[drag.id] = drag.pos; save(); }
  drag = null;
}));
const cpos = e => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX-r.left)*720/r.width*10)/10, Math.round((e.clientY-r.top)*440/r.height*10)/10]; };
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); cur = {c:penColor, pts:[cpos(e)]}; redraw(); });
cv.addEventListener('pointermove', e => { if (cur){ cur.pts.push(cpos(e)); redraw(); } });
['pointerup','pointercancel'].forEach(ev => cv.addEventListener(ev, () => { if (cur){ state.strokes.push(cur); cur = null; save(); redraw(); } }));
const PENS = [['#f3f4f6','White'],['#fbbf24','Amber'],['#38bdf8','Sky']];
$('#boardTools').innerHTML = PENS.map(([c,n]) => `<button class="swatch" style="background:${c}" data-c="${c}" aria-label="${n} pen" aria-pressed="${c===penColor}"></button>`).join('') +
  '<button class="btn alt" id="undoStroke">Undo line</button><button class="btn alt" id="clearLines">Clear lines</button><button class="btn alt" id="resetDots">Reset dots</button><button class="btn alt" id="exportBoard">Export board</button>';
$('#boardTools').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.c){ penColor = t.dataset.c; document.querySelectorAll('.swatch').forEach(b => b.setAttribute('aria-pressed', b === t)); }
  if (t.id === 'undoStroke'){ state.strokes.pop(); save(); redraw(); }
  if (t.id === 'clearLines'){ state.strokes = []; save(); redraw(); }
  if (t.id === 'resetDots'){ state.board = {}; save(); renderBoard(); }
  if (t.id === 'exportBoard') exportWhiteboard();
});
function exportWhiteboard(){
  const out=document.createElement('canvas');out.width=720;out.height=440;
  const c=out.getContext('2d');c.drawImage(cv,0,0);
  const sorted=[...state.players].sort((a,b)=>(a.num??999)-(b.num??999));
  sorted.forEach((p,i)=>{
    const q=state.board[p.id]||{x:0.05+i*Math.min(0.08,0.9/Math.max(sorted.length,1)),y:0.91};
    const x=q.x*720,y=q.y*440,color=POS_COLOR[p.pos]||'#6b7280';
    c.beginPath();c.arc(x,y,19,0,Math.PI*2);c.fillStyle=color;c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke();
    c.fillStyle=color==='#facc15'?'#111':'#fff';c.font='600 15px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(String(p.num??p.name.slice(0,1)),x,y);
    c.fillStyle='#f3f4f6';c.font='11px system-ui';c.fillText(p.name.split(' ')[0],x,y+29);
  });
  const a=document.createElement('a');a.download='courtside-whiteboard.png';a.href=out.toDataURL('image/png');a.click();
}

/* ---------- Game-day, match centre, practice planner, season analytics ---------- */
state.match = state.match || {our:0,opp:0,set:1,ourSets:0,oppSets:0,results:[],history:[],opponent:'',date:'',format:5,servingSide:'our'};
state.match.servingSide=state.match.servingSide||'our';
state.match.history=state.match.history||[];
state.seasonMatches=state.seasonMatches||[];
state.practicePlans=state.practicePlans||[];
state.gameInfo=state.gameInfo||{opponent:'',date:'',location:''};
const match=state.match;
function matchTarget(){return match.set===Number(match.format)?15:25;}
function currentServer(){const p=player(state.lineup[0]);return p?statPlayerLabel(p):'Position 1 · no player assigned';}
function renderMatch(){
  $('#ourScore').textContent=match.our;$('#oppScore').textContent=match.opp;
  $('#oppTeamLabel').textContent=(match.opponent||'OPPONENT').toUpperCase();
  $('#statOpponent').value=match.opponent||'';$('#statOpponentTitle').textContent=`Courtside vs ${match.opponent||'Opponent'}`;
  $('#statMatchDate').value=match.date||'';$('#matchFormat').value=String(match.format||5);
  $('#setsScore').textContent=`${match.ourSets} – ${match.oppSets}`;
  $('#setStatus').textContent=`SET ${match.set} · FIRST TO ${matchTarget()}, WIN BY 2`;
  $('#setResults').innerHTML=match.results.map((r,i)=>`<span class="set-chip">Set ${i+1}: ${r.our}–${r.opp}</span>`).join('');
  const ourServing=match.servingSide==='our';
  $('#serverBanner').classList.toggle('opponent-serving',!ourServing);
  $('#serverName').textContent=ourServing?`COURTSIDE · ${currentServer()}`:`${(match.opponent||'OPPONENT').toUpperCase()} SERVING`;
  $('#serverPosition').textContent=ourServing?'POSITION 1 · NEXT SERVER':'OPPONENT SERVING';
  $('#firstServer').value=match.servingSide;
  $('#rotationStatus').textContent=`Rotation ${state.rot+1} · ${ourServing?'Position 1 serves':'Opponent serving'}`;
  $('#matchMessage').textContent=match.ourSets>=(match.format===3?2:3)?'Courtside won the match. Save the result to season history.':match.oppSets>=(match.format===3?2:3)?'Opponent won the match. Save the result to season history.':'';
}
function rotateTeam(){const o=state.lineup;state.lineup=[o[1],o[2],o[3],o[4],o[5],o[0]];state.rot=(state.rot+1)%6;}
function awardPoint(side){
  if(match.ourSets>=(match.format===3?2:3)||match.oppSets>=(match.format===3?2:3))return;
  const before={our:match.our,opp:match.opp,set:match.set,ourSets:match.ourSets,oppSets:match.oppSets,results:match.results.map(r=>({...r})),lineup:[...state.lineup],rot:state.rot,servingSide:match.servingSide};
  match.history.push({side,before});
  // Side-out: receiving team wins the rally, takes serve, and rotates once.
  if(side!==match.servingSide){
    if(side==='our')rotateTeam();
    match.servingSide=side;
  }
  match[side]++;
  const target=matchTarget();
  if(match[side]>=target&&Math.abs(match.our-match.opp)>=2){
    match.results.push({our:match.our,opp:match.opp});
    if(match.our>match.opp)match.ourSets++;else match.oppSets++;
    if(match.ourSets<(match.format===3?2:3)&&match.oppSets<(match.format===3?2:3)){
      match.set++;match.our=0;match.opp=0;
      // First serve alternates at the start of each new set.
      match.servingSide=match.servingSide==='our'?'opp':'our';
    }
  }
  save();renderMatch();renderStats();renderGameDay();
}
$('#ourPoint').onclick=()=>awardPoint('our');$('#oppPoint').onclick=()=>awardPoint('opp');
$('#firstServer').addEventListener('change',e=>{if(match.history.length){$('#matchMessage').textContent='First server can only be changed before the first point. Use Reset score to restart the match.';renderMatch();return;}match.servingSide=e.target.value;save();renderMatch();renderStats();});
$('#undoPoint').onclick=()=>{
  const last=match.history.pop();if(!last)return;
  if(typeof last==='string'){
    const side=last;
    if(match.results.length&&match.our===0&&match.opp===0){const r=match.results.pop();match.our=r.our;match.opp=r.opp;if(r.our>r.opp)match.ourSets--;else match.oppSets--;match.set=Math.max(1,match.set-1);}
    match[side]=Math.max(0,match[side]-1);
  }else{
    const b=last.before;Object.assign(match,{our:b.our,opp:b.opp,set:b.set,ourSets:b.ourSets,oppSets:b.oppSets,results:b.results,servingSide:b.servingSide});state.lineup=[...b.lineup];state.rot=b.rot;
  }
  save();renderMatch();renderStats();renderLineup();renderGameDay();
};
$('#resetMatch').onclick=()=>{if(!armReset('#resetMatch','Reset score'))return;Object.assign(match,{our:0,opp:0,set:1,ourSets:0,oppSets:0,results:[],history:[],servingSide:$('#firstServer').value||'our'});state.rot=0;if(state.activeLineupId){const saved=state.savedLineups.find(l=>l.id===state.activeLineupId);if(saved)state.lineup=[...saved.lineup];}save();renderMatch();renderStats();renderLineup();};
$('#statOpponent').addEventListener('input',e=>{match.opponent=e.target.value;save();$('#oppTeamLabel').textContent=(match.opponent||'OPPONENT').toUpperCase();$('#statOpponentTitle').textContent=`Courtside vs ${match.opponent||'Opponent'}`;$('#serverName').textContent=match.servingSide==='our'?`COURTSIDE · ${currentServer()}`:`${(match.opponent||'OPPONENT').toUpperCase()} SERVING`;});
$('#statMatchDate').addEventListener('change',e=>{match.date=e.target.value;save();});
$('#matchFormat').addEventListener('change',e=>{match.format=+e.target.value;save();renderMatch();});
$('#finishMatch').onclick=()=>{
  const setsToWin=match.format===3?2:3;
  if(Math.max(match.ourSets,match.oppSets)<setsToWin){$('#matchMessage').textContent='Finish the match before saving its season result.';return;}
  const won=match.ourSets>match.oppSets;
  const playerSummary=state.players.map(p=>({id:p.id,name:p.name,num:p.num,stats:{...(state.stats[p.id]||{})},errors:(state.errorEvents||[]).filter(ev=>ev.playerId===p.id).map(ev=>({...ev}))}));
  state.seasonMatches.push({id:'m'+Date.now(),opponent:match.opponent||'Opponent',date:match.date||new Date().toISOString().slice(0,10),ourSets:match.ourSets,oppSets:match.oppSets,results:[...match.results],winner:won?'Courtside':match.ourSets===match.oppSets?'Draw':'Opponent',playerSummary});
  save();$('#matchMessage').textContent='Match result and player error summary saved to season history.';renderAnalytics();
};
function renderGameDay(){
  $('#gameOpponent').value=state.gameInfo.opponent||'';$('#gameDate').value=state.gameInfo.date||'';$('#gameLocation').value=state.gameInfo.location||'';
  $('#gameSummary').innerHTML=[['Opponent',state.gameInfo.opponent||'Not set'],['Date',state.gameInfo.date||'Not set'],['Location',state.gameInfo.location||'Not set']].map(([k,v])=>`<div class="summary-item"><small>${k}</small><b>${esc(v)}</b></div>`).join('');
  $('#gameStartingSix').innerHTML=ORDER.map(slot=>{const p=player(state.lineup[slot]);return `<div class="starting-card"><span>Position ${slot+1}</span><b>${p?esc((p.num!=null?'#'+p.num+' ':'')+p.name):'Unassigned'}</b><span>${p?esc(p.pos):'No player selected'}</span></div>`;}).join('');
}
$('#saveGameInfo').onclick=()=>{state.gameInfo={opponent:$('#gameOpponent').value.trim(),date:$('#gameDate').value,location:$('#gameLocation').value.trim()};match.opponent=state.gameInfo.opponent;match.date=state.gameInfo.date;save();renderGameDay();renderMatch();};
$('#goStats').onclick=()=>showTab('stats');
function renderPractice(){
  $('#practiceDrills').innerHTML=DRILLS.map((d,i)=>`<label><input type="checkbox" value="${i}" ${practiceSelected.has(i)?'checked':''}> <span>${esc(d[0])}</span></label>`).join('');
  $('#savedPractice').innerHTML=state.practicePlans.length?state.practicePlans.slice().reverse().map(plan=>`<div class="practice-entry"><b>${esc(plan.date||'Date not set')} · ${esc(plan.focus)}</b><p class="empty">${plan.duration} minutes · ${plan.drills.length} drills</p><p>${esc(plan.drills.join(', '))}</p>${plan.notes?`<p>${esc(plan.notes)}</p>`:''}</div>`).join(''):'<p class="empty">No saved practices yet.</p>';
}
let practiceSelected=new Set();
$('#practiceDrills').addEventListener('change',e=>{if(e.target.type!=='checkbox')return;const i=+e.target.value;e.target.checked?practiceSelected.add(i):practiceSelected.delete(i);});
$('#savePractice').onclick=()=>{
  const duration=Math.max(15,Math.min(240,+$('#practiceDuration').value||90));
  state.practicePlans.push({date:$('#practiceDate').value, duration, focus:$('#practiceFocus').value, notes:$('#practiceNotes').value.trim(), drills:[...practiceSelected].sort((a,b)=>a-b).map(i=>DRILLS[i][0])});
  save();practiceSelected.clear();$('#practiceNotes').value='';$('#practiceMessage').textContent='Practice plan saved.';renderPractice();
};
$('#clearPractice').onclick=()=>{practiceSelected.clear();$('#practiceDrills').querySelectorAll('input').forEach(x=>x.checked=false);$('#practiceNotes').value='';$('#practiceMessage').textContent='Current selections cleared.';};
function matchCardHTML(m){
  const group = errs => { const g = {}; errs.forEach(e => { g[e.category] = g[e.category] || {}; g[e.category][e.type] = (g[e.category][e.type] || 0) + 1; }); return g; };
  const rows = (m.playerSummary || []).filter(p => p.errors && p.errors.length).sort((a,b) => b.errors.length - a.errors.length);
  const total = rows.reduce((n,p) => n + p.errors.length, 0);
  const res = m.winner === 'Courtside' ? 'Win' : m.winner === 'Draw' ? 'Draw' : 'Loss';
  const sets = (m.results || []).map(r => r.our + '–' + r.opp).join(', ');
  const body = rows.length
    ? '<table class="err-table"><tr><th>Player</th><th>Errors</th><th>Breakdown</th></tr>' + rows.map(p => {
        const g = group(p.errors);
        return '<tr><td>' + esc((p.num != null ? '#' + p.num + ' ' : '') + p.name) + '</td><td><b>' + p.errors.length + '</b></td><td>' +
          Object.keys(g).map(cat => '<div class="err-cat"><span class="err-label">' + esc(cat) + '</span>' +
            Object.entries(g[cat]).map(([t,n]) => '<span class="chip">' + esc(t) + (n > 1 ? ' ×' + n : '') + '</span>').join('') + '</div>').join('') + '</td></tr>';
      }).join('') + '</table>'
    : '<p class="empty">No errors recorded for this match.</p>';
  return '<details class="match-card"><summary><span class="mdate">' + esc(m.date) + '</span><span class="mopp">' + esc(m.opponent) + '</span><span class="mscore">' + m.ourSets + '–' + m.oppSets + '</span><span class="mres ' + res.toLowerCase() + '">' + res + '</span><span class="merr">' + total + (total === 1 ? ' error' : ' errors') + '</span></summary><div class="match-body"><p class="set-line"><b>Sets:</b> ' + esc(sets) + '</p>' + body + '</div></details>';
}
function renderAnalytics(){
  const matches=state.seasonMatches, wins=matches.filter(m=>m.winner==='Courtside').length, losses=matches.filter(m=>m.winner==='Opponent').length;
  const pointsFor=matches.reduce((n,m)=>n+m.results.reduce((a,r)=>a+r.our,0),0),pointsAgainst=matches.reduce((n,m)=>n+m.results.reduce((a,r)=>a+r.opp,0),0);
  $('#seasonOverview').innerHTML=[['Matches',matches.length],['Wins',wins],['Losses',losses],['Win rate',matches.length?Math.round(wins/matches.length*100)+'%':'—'],['Points for',pointsFor],['Points against',pointsAgainst]].map(([k,v])=>`<div class="metric"><small>${k}</small><strong>${v}</strong></div>`).join('');
  $('#seasonHistory').innerHTML=matches.length?matches.slice().reverse().map(matchCardHTML).join(''):'<p class="empty">Save a match result to start building your season history.</p>';
  $('#seasonPlayerStats').innerHTML=state.players.length?`<table><tr><th>Player</th>${STAT_KEYS.map(k=>`<th>${k[1]}</th>`).join('')}</tr>${state.players.map(p=>`<tr><td>${esc(p.name)}</td>${STAT_KEYS.map(([k])=>`<td>${seasonStat(p.id,k)}</td>`).join('')}</tr>`).join('')}</table>`:'<p class="empty">Add players to see season player totals.</p>';
}
/* ---------- Start ---------- */
renderRoster(); renderDrills(); showTab('roster');
renderMatch();

/* ---------- Added tools ---------- */
var wake = null;
async function keepAwake(on){
  try{
    if (on && 'wakeLock' in navigator && !wake){ wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    else if (!on && wake){ await wake.release(); wake = null; }
  }catch(e){}
}
const armTimers = {};
function armReset(sel, label){
  const b = $(sel);
  if (!armTimers[sel]){ b.textContent = 'Tap again to confirm'; armTimers[sel] = setTimeout(() => { armTimers[sel] = null; b.textContent = label; }, 4000); return false; }
  clearTimeout(armTimers[sel]); armTimers[sel] = null; b.textContent = label; return true;
}
$('#doSub').onclick = () => {
  const pos = $('#subOut').value, inId = $('#subIn').value, msg = $('#subMsg');
  if (pos === '' || !inId){ msg.textContent = 'Choose who comes out and who goes in.'; return; }
  const inP = player(inId), outP = player(state.lineup[+pos]);
  if (inP.pos === 'Libero' && [1,2,3].includes(+pos)){ msg.textContent = 'A libero can only replace a back-row player (positions 1, 5, or 6).'; return; }
  state.lineup[+pos] = inId; save(); renderStats(); renderLineup(); renderRotations();
  $('#subMsg').textContent = inP.name + ' in for ' + outP.name + '.';
};
$('#exportData').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'courtside-backup-' + new Date().toISOString().slice(0,10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('#dataMsg').textContent = 'Backup file saved to your downloads.';
};
$('#importBtn').onclick = () => $('#importData').click();
$('#importData').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try{
      const d = JSON.parse(r.result);
      if (!d || !Array.isArray(d.players)) throw new Error('bad');
      localStorage.setItem('courtside', JSON.stringify(d));
      $('#dataMsg').textContent = 'Data restored. Reloading…';
      setTimeout(() => location.reload(), 600);
    }catch(err){ $('#dataMsg').textContent = 'That file is not a Courtside backup.'; }
  };
  r.readAsText(f); e.target.value = '';
};
$('#printSheet').onclick = () => window.print();

/* ---------- Simulated season ---------- */
const SIM_OPPONENTS = ['Lincoln High','Westview','Riverside','North Ridge','Oak Park','Eastside','Hillcrest','Valley Prep','Summit','Central'];
const SIM_ROSTER = [['Maya Lopez',3,'Setter'],['Jordan Reed',7,'Outside hitter'],['Priya Shah',12,'Middle blocker'],['Taylor Brooks',9,'Opposite'],['Sam Nguyen',5,'Libero'],['Chloe Martin',14,'Outside hitter'],['Alex Rivera',11,'Middle blocker'],['Riley Kim',2,'Defensive specialist']];
const SIM_KEYS = ['kill','ace','block','dig','assist','error'];
const SIM_PROFILE = { // average per set, in SIM_KEYS order
  'Outside hitter':[3.2,.5,.4,2.2,.3,1.4], 'Middle blocker':[2.2,.3,1.2,.6,.1,.9], 'Setter':[.4,.6,.4,1.6,9,1],
  'Opposite':[3.4,.4,.7,1.1,.2,1.5], 'Libero':[0,.2,0,4.5,.5,.7], 'Defensive specialist':[.1,.5,0,3,.3,.8]
};
function seasonStat(id, k){
  return state.seasonMatches.reduce((n,m) => { const ps = (m.playerSummary||[]).find(x => x.id === id); return n + ((ps && ps.stats && ps.stats[k]) || 0); }, 0);
}
function simRng(seed){ return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function simSet(rnd, weWin, toWin){
  const close = rnd() < .25, lose = close ? toWin-1 : Math.floor(toWin * (.45 + .4*rnd()));
  const win = lose >= toWin-1 ? lose+2 : toWin;
  return weWin ? {our:win, opp:lose} : {our:lose, opp:win};
}
function simMatch(rnd, i, date){
  const results = []; let o = 0, q = 0;
  while (o < 3 && q < 3){ const we = rnd() < .68; results.push(simSet(rnd, we, o+q === 4 ? 15 : 25)); we ? o++ : q++; }
  const sets = results.length;
  const playerSummary = state.players.map(pl => {
    const prof = SIM_PROFILE[pl.pos] || SIM_PROFILE['Outside hitter'], stats = {};
    SIM_KEYS.forEach((k,n) => { stats[k] = Math.max(0, Math.round(prof[n] * sets * (.6 + .8*rnd()))); });
    const cats = pl.pos === 'Setter' ? ['Assist','Assist','Dig','Ace'] : (pl.pos === 'Libero' || pl.pos === 'Defensive specialist') ? ['Dig','Dig','Ace'] : pl.pos === 'Middle blocker' ? ['Block','Kill','Ace'] : ['Kill','Kill','Ace','Dig'];
    const errors = [];
    for (let n = 0; n < stats.error; n++){ const category = cats[Math.floor(rnd()*cats.length)], types = ERROR_TYPES[category]; errors.push({playerId:pl.id, category, type:types[Math.floor(rnd()*types.length)]}); }
    return {id:pl.id, name:pl.name, num:pl.num, stats, errors};
  });
  return {id:'sim'+i, opponent:SIM_OPPONENTS[i % SIM_OPPONENTS.length], date, ourSets:o, oppSets:q, results, winner:o > q ? 'Courtside' : 'Opponent', playerSummary, sim:true};
}
function clearSimData(){
  state.seasonMatches = state.seasonMatches.filter(m => !m.sim);
  state.practicePlans = state.practicePlans.filter(x => !x.sim);
  (state.simRatings || []).forEach(([name,id]) => { if (state.ratings[name]){ delete state.ratings[name][id]; if (!Object.keys(state.ratings[name]).length) delete state.ratings[name]; } });
  state.simRatings = [];
}
function refreshAll(){
  renderRoster(); renderLineup(); renderAnalytics(); renderPractice(); renderGameDay();
}
$('#loadSim').onclick = () => {
  const rnd = simRng(2026);
  clearSimData();
  if (!state.players.length) state.players = SIM_ROSTER.map(([name,num,pos],i) => ({id:'sim'+(i+1), name, num, pos}));
  if (!state.lineup.some(Boolean)){
    const used = new Set();
    ['Setter','Outside hitter','Middle blocker','Opposite','Middle blocker','Libero'].forEach((pos,slot) => {
      const p = state.players.find(x => x.pos === pos && !used.has(x.id)) || state.players.find(x => !used.has(x.id));
      if (p){ used.add(p.id); state.lineup[slot] = p.id; }
    });
  }
  for (let i = 0; i < 10; i++){
    const d = new Date(); d.setDate(d.getDate() - 7*(9-i));
    state.seasonMatches.push(simMatch(rnd, i, d.toISOString().slice(0,10)));
  }
  state.simRatings = state.simRatings || [];
  const picks = DRILLS.map(x => x[0]).sort(() => rnd() - .5).slice(0, 10);
  picks.forEach(name => state.players.forEach(p => {
    if (state.ratings[name] && state.ratings[name][p.id]) return;
    (state.ratings[name] = state.ratings[name] || {})[p.id] = 4 + Math.floor(rnd()*6);
    state.simRatings.push([name, p.id]);
  }));
  ['Serving','Hitting','Defense','Team systems'].forEach((focus,i) => {
    const d = new Date(); d.setDate(d.getDate() - 7*(3-i) - 2);
    state.practicePlans.push({date:d.toISOString().slice(0,10), duration:90, focus, notes:'', drills:picks.slice(i, i+3), sim:true});
  });
  save(); refreshAll();
  const w = state.seasonMatches.filter(m => m.sim && m.winner === 'Courtside').length;
  $('#simMsg').textContent = 'Loaded 10 simulated matches (' + w + ' wins, ' + (10-w) + ' losses), plus player stats, drill ratings, and 4 practices.';
};
$('#clearSim').onclick = () => {
  if (!armReset('#clearSim', 'Clear simulated season')) return;
  clearSimData(); save(); refreshAll();
  $('#simMsg').textContent = 'Simulated matches, ratings, and practices removed. Your roster was left as is.';
};
