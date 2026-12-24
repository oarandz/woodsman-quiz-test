import {endpoint,publicKey} from './settings.js';
import {plot} from './plot.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const main=$('main'), key='bfq26.test.', cache={};
const get=k=>{try{return localStorage.getItem(key+k)||''}catch{return cache[k]||''}};
const put=(k,v)=>{try{v?localStorage.setItem(key+k,v):localStorage.removeItem(key+k)}catch{cache[k]=v}};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=i=>'<svg aria-hidden="true" class="icon"><use href="./icons.svg#i'+i+'"/></svg>';
const logo='<img class="logo" alt="The Woodsman’s Big Fat Quiz of the Year 2026" width="880" height="391" src="./logo.webp">';
const pad=n=>String(n).padStart(2,'0');
const groups=[
 ['m','Music','Music2','Five questions on the year in music.'],
 ['t','Music Medley','Headphones','Name each song and artist. Jump to any track to hear it again.'],
 ['f','Film','Film','From the BAFTAs to the big screen.'],
 ['s','Sport','Medal','The sporting moments of 2026.'],
 ['i','Internet','Globe2','Viral stories, searches and internet culture.'],
 ['n','Sporting Closest To','Target','Give a whole number. The three closest distances score 3, 2 and 1 points. Ties share the same points.']
];
const errors={invite:'This invite isn’t valid. Open the full link from your host.',details:'Start your name with a letter or number and enter a four-digit PIN.',credentials:'That name and PIN don’t match. Check both and try again.',taken:'That name is taken. Sign in or choose another.',rate:'Too many attempts. Wait ten minutes before trying again.',full:'This test group is full.',closed:'The quiz is closed. Sign in for results.',session:'Please sign in again.',invalid:'Check your answer and try again.'};
const source=new URLSearchParams(location.hash.slice(1)).get('join');
let invite=source||get('invite'), token=get('session'), data, view='home', group=0, index=0;
let closed=false, cutoff=Date.parse('2026-12-24T18:00:00Z'), offset=0, verified=false;
let changes=0,saveTimer, retry, busy, refreshBusy, pending={}, cleanup=()=>{}, toastTimer;
function alertUser(msg){const t=$('.toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,6000)}
$('#help').onclick=()=>$('#rules').showModal();
$('#dismiss').onclick=()=>$('#rules').close();
$('#rules').onclick=e=>{if(e.target===$('#rules') && e.clientX<e.target.getBoundingClientRect().left)e.target.close()};
async function api(op,fields={},keepalive=false){
 const body=JSON.stringify({req:{op,showVersion:3,...(op==='join'||op==='login'||op==='check'?{invite}:{token}),...fields}});
 const r=await fetch(endpoint,{method:'POST',headers:{apikey:publicKey,'Content-Type':'application/json'},body,keepalive,signal:AbortSignal.timeout(15500)});
 if(!r.ok) throw Error('Could not reach the quiz. Check your connection and try again.');
 const a=await r.json();
 if(a.error)throw Object.assign(Error(errors[a.error]||'The quiz is unavailable. Try again shortly.'),{code:a.error});
 if(a.now)offset=Date.parse(a.now)-Date.now();
 if(a.cutoff)cutoff=Date.parse(a.cutoff);
 return a
}
const remaining=()=>Math.max(0,Math.ceil((cutoff-offset-Date.now())/1000));
const when=()=>'<div class="clock">'+icon(closed?'Trophy':'Clock3')+'<span>'+(closed?'Results are in':'Answers at 6pm <small>UK</small>')+'</span>'+(closed?'':'<time></time>')+'</div>';
function tick(){
 const s=remaining(), el=$('time');
 if(el)el.textContent=pad(Math.floor(s/3600))+':'+pad(Math.floor(s/60)%60)+':'+pad(s%60);
 if(!closed && verified && !s && !refreshBusy)refresh(true);
}
setInterval(tick,1000);
function frame(html,focus=false){
 cleanup();cleanup=()=>{};main.innerHTML=html;
 $('#exit').hidden=!data;
 if(data)$('#exit').innerHTML=icon('LogOut')+'<span>Sign out</span>';
 tick();if(focus){window.scrollTo(0,0);main.focus({preventScroll:true})}
}
function hero(content){
 frame('<section class="lobby"><div class="art"><div class="mark">'+logo+'<span class="stamp">TEST</span></div><div class="stats">6 rounds <b>★</b> 60 questions <b>★</b> 85 points</div>'+when()+'</div><section class="panel entry">'+content+'</section></section>');
}
function gate(msg='Open the private link from your host to play.'){
 hero('<div class="eyebrow">'+icon('LockKeyhole')+' Private test</div><h1>Invite only</h1><p>'+esc(msg)+'</p><form id="inviteform"><label for="ticket">Your invite link</label><input id="ticket" type="text" required placeholder="Paste your full link" autocomplete="off"><button class="primary wide">Open quiz</button></form>');
 $('#inviteform').onsubmit=e=>{e.preventDefault();let t=$('#ticket').value.trim();invite=t.includes('#')?new URLSearchParams(t.split('#')[1]).get('join'):t;start()}
}
function auth(login=closed||!!get('lastPlayer'),notice=''){
 const back=login||closed;
 hero('<div class="eyebrow"><i></i> '+(closed?'Test results':'Test edition')+'</div><h1>'+(closed?'See the results':back?'Welcome back':'Join the quiz')+'</h1>'+
 '<p>'+(back?'Use the name and PIN you picked for this test.':'Use a nickname and a PIN just for this quiz. Your name, answers and score will be shared with the group at 6pm.')+'</p>'+
 '<form id="auth"><label for="name">Player name</label><div class="field">'+icon('UserRound')+'<input id="name" required maxlength="24" autocomplete="username" placeholder="Enter your name" value="'+esc(back?get('lastPlayer'):'')+'"></div>'+
 '<label for="pin">'+(back?'Your':'Create a')+' 4-digit PIN</label><div class="field">'+icon('KeyRound')+'<input id="pin" type="password" required pattern="[0-9]{4}" maxlength="4" inputmode="numeric" autocomplete="'+(back?'current-password':'new-password')+'" placeholder="••••"><button type="button" id="peek" class="plain" aria-label="Show PIN">'+icon('Eye')+'</button></div>'+
 '<div class="msg" role="alert">'+esc(notice)+'</div><button class="primary wide" type="submit">'+icon(back?'LogIn':'Play')+(back?'Sign in':'Start playing')+'</button></form>'+
 (closed?'<p class="fine">Entries closed at 6pm on 24 December.</p>':'<div class="switch">'+(back?'New player?':'Already playing?')+' <button class="link" id="toggle">'+(back?'Join the quiz':'Sign in')+'</button></div>'));
 if($('#toggle'))$('#toggle').onclick=()=>auth(!back);
 $('#peek').onclick=()=>{const p=$('#pin');let v=p.type==='password';p.type=v?'text':'password';$('#peek').innerHTML=icon(v?'EyeOff':'Eye');$('#peek').setAttribute('aria-label',v?'Hide PIN':'Show PIN')};
 $('#pin').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'');
 $('#auth').onsubmit=async e=>{
 e.preventDefault();let button=$('#auth [type=submit]');button.disabled=true;$('.msg').textContent='';
 try{const d=await api(back?'login':'join',{name:$('#name').value.trim(),pin:$('#pin').value});open(d)}
 catch(err){if(err.code==='closed'){closed=true;auth(true,err.message)}else if($('.msg'))$('.msg').textContent=err.message;button.disabled=false}
 }
}
function open(d){
 data=d;token=d.token;put('session',token);put('lastPlayer',data.name);closed=d.closed;verified=true;view=closed?'results':'home';render();
}
async function start(){
 try{
 if(token){try{const d=await api('state');if(source&&source===get('invite'))invite=source;open(d);return}catch(e){if(e.code!=='session')throw e;token='';put('session','')}}
 if(!invite)return gate();
 const d=await api('check');verified=true;closed=d.closed;put('invite',invite);auth()
 }catch(e){if(e.code==='invite')gate(e.message);else{hero('<h1>Connection lost</h1><p>Check your connection to open the quiz.</p><button class="primary wide" id="retry">Try again</button>');$('#retry').onclick=start}}
}
async function refresh(now=false){
 if(refreshBusy||closed||!verified||(!now&&(!data||busy||Object.keys(pending).length)))return;
 refreshBusy=true;let delay=0;
 try{
 const revision=changes,old=token;const d=await api(data?'state':'check');if(token!==old||closed)return;
 if(d.closed){if(Object.keys(pending).some(k=>JSON.stringify(pending[k])!==JSON.stringify(d.answers?.[k])))alertUser("Time’s up. Some last edits didn’t reach the quiz before 6pm.");closed=true;clearTimeout(saveTimer);clearTimeout(retry);pending={};if(data){open(d)}else auth(true);return}
 if(data&&revision===changes&&!busy&&!Object.keys(pending).length){
 data.answers=d.answers;progress();
 if(view==='play')$$('[data-field]').forEach(el=>{if(document.activeElement!==el)el.value=fieldValue(el)});
 }
 }catch(e){if(e.code==='session')expire();else if(now){delay=4500;alertUser('Checking results… reconnecting to the quiz.')}}
 finally{if(delay)setTimeout(()=>refreshBusy=false,delay);else refreshBusy=false}
}
setInterval(()=>refresh(),45000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else refresh()});
window.addEventListener('online',()=>{flush();refresh()});
window.addEventListener('pagehide',()=>flush());
window.addEventListener('beforeunload',e=>{if(Object.keys(pending).length&&!closed){e.preventDefault();e.returnValue=true}});
function expire(){
 revokeAudio();put('session','');token='';data=null;pending={};verified=false;clearTimeout(saveTimer);clearTimeout(retry);start()
}
$('#exit').onclick=async()=>{
 await flush();if(Object.keys(pending).length){alertUser('Still saving. Please retry when connected.');return}
 try{await api('logout')}catch{alertUser('Signed out on this device.')}put('lastPlayer','');expire()
}
function status(text='Saved',bad=false){
 const s=$('#save');if(s){s.innerHTML=icon(bad?'RefreshCw':text==='Saved'?'CheckCheck':'Save')+text;s.classList.toggle('bad',bad);s.disabled=!bad}
}
async function flush(){
 clearTimeout(saveTimer);clearTimeout(retry);
 if(!data||closed)return;
 if(busy){await busy;if(!busy&&Object.keys(pending).length&&!retry)await flush();return}
 if(!Object.keys(pending).length)return;
 const patch={...pending}; const old=token;
 status('Saving…');
 busy=(async()=>{
 try{await api('save',{answers:patch},true);if(token!==old)return;
 for(const id in patch)if(patch[id]===pending[id])delete pending[id];
 retry=null;
 if(Object.keys(pending).length)saveTimer=setTimeout(flush,60);else status()
 }catch(e){if(token!==old)return;if(e.code==='closed'){refresh(true);return}
 if(e.code==='session'){expire();return}status('Retry save',true);retry=setTimeout(flush,4500)}
 finally{busy=null}
 })();
 await busy
}
const list=(g=group)=>data.questions.filter(q=>q.id.startsWith(groups[g][0]));
const done=q=>data.answers[q.id]?.length&&data.answers[q.id].every(s=>s.trim());
const count=qs=>qs.filter(done).length;
const mine=()=>data.players.find(p=>p.name===data.name);
const fieldValue=el=>data.answers[el.dataset.id]?.[Number(el.dataset.field)]||'';
function progress(){
 if(!data||closed)return;
 const n=count(data.questions);
 $$('[data-count]').forEach(e=>e.textContent=n+' / 60');
 $$('[data-progress]').forEach(e=>e.style.width=n/60*100+'%');
 $$('[data-group]').forEach(el=>{const qs=list(+el.dataset.group);el.textContent=count(qs)+' / '+qs.length});
 $$('[data-num]').forEach(el=>{const q=list()[+el.dataset.num];el.classList.toggle('answered',!!done(q));el.setAttribute('aria-label','Question '+el.textContent+(done(q)?', answered':', unanswered'))})
}
function go(where,g=group,i=0){
 flush();view=where;group=g;index=i;render()
}
function mast(){
 return '<div class="mast"><button class="brandbtn" data-action="hub" aria-label="All rounds">'+logo+'</button><div class="account"><b>'+esc(data.name)+'</b>'+when()+'</div></div>'
}
function dashboard(){
 return '<section class="intro"><div><div class="eyebrow">TEST · 24 December 2026</div><h1>'+(closed?'Answer rounds':'Choose a round')+'</h1></div>'+
 (closed?'<button class="primary" data-action="results">'+icon('Trophy')+'Group scores</button>':'<div class="progress"><div>Answered <strong data-count></strong></div><div class="meter"><i data-progress></i></div></div>')+'</section>'+
 '<div class="grid">'+groups.map(([code,name,ic,desc],g)=>{
 const qs=list(g), score=closed?qs.reduce((s,q)=>s+mine().points[q.id],0):0;
 return '<button class="round panel" data-round="'+g+'"><div class="spread"><span class="eyebrow">Round '+pad(g+1)+'</span>'+icon(ic)+'</div><h2>'+name+'</h2><div class="spread"><span '+(closed?'':'data-group="'+g+'"')+'>'+(closed?score+' pts':'')+'</span><span>'+(closed?'Answers':count(qs)===qs.length?'Review':count(qs)?'Continue':'Play')+' '+icon(closed?'ListOrdered':'CirclePlay')+'</span></div></button>'
 }).join('')+'</div>'+
 (closed?'':'<p class="note">You can skip questions, switch rounds and change answers until 6pm.</p>')
}
function results(){
 const players=data.players,top=players[0].score;
 return '<section class="intro"><div><div class="eyebrow">TEST · Final standings</div><h1>Group scores</h1></div>'+
 '<button class="primary" data-round="5">'+icon('Target')+'Closest To reveal</button></section>'+
 '<section class="panel board">'+players.map((p,i)=>{
 const position=players.findIndex(a=>a.score===p.score)+1;
 return '<div class="rank '+(p.score===top?'winner ':'')+(p.name===data.name?'self':'')+'"><span>'+ (position===1?icon('Crown'):position)+'</span><b>'+esc(p.name)+(p.name===data.name?' <small>You</small>':'')+'</b><strong>'+p.score+' <small>/ 85</small></strong></div>'
 }).join('')+'</section><div class="centre"><button class="secondary" data-action="hub">'+icon('ListOrdered')+'All answers by round</button></div>'
}
function fields(q){
 const t=q.id[0]==='t',n=q.id[0]==='n';
 return (t?['Song title','Artist']:[n?'Your guess':'Your answer']).map((label,j)=>'<div class="answer"><label for="in'+j+'">'+label+'</label><input id="in'+j+'" autocomplete="off" '+(n?'inputmode="numeric" pattern="[0-9]*" maxlength="9" placeholder="Enter a whole number"':'maxlength="140" placeholder="'+(t?label:'Type your answer')+'"')+' data-field="'+j+'" data-id="'+q.id+'" value="'+esc(data.answers[q.id]?.[j])+'"></div>').join('')
}
function review(q){
 return '<div class="correct"><span class="eyebrow">Correct answer</span><h2>'+q.key.map(esc).join(' · ')+'</h2>'+(q.fact?'<p>'+esc(q.fact)+'</p>':'')+'</div><h3>Group answers</h3>'+
 data.players.map(p=>'<div class="response '+(p.name===data.name?'self':'')+'"><b>'+esc(p.name)+'</b><span>'+Array.from(q.key,(_,j)=>esc(p.answers[q.id]?.[j]?.trim())||'—').join(' · ')+'</span><strong>+'+p.points[q.id]+'</strong></div>').join('')
}
function playing(){
 const qs=list(),q=qs[index], [code,title,ic,desc]=groups[group], t=code==='t', n=code==='n', last=index===qs.length-1;
 return '<section class="sheet panel"><div class="spread top"><button class="plain" data-action="hub">'+icon('Menu')+' All rounds</button><span class="eyebrow">TEST · Round '+pad(group+1)+'</span></div>'+
 '<h1>'+icon(ic)+title+'</h1>'+
 (closed?'':'<p class="sub">'+desc+'</p>')+
 (t?'<div id="player"><div class="bfq-record"><div class="bfq-disc"></div><div class="bfq-hub"><span class="bfq-song-number">'+pad(index+1)+'</span></div></div><div class="deck"><div class="spread"><strong id="playing">Track '+(index+1)+' of 15</strong><span id="elapsed">Loading…</span></div><div class="controls"><button id="pause" aria-label="Play" disabled>'+icon('Play')+'</button><input type="range" aria-label="Seek audio" id="seek" step=".01" min="0" max="180" value="0" disabled><button class="plain" id="again" aria-label="Replay track">'+icon('RotateCcw')+'</button></div><button hidden id="follow"></button></div></div>':'')+
 '<div class="numbers" aria-label="Question selector">'+qs.map((qq,i)=>'<button class="'+(i===index?'current':'')+'" '+(i===index?'aria-current="step"':'')+' data-num="'+i+'">'+(i+1)+'</button>').join('')+'</div>'+
 '<div class="question"><span class="eyebrow jq">'+(t?'Track':'Question')+' '+pad(index+1)+' / '+pad(qs.length)+'</span>'+
 (t?'':'<h2>'+esc(q.q)+'</h2>')+
 (closed?(n?'<div id="numberline"></div><p class="fine">Source · '+esc(q.source)+'</p>':review(q)):'<div class="fields">'+fields(q)+'</div>')+'</div>'+
 '<div class="actions"><button class="secondary" data-action="prev" '+(!index?'disabled':'')+'>Previous</button>'+
 (!closed?'<button class="plain skip" data-action="skip" '+(last?'hidden':'')+'>Skip</button>':'')+
 '<button class="primary" data-action="next">'+(last?(closed?'All rounds':'Finish round'):closed?'Next':'Save & next')+'</button></div></section>'
}
const urlStore=new Map();
async function mediaUrl(id){
 if(urlStore.has(id))return urlStore.get(id);
 const k=id==='mix'?data.mix:data.extra;
 const job=(async()=>{
 const r=await fetch('./sound/'+id+'.bin');
 if(!r.ok)throw Error('Couldn’t load this clip.');
 const v=new Uint8Array(await r.arrayBuffer());
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(k),c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt']);
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:v.subarray(0,12)},key,v.subarray(12));
 return URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}))})();
 urlStore.set(id,job);try{return await job}catch(e){urlStore.delete(id);throw e}
}
function revokeAudio(){for(const job of urlStore.values())job.then(url=>URL.revokeObjectURL(url)).catch(()=>{});urlStore.clear()}
const format=t=>Math.floor(t/60)+':'+pad(Math.floor(t%60));
function bindAudio(){
 if(!$('#player')&&!$('#numberline'))return;
 const qs=list(),q=qs[index];
 let active=true,ready=false;
 const player=new Audio();player.preload='auto';
 const stop=()=>player.pause();
 cleanup=()=>{active=false;stop();player.removeAttribute('src');player.load()};
 if($('#numberline')){
 mediaUrl('reveal').then(src=>{if(active){player.src=src;ready=true}}).catch(()=>{});
 const dispose=plot($('#numberline'),{me:data.name,actual:Number(q.key[0]),entries:data.players.filter(p=>p.answers[q.id]?.[0]).map(p=>({name:p.name,guess:Number(p.answers[q.id][0]),points:p.points[q.id]})),unit:['punches','caps','days','world ranking','matches'][index],
 playSound:()=>{if(ready){player.currentTime=0;return player.play().catch(()=>{})}},stopSound:stop});
 const prior=cleanup;cleanup=()=>{dispose();prior()};return
 }
 let cursor=index;
 const play=$('#pause'),progress=$('#seek'),elapsed=$('#elapsed');
 const jump=()=>{if(ready){player.currentTime=closed?0:qs[index].cue;update()}};
 const update=()=>{
 if(!active)return;
 const t=player.currentTime;
 elapsed.textContent=format(t)+' / '+format(player.duration||0);
 cursor=closed?index:Math.max(0,qs.findLastIndex(v=>v.cue<=t+.01));
 $('.bfq-song-number').textContent=pad(cursor+1);
 progress.value=t;
 const on=!player.paused&&!player.ended;
 const follow=$('#follow');follow.hidden=closed||cursor===index;follow.textContent='Answer track '+(cursor+1)+' instead';
 $('#playing').textContent=(closed?'Answer clip ':on?'Playing track ':'Track ')+(cursor+1)+' of 15';
 $('.bfq-disc').classList.toggle('spinning',on);
 play.setAttribute('aria-label',on?'Pause':'Play');play.innerHTML=icon(on?'Pause':'Play');
 $$('[data-num]').forEach((b,i)=>b.classList.toggle('audible',i===cursor&&on))
 };
 const startPlayback=()=>player.play().catch(()=>{if(active)alertUser('Press play to start the audio.')});
 play.onclick=()=>{if(!ready){load();return}if(player.paused){if(player.ended)jump();startPlayback()}else stop()};
 $('#again').onclick=()=>{if(ready){jump();startPlayback()}};
 progress.oninput=()=>{player.currentTime=Number(progress.value);update()};
 player.onloadedmetadata=()=>{if(!active)return;ready=true;progress.max=player.duration;play.disabled=progress.disabled=false;jump()};
 player.ontimeupdate=player.onplay=player.onpause=player.onseeked=update;
 player.onerror=()=>{if(active){ready=false;elapsed.textContent='Tap to retry';play.innerHTML=icon('RefreshCw');play.disabled=false}};
 function load(){play.disabled=true;elapsed.textContent='Loading…';mediaUrl(closed?q.id:'mix').then(s=>{if(active){player.src=s;player.load()}}).catch(()=>player.onerror())}
 load();
 if(!closed){
 const change=(i,seek=true)=>{
 flush();index=i;
 $('.fields').innerHTML=fields(qs[i]);$('.jq').textContent='Track '+pad(i+1)+' / 15';
 $$('[data-num]').forEach((b,j)=>{b.classList.toggle('current',j===i);if(j===i)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
 $('[data-action=prev]').disabled=!i;
 $('[data-action=next]').textContent=i===14?'Finish round':'Save & next';
 $('.skip').hidden=i===14;
 if(ready&&seek){jump();startPlayback()}else update()
 };
 $('#follow').onclick=()=>change(cursor,false);
 $$('[data-num]').forEach(b=>b.onclick=()=>change(+b.dataset.num));
 $('[data-action=prev]').onclick=()=>change(index-1);
 for(const b of $$('[data-action=next], [data-action=skip]'))b.onclick=()=>index===14?go('home'):change(index+1);
 }
}
// Load the separate answer show only after the server confirms the lock.
function showResults(){
 frame('<div class="show-root"><p class="pending">Opening the answer show…</p></div>',true);
 const root=$('.show-root'),snapshot=data;
 let cancelled=false;
 cleanup=()=>{cancelled=true};
 import('./show.js?v=3').then(({mountShow})=>{
   if(cancelled||snapshot!==data)return;
   cleanup=mountShow(root,{data:snapshot,groups,esc,icon,logo,mediaUrl,get,put});
 }).catch(()=>{
   if(cancelled||snapshot!==data)return;
   frame('<div class="pending"><h1>Answers locked</h1><p>The show couldn’t load. Your saved answers are safe.</p><button class="primary" id="restartShow">Reload the show</button></div>');
   $('#restartShow').onclick=()=>location.reload()
 })
}
function render(){
 if(closed)return showResults();
 frame(mast()+(view==='home'?dashboard():view==='results'?results():playing())+
 (!closed?'<div class="foot"><span>'+icon('LockKeyhole')+' Edits close at 6pm UK</span><button id="save" class="plain" aria-live="polite" disabled></button></div>':'<div class="foot"><span>TEST · Answers locked</span><button class="plain" data-action="results">'+icon('Trophy')+' Group scores</button></div>'),true);
 if(!closed){progress();status(Object.keys(pending).length?'Saving…':'Saved');$('#save').onclick=()=>flush()}
 $$('[data-round]').forEach(el=>el.onclick=()=>{let g=+el.dataset.round;go('play',g,closed?0:Math.max(0,list(g).findIndex(q=>!done(q))))});
 $$('[data-action]').forEach(el=>el.onclick=()=>{
 switch(el.dataset.action){
 case 'results':return go('results');
 case 'hub':return go('home');
 case 'prev':return go('play',group,Math.max(0,index-1));
 default:return index+1<list().length?go('play',group,index+1):go('home')
 }
 });
 $$('[data-num]').forEach(b=>b.onclick=()=>go('play',group,+b.dataset.num));
 if(view==='play')bindAudio()
}
main.addEventListener('input',e=>{
 const el=e.target;if(!el.dataset.id||!data||closed)return;
 const id=el.dataset.id;
 if(id.startsWith('n'))el.value=el.value.replace(/[^0-9]/g,'').slice(0,9);
 const ans=id.startsWith('t')?['','']:[''];
 for(const f of $$('[data-field]'))ans[+f.dataset.field]=f.value;
 changes++;pending[id]=data.answers[id]=ans;progress();status('Saving…');
 clearTimeout(saveTimer);saveTimer=setTimeout(flush,remaining()<5?0:350);
});
main.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.id){e.preventDefault();let next=e.target.dataset.field==='0'&&$('[data-field="1"]');if(next)next.focus();else $('[data-action=next]').click()}});
start();

