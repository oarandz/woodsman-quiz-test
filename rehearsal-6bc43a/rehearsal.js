import { mountShow } from '../show.js';
// Entirely fictional closed-quiz fixture. ?case=solo | zero | empty | few | exact, ?size=3..12
function fixture(variant, size=9) {
  const names = ['Ada', 'Jasper', 'Zoe & Co', 'Erin', "Sam O’Hara", 'ThisNameIsTwentyLong',
    'Robin', 'Charlie', 'Taylor', 'Jo', 'Pat', 'Finley'];
  const questions = [
    {id:'m1',q:'Which instrument has 88 keys?',key:['Piano'],fact:'A full-size piano has 52 white keys and 36 black keys.'},
    {id:'m2',q:'Which small stringed instrument shares its shape with a guitar and is often associated with the Hawaiian islands?',key:['Ukulele']},
    {id:'t1',q:'Track 1',key:['Silver Embers', 'The Snowbirds'],cue:0},
    {id:'t2',q:'Track 2',key:['Ice & Fire', 'The Belfry'],cue:10},
    {id:'f1',q:'Which award is shaped like a golden statuette?',key:['Oscar']},
    {id:'f2',q:'What do you call a person who directs a film?',key:['Director']},
    {id:'s1',q:'How many points is a try worth in rugby union?',key:['5']},
    {id:'s2',q:'Which sport uses a shuttlecock?',key:['Badminton']},
    {id:'i1',q:'What does the last letter of URL stand for?',key:['Locator']},
    {id:'i2',q:'Which punctuation mark appears in a typical email address?',key:['@']},
    {id:'n1',q:'How many punches did the robot land in the exhibition bout?',key:['100'],source:'Fictional stats'},
    {id:'n2',q:'How many caps did our fictional captain earn?',key:['243'],source:'Fictional stats'}
  ];
  const players = names.slice(0,Math.max(3,Math.min(12,size))).map((name,i)=>{
    const answers={}, points={};
    for (const q of questions) {
      const id = q.id;
      if (variant==='zero' || i===3) continue;
      if (id==='n1' || id==='n2') {
        if (variant==='empty' || i===2) continue;
        const n = id==='n1'
          ? [98, 102, null, null, 70, 70, 56, 0, 110, 109, 12, 1][i]
          : [55,55,null,null,7,15,22,19,14,8,0,13][i];
        answers[id]=[String(variant==='exact' && i<2 ? q.key[0] : n)];
      } else if (i<2) {
        answers[id]=[...q.key];
        if (id==='t1') answers[id][i]='';
        if (i===1 && id==='m2') answers[id][0]='Ukulelee';
        if (variant==='solo' && i===1 && id==='s1') answers[id]=['4'];
      } else if (i===2) {
        answers[id]=id==='m1'? ['<em data-sample-unsafe>Test & "quote"</em>']
          : id==='m2'?['A very long wrong answer '.repeat(5)]
          : id==='t1'?['Silver Embers','Wrong artist']
          : id==='t2'?['','The Belfry']:[''];
      } else if (i%3===1) answers[id]=[...q.key];
      else if (i%3===2) answers[id]=q.key.length===2?['','']:['Not sure'];
    }
    if (i===3 && variant!=='zero') answers.n1=[''];
    return {name, answers, points, score:0};
  });
  for (const q of questions) {
    const id=q.id;
    const distance = p=>p.answers[id]?.[0]?.trim() ? Math.abs(Number(p.answers[id][0])-Number(q.key[0])) : Infinity;
    const distances = id.startsWith('n') ? [...new Set(players.map(distance).filter(Number.isFinite))].sort((a,b)=>a-b) : [];
    for (const p of players) {
      const rank = distances.indexOf(distance(p));
      p.points[id] = id.startsWith('n')
        ? rank<0 ? 0 : Math.max(0,3-rank)
        : q.key.filter((s,j)=>p.answers[id]?.[j]===s || (id==='m2' && p.answers[id]?.[j]==='Ukulelee')).length;
      p.score+=p.points[id];
    }
  }
  // Keep the viewer out of first place and provide both winners in source order by name.
  const viewer=players[2];
  players.sort((a,b)=>b.score-a.score || a.name.localeCompare(b.name,'en-GB'));
  return {closed:true, name:viewer.name, answers:viewer.answers, questions, players, cutoff:'2026-12-24T18:00:00Z'};
}

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=i=>'<svg aria-hidden="true" class="icon"><use href="../icons.svg#i'+i+'"/></svg>';
const logo='<img class="logo" alt="The Woodsman’s Big Fat Quiz of the Year 2026" width="880" height="391" src="../logo.webp">';
const pad=n=>String(n).padStart(2,'0');
const groups=[
 ['m','Music','Music2','Five questions on the year in music.'],
 ['t','Music Medley','Headphones','Name each song and artist. Jump to any track to hear it again.'],
 ['f','Film','Film','From the BAFTAs to the big screen.'],
 ['s','Sport','Medal','The sporting moments of 2026.'],
 ['i','Internet','Globe2','Viral stories, searches and internet culture.'],
 ['n','Sporting Closest To','Target','Give a whole number. The three closest distances score 3, 2 and 1 points. Ties share the same points.']
];
const root = document.querySelector('.show-root');
const params = new URLSearchParams(location.search);
const data = fixture(params.get('case'), Number(params.get('size')) || 9);
const prefix = 'bfq-rehearsal:' + location.search + ':';
const get = k => sessionStorage.getItem(prefix + k) || '';
const put = (k,v) => v ? sessionStorage.setItem(prefix+k, v) : sessionStorage.removeItem(prefix+k);
const mediaUrl = async () => { throw new Error('No clips in the offline rehearsal') };
const $ = selector => document.querySelector(selector);
$('#help').onclick = () => $('#rules').showModal();
$('#dismiss').onclick = () => $('#rules').close();
$('#exit').hidden = false;
$('#exit').textContent = 'Reset sample';
$('#exit').onclick = () => {
  for (const key of Object.keys(sessionStorage)) if(key.startsWith(prefix)) sessionStorage.removeItem(key);
  location.reload();
};
window.rehearsal = { data, groups };
window.rehearsal.dispose = mountShow(root,{data,groups,esc,icon,logo,mediaUrl,get,put});
