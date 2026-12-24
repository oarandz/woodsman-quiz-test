import {plot} from './show-plot.js';

// Scores always come from the quiz. No answer matching or editing happens in the show.
export function mountShow(root,{data,groups,esc,icon,logo,mediaUrl,get,put}){
 const pad=n=>String(n).padStart(2,'0');
 const $=sel=>root.querySelector(sel);
 const byName=(a,b)=>a.name.localeCompare(b.name,'en-GB',{numeric:true,sensitivity:'base'})||a.name.localeCompare(b.name,'en-GB');
 // The incoming players are in finishing order. Never use that order for a reveal.
 const players=[...data.players].sort(byName);
 const rounds=groups.map(([code,name,symbol])=>({code,name,symbol,qs:data.questions.filter(q=>q.id.startsWith(code))})).filter(r=>r.qs.length);
 const pts=(p,q)=>Number(p.points[q.id]??0);
 const sum=(p,qs)=>qs.reduce((total,q)=>total+pts(p,q),0);
 const all=rounds.flatMap(r=>r.qs);
 const max=all.reduce((total,q)=>total+({t:2,n:3}[q.id[0]]||1),0);
 const steps=[{kind:'intro'}];
 rounds.forEach((round,r)=>{
   round.first=steps.length;
   round.qs.forEach((q,i)=>steps.push({kind:'guess',r,i,q},{kind:'answer',r,i,q}));
   round.board=steps.length;
   steps.push({kind:'board',r});
 });
 const final=steps.length;
 steps.push({kind:'final'},{kind:'winner'},{kind:'standings'});
 const last=steps.length-1;
 const progressKey='show3.'+data.cutoff+'.'+data.name;
 let pos=0,furthest=0,busy=false,disposed=false,delay,stopPlot,controls,audio;
 try{
   const [a,b]=JSON.parse(get(progressKey)||'[]');
   if(Number.isInteger(a)&&Number.isInteger(b)&&0<=a&&a<=b&&b<=last){pos=a;furthest=b}
 }catch{}
 const motion=()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const button=(action,label,symbol,cls='plain')=>'<button class="'+cls+'" data-show="'+action+'">'+(symbol?icon(symbol):'')+'<span>'+label+'</span></button>';
 const me=p=>p.name===data.name;
 const name=p=>'<b class="sh-name">'+esc(p.name)+(me(p)?' <small>You</small>':'')+'</b>';
 const strip=(label,right='')=>'<div class="sh-strip"><div class="eyebrow">'+label+'</div>'+right+'</div>';
 const marker=(r,round)=>'<span class="sh-round">Round '+pad(r+1)+'</span>'+icon(round.symbol)+round.name;
 const controlsBar=(label,symbol='ChevronRight',extra='')=>'<nav class="sh-actions" aria-label="Answer show">'+
   (pos?button('back','Back','ChevronLeft','plain sh-back').replace('<button ','<button aria-label="Back" '):'')+extra+button('next',label,symbol,'primary sh-next')+'</nav>';
 const textAnswer=(p,q,j)=>String(p.answers[q.id]?.[j]??'').trim();
 function guesses(q,revealed){
   const track=q.id[0]==='t';
   const answered=players.filter(p=>[0,1].some(j=>textAnswer(p,q,j))).length;
   return '<div class="sh-sub"><h2>Everyone’s answers</h2><span>'+answered+' of '+players.length+' answered</span></div>'+
     '<ul class="sh-guesses'+(players.length>10?' sh-many':'')+'">'+players.map(p=>{
       const correct=revealed&&pts(p,q)>0;
       const reply=j=>esc(textAnswer(p,q,j))||'<i>'+(track?(j?'No artist':'No title'):'No answer')+'</i>';
       return '<li class="sh-card'+(me(p)?' sh-me':'')+(correct?' sh-credit':'')+'">'+name(p)+
         '<div class="sh-reply">'+reply(0)+(track?'<span>'+reply(1)+'</span>':'')+'</div>'+
         (revealed?'<strong class="sh-earned">'+(correct?icon('Check'):'')+'+'+pts(p,q)+'</strong>':'')+'</li>';
     }).join('')+'</ul>';
 }
 function question({r,i,q,kind}){
   const round=rounds[r],revealed=kind==='answer',track=round.code==='t',number=round.code==='n';
   const isLast=i===round.qs.length-1;
   const title=track?'Name the song and artist':esc(q.q);
   const banner=revealed?'<div class="sh-key"><span class="eyebrow">'+icon('CircleCheck')+'Correct answer</span>'+
       '<h2>'+esc(q.key[0])+'</h2>'+(track?'<strong>'+esc(q.key[1])+'</strong>':'')+
       (q.fact?'<p>'+esc(q.fact)+'</p>':'')+'</div>':
       '<div class="sh-locked"><span></span><span></span><span></span><b>Answer hidden</b></div>';
   const missing=number?players.filter(p=>!textAnswer(p,q,0)):[];
   const line='<div class="sh-plot panel"><div data-line></div>'+
        (missing.length?'<p>No guess · '+missing.map(p=>esc(p.name)).join(', ')+'</p>':'')+
        (revealed&&q.source?'<p class="sh-source">Source · '+esc(q.source)+'</p>':'')+'</div>';
   return strip(marker(r,round),'<strong>'+(track?'Track ':'Question ')+pad(i+1)+' / '+pad(round.qs.length)+'</strong>')+
     '<section class="sh-prompt"><h1>'+title+'</h1>'+
     (track?'<div class="sh-listen">'+button('audio',revealed?'Play answer clip':'Play track '+(i+1),'Play','secondary')+'</div>':'')+
     (number?'':banner)+'</section>'+
     (number?line:guesses(q,revealed))+
     controlsBar(revealed?(isLast?'Round scoreboard':track?'Next track':'Next question'):'Reveal answer',
        revealed?(isLast?'ChartNoAxesColumn':'ChevronRight'):'Sparkles',
        number&&revealed?button('replay','Replay','RotateCcw','plain sh-replay'):'');
 }
 function ranking(r){
   const end=r==null,oneRound=r===rounds.length-1;
   const included=end?all:(oneRound?rounds[r].qs:rounds.slice(0,r+1).flatMap(round=>round.qs));
   return players.map(p=>({p,total:end?Number(p.score):sum(p,included),gain:end?0:sum(p,rounds[r].qs)}))
     .sort((a,b)=>b.total-a.total||byName(a.p,b.p));
 }
 function board(r){
   const end=r==null,lastRound=r===rounds.length-1,round=rounds[r],rows=ranking(r);
   const pair=!end&&!lastRound&&r>0;
   let rank=0;
   return (end?strip(icon('Trophy')+'The grand final','<strong>TEST · The Woodsman</strong>'):strip(marker(r,round),'<strong>Round complete</strong>'))+
     '<section class="sh-board"><h1>'+(end?'Final standings':lastRound?'Final round scores':'Scoreboard')+'</h1>'+
     (lastRound?'<p>Closest To points only. The overall winner is up next.</p>':'')+
     '<div class="sh-table'+(pair?' sh-pair':'')+'"><div class="sh-row sh-label"><span>Rank</span><span>Player</span>'+
     (pair?'<span>Round '+(r+1)+'</span>':'')+'<span>'+(end?'Out of '+max:lastRound?'Points':'Total')+'</span></div>'+
     rows.map(({p,total,gain},i)=>{
       if(!i||rows[i-1].total!==total)rank=i+1;
       const tied=rows[i+1]?.total===total||rows[i-1]?.total===total;
       return '<div class="sh-row'+(rank===1?' sh-lead':'')+(me(p)?' sh-me':'')+'" style="--order:'+Math.min(i,12)+'"><b>'+rank+(tied?'=':'')+'</b>'+name(p)+
       (pair?'<span>+'+gain+'</span>':'')+'<strong>'+total+'</strong></div>';
     }).join('')+'</div></section>'+
     controlsBar(end?'Show menu':lastRound?'Grand final':'Next · '+rounds[r+1].name,end?'ListOrdered':lastRound?'Trophy':'ChevronRight');
 }
 function feature(kind){
   if(kind==='intro')return '<section class="sh-feature sh-start">'+logo+
     '<div class="eyebrow">TEST · The Woodsman · Leyland</div><h1>The answer show</h1>'+
     '<div class="sh-stat">'+rounds.length+' rounds <i>★</i> '+all.length+' questions <i>★</i> '+players.length+(players.length===1?' player':' players')+'</div>'+
     button('next','Start the show','Play','primary')+'<p>Reveal each answer at your own pace.</p></section>';
   if(kind==='final')return '<section class="sh-feature sh-suspense">'+
     '<div class="sh-emblem">'+icon('Trophy')+'</div><div class="eyebrow">TEST · The grand final</div>'+
     '<h1>Who takes<br>the crown?</h1><p>All '+rounds.length+' rounds are in. Every point counts.</p>'+
     button('next','Reveal the winner','Crown','primary')+button('back','Round scores','ChevronLeft')+'</section>';
   const ranked=ranking(),winners=ranked.filter(a=>a.total===ranked[0].total);
   const confetti=Array.from({length:70},(_,i)=>'<i style="--x:'+((i*37)%101)+'%;--t:'+(i%13*.11)+'s;--d:'+(2+i%9*.16)+'s;--tone:'+['#ffcb4b','#fff3ba','#4ce6f6','#f82a66','#fc7042'][i%5]+'"></i>').join('');
   return '<div class="sh-confetti" aria-hidden="true">'+confetti+'</div><section class="sh-feature sh-champion">'+
     '<div class="sh-emblem">'+icon('Crown')+'</div><div class="eyebrow">TEST · '+(winners.length>1?'Joint winners':'The winner')+'</div>'+
     '<h1>'+winners.map(a=>esc(a.p.name)).join('<span> &amp; </span>')+'</h1>'+
     '<div class="sh-points">'+ranked[0].total+' <small>/ '+max+' points</small></div>'+
     button('next','Final standings','ListOrdered','primary')+button('back','Replay the finale','RotateCcw')+'</section>';
 }
 function menu(){
   const link=(to,label,glyph)=>to<=furthest?button(to,label,glyph,'secondary'):'';
   const roundLinks=rounds.map((round,r)=>{
     if(round.first>furthest)return '';
     return '<div class="sh-chapter">'+link(round.first,round.name,round.symbol)+
       '<div>'+round.qs.map((q,i)=>link(round.first+2*i,String(i+1))).join('')+
       link(round.board,'Scores','ChartNoAxesColumn')+'</div></div>';
   }).join('');
   return '<dialog class="sh-menu" aria-label="Show menu"><div class="sh-strip"><h2>Show menu</h2>'+
     button('close','Close','X')+'</div><p>Revisit questions you’ve reached on this device.</p>'+
     roundLinks+'<div class="sh-options">'+link(0,'Start again','RotateCcw')+
       (furthest>pos&&furthest<last?link(furthest,'Resume','Play'):'')+
       link(final,'Grand final','Trophy')+link(last,'Final standings','ListOrdered')+'</div></dialog>';
 }
 function stopMedia(){
   if(!audio)return;
   audio.pause();audio.removeAttribute('src');audio.load();audio=null;
 }
 function sound(step){
   const number=step.q.id[0]==='n',guess=step.kind==='guess';
   const id=number?'reveal':guess?'mix':step.q.id;
   const start=guess&&!number?Number(step.q.cue)||0:0;
   const until=guess&&!number?rounds[step.r].qs[step.i+1]?.cue:null;
   const player=audio=new Audio();
   let ready=false;
   const btn=$('[data-show="audio"]');
   function label(text,symbol='Play'){
     if(btn&&player===audio)btn.innerHTML=icon(symbol)+'<span>'+text+'</span>';
   }
   const normal=()=>label(guess?'Play track '+(step.i+1):'Play answer clip');
   const load=()=>{
     if(btn){btn.disabled=true;label('Loading…','Volume2')}
     mediaUrl(id).then(url=>{
       if(audio!==player)return;
       player.src=url;
       ready=true;
       if(btn){btn.disabled=false;normal()}
     }).catch(()=>{
       if(btn&&audio===player){btn.disabled=false;label('Retry clip','RefreshCw')}
     });
   };
   player.onpause=player.onended=normal;
   player.onplay=()=>label('Pause','Pause');
   player.ontimeupdate=()=>{if(until!=null&&player.currentTime>=until){player.pause();player.currentTime=start}};
   if(btn)btn.onclick=()=>{
     if(!ready)return load();
     if(!player.paused)return player.pause();
     if(player.ended||player.currentTime<start||until!=null&&player.currentTime>=until)player.currentTime=start;
     player.play().catch(()=>label('Retry clip','RotateCcw'));
   };
   load();
   return {playSound:()=>{if(ready){player.currentTime=0;return player.play()}},stopSound:()=>player.pause()};
 }
 function clear(){
   clearTimeout(delay);
   stopPlot?.();stopPlot=controls=null;
   stopMedia();busy=false;
 }
 function remember(next){
   pos=next;
   furthest=Math.max(furthest,pos);
   put(progressKey,JSON.stringify([pos,furthest]));
 }
 function display(next){
   if(disposed||!steps[next])return;
   clear();
   remember(next);
   const step=steps[pos],{r,i,q,kind}=step;
   const screen=q?question(step):kind==='board'||kind==='standings'?board(r):feature(kind);
   const navigation=furthest>0&&kind!=='standings'?button('menu','Show menu','Menu'):'';
   root.innerHTML='<div class="sh-stage sh-'+(kind==='board'?'scores':kind)+'"><div class="sh-tools">'+
     (pos&&pos<final?'<div class="sh-progress" aria-label="Round '+(r+1)+' of '+rounds.length+'">'+rounds.map((v,j)=>'<i class="'+(j<r?'past':j===r?'now':'')+'"></i>').join('')+'</div>':'<span></span>')+
     navigation+'</div><div class="sh-scene">'+screen+'</div></div>';
   root.dataset.screen=kind;
   if(q?.id[0]==='t')sound(step);
   if(q?.id[0]==='n'){
     const soundFX=sound(step);
     stopPlot=plot($('[data-line]'),{...soundFX,me:data.name,
       actual:Number(q.key[0]),unit:['punches','caps','days','world ranking','matches'][i],
       entries:players.filter(p=>textAnswer(p,q,0)).map(p=>({name:p.name,guess:Number(textAnswer(p,q,0)),points:pts(p,q)})),
       revealed:kind==='answer',onReady:api=>{controls=api},
       onFinish:()=>{
         if(disposed||steps[pos].q!==q)return;
         if(steps[pos].kind==='guess')remember(pos+1);
         busy=false;
         root.dataset.screen='answer';
         $('.sh-stage').className='sh-stage sh-answer';
         $('.sh-actions').outerHTML=controlsBar(i===rounds[r].qs.length-1?'Round scoreboard':'Next question',i===rounds[r].qs.length-1?'ChartNoAxesColumn':'ChevronRight',button('replay','Replay','RotateCcw','plain sh-replay'));
         if(q.source&&!$('.sh-source'))$('[data-line]').insertAdjacentHTML('afterend','<p class="sh-source">Source · '+esc(q.source)+'</p>');
       }});
   }
   window.scrollTo(0,0);
   const focus=$(kind==='answer'?'.sh-key h2':'h1')||$('h1');
   if(focus){focus.tabIndex=-1;focus.focus({preventScroll:true})}
 }
 function showMenu(){
   root.insertAdjacentHTML('beforeend',menu());
   const dlg=$('.sh-menu');
   dlg.onclose=()=>dlg.remove();
   dlg.showModal();
 }
 function revealPlot(replay=false){
   busy=true;
   // Keep the counter and the animated scale visible on short phone screens.
   const plotTop=$('[data-line]').getBoundingClientRect?.().top;
   window.scrollTo(0,plotTop==null?0:Math.max(0,window.scrollY+plotTop-35));
   $('.sh-actions').innerHTML=button('skip','Skip reveal','SkipForward','secondary');
   if(replay){
     $('.sh-source')?.remove();
     controls.replay();
   }else controls.start();
 }
 function roll(){
   if(!motion())return display(pos+1);
   busy=true;
   $('.sh-scene').innerHTML='<section class="sh-feature sh-countdown"><div class="eyebrow">TEST · The grand final</div>'+
     '<h1>And the winner is…</h1><div aria-hidden="true">'+[3,2,1].map((n,i)=>'<b style="--beat:'+i+'">'+n+'</b>').join('')+
     '</div>'+button('skip','Skip countdown','SkipForward')+'</section>';
   window.scrollTo(0,0);
   delay=setTimeout(()=>display(pos+1),3150);
 }
 function advance(){
   if(busy||disposed)return;
   const {kind}=steps[pos];
   if(kind==='standings')return showMenu();
   if(kind==='final')return roll();
   if(kind==='guess'&&controls)return revealPlot();
   if(kind==='guess'&&motion()){
     busy=true;
     stopMedia();window.scrollTo(0,0);
     $('.sh-locked').classList.add('sh-roll');
     delay=setTimeout(()=>display(pos+1),500);
   }else display(pos+1);
 }
 function act(e){
   const action=e.target.closest('[data-show]')?.dataset.show;
   if(action==null)return;
   if(action==='skip'&&busy)return controls?controls.skip():display(pos+1);
   if(busy)return;
   switch(action){
     case 'next':return advance();
     case 'back':return display(pos-1);
     case 'replay':return revealPlot(true);
     case 'menu':return showMenu();
     case 'close':return $('.sh-menu').close();
     default:if(/^\d+$/.test(action)&&Number(action)<=furthest)display(Number(action));
   }
 }
 function arrows(e){
   if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||busy||document.querySelector('dialog[open]')||e.target.closest('input,button,textarea,select,a'))return;
   if(e.key==='ArrowRight'||e.key===' '){e.preventDefault();advance()}
   if(e.key==='ArrowLeft'&&pos>0){e.preventDefault();display(pos-1)}
 }
 root.addEventListener('click',act);
 document.addEventListener('keydown',arrows);
 display(pos);
 return ()=>{disposed=true;clear();root.removeEventListener('click',act);document.removeEventListener('keydown',arrows)};
}
