'use strict';
const VERSION=7;
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DAY=864e5,STEPS=[1,3,7,14,30,60],DUE_MAX=8,NEED=12,CEFR=['A1','A2','B1','B2','C1','C2'];
const today=()=>{const d=new Date();return Math.floor((d-d.getTimezoneOffset()*6e4)/DAY)};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mmss=s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
const WORD=/[A-Za-z]+(?:['’][A-Za-z]+)*/g,words=t=>t.match(WORD)||[];

/* ── 存檔：紀錄放 localStorage，字幕放 IndexedDB ── */
let S={l:3.6,s:2.8,nl:0,ns:0,done:{},heard:{},mic:{},srs:{},bad:{},sec:{},gr:{},bk:0,quiet:false,spd:1,txt:0};
try{S={...S,...JSON.parse(localStorage.ytapp||'{}')}}catch(e){}
const save=()=>{try{localStorage.ytapp=JSON.stringify(S)}catch(e){toast('手機空間不足，這次紀錄沒存到')}};
/* 只留給母語者看的影片，英文教學類不顯示 */
const TEACH=/\b(?:learn(?:ing)?|speak(?:ing)?|practi[cs]e|improve|fluent(?:ly)?|easy|real|spoken|basic|daily|everyday) (?:\w+ )?english|english (?:\w+ )?(?:conversation|listening|lesson|practice|speaking|vocabulary|grammar|podcast|class|course|with|together|fluency)|\b(?:esl|ielts|toefl|toeic|shadowing|podlingo)\b/i;
let R=new Map(),L=new Map(),V=[]; // R 原影片、V 每支的分段、L 所有分段
/* ── 分段：每段約 2～4 分鐘，優先切在章節，其次切在句尾停頓最長的地方 ── */
const MIN=110,MAX=240;
function parts(x){const r=x.lines,n=r.length,ch=(x.ch||[]).map(c=>c[0]),gap=i=>r[i].s-r[i-1].e,end=i=>/[.!?]["”]?$/.test(r[i-1].en);
  const chap=i=>ch.some(c=>c>r[i-1].s&&c<=r[i].s+1),cuts=[0];
  if(r[n-1].e-r[0].s>MAX)for(let a=0;r[n-1].e-r[a].s>MAX+MIN/2;){let best=-1,bv=-1e9;
    for(let i=a+1;i<n&&r[i-1].e-r[a].s<=MAX;i++){const d=r[i-1].e-r[a].s;if(d<MIN||r[n-1].e-r[i].s<MIN/2)continue;const v=Math.min(gap(i),4)+(end(i)?3:0)+(chap(i)?20:0)-Math.abs(d-170)/60;if(v>bv)bv=v,best=i}
    if(best<0){best=a+1;while(best<n-1&&r[best].e-r[a].s<MAX)best++}if(best>=n-1)break;cuts.push(best);a=best}
  return cuts.map((a,k)=>{const l=r.slice(a,cuts[k+1]??n),bl=l.map(o=>o.bl).sort((p,q)=>p-q),c=(x.ch||[]).filter(c=>c[0]<=l[0].s+2).pop();
    return{...x,vid:x.id,id:x.id+'.'+k,n:k,of:cuts.length,off:a,lines:l,sec:l.at(-1).e-l[0].s,lv:bl[Math.floor(bl.length*.6)],sub:cuts.length>1?`第 ${k+1} 段，共 ${cuts.length} 段${c&&c[1]?'・'+c[1]:''}`:''}})}
const db=new Promise((ok,no)=>{const r=indexedDB.open('ytapp',1);r.onupgradeneeded=()=>r.result.createObjectStore('l',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function loadAll(){const d=await db;return new Promise(ok=>{const r=d.transaction('l').objectStore('l').getAll();r.onsuccess=()=>{R=new Map(r.result.filter(x=>!TEACH.test(x.title+' | '+x.by)).map(x=>[x.id,x]));V=[...R.values()].map(parts);L=new Map(V.flat().map(p=>[p.id,p]));ok()}})}
const zhN=x=>x.lines.filter(r=>r.zh).length;
async function put(ls){ls=ls.filter(x=>!R.has(x.id)||zhN(x)>zhN(R.get(x.id)));if(!ls.length)return;const d=await db;return new Promise((ok,no)=>{const t=d.transaction('l','readwrite');ls.forEach(x=>t.objectStore('l').put(x));t.oncomplete=ok;t.onerror=()=>no(t.error)})}
const good=x=>{if(x&&Array.isArray(x.lines))x.lines=x.lines.filter(r=>r&&typeof r.en==='string'&&+r.e>+r.s);return ok(x)};
const ok=x=>x&&/^[\w-]{11}$/.test(x.id)&&typeof x.title==='string'&&Array.isArray(x.lines)&&x.lines.length&&x.lines.every(r=>typeof r.en==='string'&&+r.e>+r.s&&Array.isArray(r.k));
async function take(text){let j;try{j=JSON.parse(text)}catch(e){return toast('這個檔案打不開，請選 lessons.json')}
  if(j.kind==='backup'){S={...S,...j.S};save()}
  const ls=(j.lessons||[]).filter(good);if(j.kind!=='backup'&&!ls.length)return toast('檔案裡沒有影片，請選 lessons.json');
  const n=ls.filter(x=>!R.has(x.id)).length;await put(ls);await loadAll();render();toast(j.kind==='backup'?'備份已還原':`加入 ${n} 支新影片`)}
/* 缺中文的影片：用 Chrome 內建的離線翻譯補上（只有電腦版 Chrome 有） */
const PC=['localhost','127.0.0.1'].includes(location.hostname),noZh=()=>[...R.values()].filter(x=>zhN(x)<x.lines.length*.5);
let busy='';
const trBox=()=>{const n=noZh().length;if(!PC||!n&&!busy)return '';return `<div class="due" style="display:block;border-radius:10px;padding:14px 16px"><div>${busy||`有 ${n} 支影片還沒有中文`}</div>${busy?'':'Translator' in self?'<p class="mut">按一下，在這台電腦上翻好。第一次要下載翻譯檔，請不要關掉這頁。</p><button class="pri s w" data-a="tr">補上中文</button>':'<p class="mut">這個瀏覽器沒有內建翻譯。請用最新版電腦 Chrome 打開 localhost:8765/app/index.html。</p>'}</div>`};
async function translate(){if(busy)return;const say=m=>{busy=m;if(view!=='lvl')render()},o={sourceLanguage:'en',targetLanguage:'zh-Hant'};say('準備翻譯…');
  try{if(await Translator.availability(o)==='unavailable')throw 0;const T=await Translator.create({...o,monitor(m){m.addEventListener('downloadprogress',e=>say(`下載翻譯檔 ${Math.round(e.loaded*100)}%`))}}),first=best()?.vid,ls=noZh().sort((a,b)=>(b.id===first)-(a.id===first)||a.lines.length-b.lines.length);
    for(const [i,x] of ls.entries()){say(`翻譯中，第 ${i+1} 支，共 ${ls.length} 支。翻好的可以先練。`);const y=structuredClone(x);for(const r of y.lines)if(!r.zh)r.zh=(await T.translate(r.en)).trim();y.mt=true;await put([y]);await loadAll()}
    busy='';render();toast('中文都補好了。到「影片」頁最下面下載手機用的檔案。')}
  catch(e){busy='';render();toast('翻譯沒有完成，已翻好的會保留。請更新 Chrome 再按一次。')}}
/* 更新：比對網站上的 version.json，有新版就重新抓程式；影片和紀錄不受影響 */
let newer=0;
async function check(tell){try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)throw 0;newer=(await r.json()).v;if(newer>VERSION){if($('#les').hidden)render()}else if(tell)toast('已經是最新版')}catch(e){if(tell)toast('現在連不到網站，請確認網路後再試')}}
async function update(){toast('更新中…');save();try{await Promise.all(['./','index.html','app.js?v='+newer,'grammar.js?v='+newer].map(async u=>{const r=await fetch(u,{cache:'reload'});if(!r.ok)throw 0}));location.replace('./?u='+newer)}catch(e){toast('更新沒有完成，請確認網路後再按一次')}}
const bkBox=()=>{if(PC||S.nl+S.ns<20)return '';const n=today()-S.bk;return n<7?'':`<button class="due" data-a="backup"><span>${S.bk?n+' 天沒備份了':'還沒有備份過紀錄'}</span><span>備份</span></button>`};
const upBox=()=>newer>VERSION?'<button class="due" data-a="update"><span>有新版本</span><span>更新</span></button>':'';
let tt;function toast(m,un){let e=$('.toast');if(!e){e=document.createElement('div');e.className='toast';e.setAttribute('role','status');document.body.append(e)}e.innerHTML=`<span>${esc(m)}</span>${un?'<button data-a="undo">復原</button>':''}`;clearTimeout(tt);tt=setTimeout(()=>e.remove(),un?6000:3500)}

/* ── 程度：答對答錯會推動分數，題目越難、推得越多 ── */
const cefr=x=>{const i=clamp(Math.floor(x),1,6);return CEFR[i-1]+(x-i>=.5&&i<6?'+':'')};
const known=k=>S['n'+k]>=NEED;
function score(k,b,got,weight=1){const g=k==='l'?.25:0,p=g+(1-g)/(1+Math.exp(-1.7*(S[k]-b))),n=S['n'+k]++;S[k]=clamp(S[k]+weight*Math.max(.12,.6/(1+n/8))*(got-p),1,6);save()}
const key=(id,i)=>{const x=L.get(id);return x.vid+':'+(x.off+i)};
const find=k=>{const j=+k.slice(12),x=[...L.values()].find(p=>p.vid===k.slice(0,11)&&j>=p.off&&j<p.off+p.lines.length);return x&&[x.id,j-x.off]};
function plan(id,i,got){const k=key(id,i),o=S.srs[k]||{n:0};o.n=got===1?Math.min(o.n+1,STEPS.length-1):got?o.n:0;o.d=today()+(got===1?STEPS[o.n]:1);S.srs[k]=o;save()}
const due=()=>Object.entries(S.srs).filter(([k,o])=>o.d<=today()&&find(k)).sort((a,b)=>a[1].d-b[1].d).slice(0,DUE_MAX).map(([k])=>find(k));
const past=p=>S.heard[p.id]||S.done[p.id],after=p=>L.get(p.vid+'.'+(p.n+1));
function best(){/* 聽到一半的影片先接著聽，否則挑新影片的第一段 */
  const on=V.filter(v=>v.some(past)&&!v.every(past)&&!S.bad[v[0].vid]).sort((a,b)=>(S.last===b[0].vid)-(S.last===a[0].vid))[0];if(on)return on.find(p=>!past(p));
  const c=V.map(v=>v[0]).filter(x=>!past(x)&&!S.bad[x.vid]),likes={};
  for(const id in S.done){const x=L.get(id);if(x)likes[x.topic]=(likes[x.topic]||0)+.1}for(const id in S.bad){const x=R.get(id);if(x&&S.bad[id]==='bore')likes[x.topic]=(likes[x.topic]||0)-.3}
  const cost=x=>Math.abs(x.lv-S.l-.3)-clamp(likes[x.topic]||0,-.6,.4)+(x.lines.some(r=>r.zh)?0:.5);return c.sort((a,b)=>cost(a)-cost(b))[0]}
function why(x){const d=x.lv-S.l;return x.n?'接著上次那支影片的下一段。':!known('l')?'還不確定你的程度，先用這支測。練完一輪就會調整。':d>.6?'比你的聽力難一截，適合慢速多看幾次。':d>.1?'比你的聽力難一點點，進步最快的範圍。':d>-.5?'和你的聽力差不多，可以把力氣放在開口。':'對你偏簡單，適合拿來練開口。'}

/* ── 頁面 ── */
let view='home',topic='';
const pct=x=>clamp((x-1)/5.5*100,0,100);
const ruler=()=>`<div class="ruler" role="img" aria-label="聽力 ${known('l')?cefr(S.l):'未測定'}，口說 ${known('s')?cefr(S.s):'未測定'}"><span class="ax"></span><span class="gap" style="left:${pct(Math.min(S.l,S.s))}%;width:${Math.abs(pct(S.l)-pct(S.s))}%"></span>${CEFR.map((c,i)=>`<i style="left:${pct(i+1)}%"></i><u style="left:${pct(i+1)}%">${c}</u>`).join('')}<b class="h" style="left:${clamp(pct(S.l),8,92)}%">聽 ${known('l')?cefr(S.l):'?'}</b><b class="k" style="left:${clamp(pct(S.s),8,92)}%">說 ${known('s')?cefr(S.s):'?'}</b></div>`;
const thumb=id=>`https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const setup=()=>`<h1>先放一批影片進來</h1><p>影片和字幕由家裡的電腦準備，放進來之後電腦就可以關。</p><ol><li>在電腦的「Claude工具 → video-english」資料夾，點兩下 <b>1-find-videos</b>。</li><li>把做好的 <b>lessons.json</b> 傳到這台裝置。</li><li>按下面的按鈕選那個檔案。</li></ol>${filebtn('選擇 lessons.json')}`;
const filebtn=t=>`<label class="file pri"><input type="file" accept=".json,application/json" data-a="file"><span>${t}</span></label>`;
function render(){$$('nav button').forEach(b=>b.dataset.v===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));for(const v of['home','lib','lvl'])$('#'+v).hidden=v!==view||!$('#les').hidden;({home,lib,lvl})[view]()}
function home(){const x=best(),d=due();if(!L.size)return $('#home').innerHTML=upBox()+setup();
  $('#home').innerHTML=`<h1>${known('l')&&known('s')?(S.l-S.s>.4?'你聽得懂的，比說得出的多':'聽和說已經很接近'):'先練一輪，看看你在哪裡'}</h1>${upBox()}${bkBox()}${ruler()}${trBox()}
  ${d.length?`<button class="due" data-a="review"><span>有 ${d.length} 句該複習了</span><span>開始</span></button>`:''}
  ${x?`<div class="next"><img src="${thumb(x.vid)}" alt=""><div><h3>${esc(x.title)}</h3>${x.sub?`<p>${esc(x.sub)}</p>`:''}<p class="mut">${esc(x.topic)}・${mmss(x.sec)}・${cefr(x.lv)}・每分鐘 ${x.wpm} 字</p><p class="why">${why(x)}</p><button class="pri w" data-open="${x.id}">看這支</button><div class="row" style="margin-top:8px"><button data-bad="hard">太難</button><button data-bad="easy">太簡單</button><button data-bad="bore">沒興趣</button></div></div></div>`
  :`<p>這批影片都看完了。回家點一次 1-find-videos，程度填 <b>${S.l.toFixed(1)}</b>，就會找適合現在的你的新影片。</p>${filebtn('加入新影片')}`}`;
  if(x)$('#home').dataset.x=x.id}
function lib(){if(!L.size)return $('#lib').innerHTML=setup();const ts=[...new Set([...L.values()].map(x=>x.topic))];
  const did=v=>v.filter(past).length,pr=v=>v.filter(p=>S.done[p.id]).length,ls=V.filter(v=>!topic||v[0].topic===topic).sort((a,b)=>(did(a)===a.length)-(did(b)===b.length)||a[0].lv-b[0].lv);
  $('#lib').innerHTML=`<h1>影片</h1><div class="chips"><button data-t="" aria-pressed="${!topic}">全部</button>${ts.map(t=>`<button data-t="${esc(t)}" aria-pressed="${t===topic}">${esc(t)}</button>`).join('')}</div>${ls.map(v=>{const x=v[0],row=`<img class="th" loading="lazy" src="${thumb(x.vid)}" alt=""><span><strong>${esc(x.title)}</strong><span class="mut">${esc(x.by)}<br>${v.length>1?`${v.length} 段・聽過 ${did(v)}・練過 ${pr(v)}`:`${cefr(x.lv)}・${mmss(x.sec)}${pr(v)?'・練過':did(v)?'・聽過':''}`}</span></span>`;
    return v.length>1?`<details class="vd"><summary class="v ${did(v)===v.length?'did':''}">${row}</summary>${v.map(p=>`<button class="pt" data-open="${p.id}"><span>第 ${p.n+1} 段</span><span class="mut">${S.done[p.id]?'練過・':past(p)?'聽過・':''}${cefr(p.lv)}・${mmss(p.sec)}</span></button>`).join('')}</details>`:`<button class="v ${did(v)?'did':''}" data-open="${x.id}">${row}</button>`}).join('')}<div style="margin-top:20px">${PC?'<button class="w" data-a="lessons" style="margin-bottom:8px">下載手機用的影片檔</button>':''}${filebtn('加入新影片')}</div>`}
const weaks=()=>{const w=Object.keys(S.gr).filter(g=>G[g]&&weak(g)>0).sort((a,b)=>weak(b)-weak(a)).slice(0,5);return w.length?`<h2>你常卡的文法</h2>${w.map(g=>`<details><summary><span>${esc(G[g].name)}</span><span class="mut">卡 ${S.gr[g][1]} 次</span></summary><p>${esc(G[g].tip)}</p>${G[g].ex.map(x=>`<p>${esc(x[1])}<br><span class="mut">${esc(x[0])}</span></p>`).join('')}</details>`).join('')}`:''};
function lvl(){const t=today(),d=[...Array(7)].map((_,i)=>[(t-6+i),(S.sec[t-6+i]||0)/60]),sum=d.reduce((a,x)=>a+x[1],0),mx=Math.max(20,...d.map(x=>x[1])),wd='四五六日一二三';
  $('#lvl').innerHTML=`<h1>你的程度</h1>${ruler()}<p>${known('l')&&known('s')?`聽力約 ${cefr(S.l)}，口說約 ${cefr(S.s)}。`:`再答 ${Math.max(0,NEED-S.nl)} 題聽力、${Math.max(0,NEED-S.ns)} 題口說，就能估出程度。`}</p><p class="mut">這是依你在這裡的答題估的，不是正式檢定。口說看你能不能把中文意思說成英文，聽不出發音和流暢度。</p>
  <h2>最近七天，${Math.round(sum)} 分鐘</h2><div class="bars">${d.map(([n,m])=>`<div><i style="height:${Math.round(m/mx*84)}px"></i>${wd[((n%7)+7)%7]}</div>`).join('')}</div>
  ${weaks()}<h2>設定</h2><button class="w" data-a="quiet" aria-pressed="${S.quiet}">${S.quiet?'安靜模式：開（在心裡說，不用麥克風）':'安靜模式：關（可以出聲和錄音）'}</button>
  <h2>找新影片時填這個數字</h2><p><b style="font-size:26px">${S.l.toFixed(1)}</b></p>${S.mic.ok||Object.keys(S.mic).length?`<h2>語音辨識紀錄</h2><p class="mut">成功 ${S.mic.ok||0} 次${Object.entries(S.mic).filter(([k])=>k!=='ok').map(([k,n])=>`，${esc(k)} ${n} 次`).join('')}</p>`:''}<h2>更新</h2>${upBox()}<div class="row"><span>目前是第 ${VERSION} 版</span><button class="fix" data-a="check">檢查更新</button></div><h2>備份</h2><p class="mut">紀錄只存在這台裝置。換手機或清除瀏覽資料前先備份。</p><div class="row"><button data-a="backup">下載備份</button><label class="file"><input type="file" accept=".json,application/json" data-a="file"><span>還原備份</span></label></div>`}
let undo;const dl=(name,o)=>{const f=new File([JSON.stringify(o)],name,{type:'application/json'});if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]}))return void navigator.share({files:[f]}).catch(()=>{});const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)};
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.v){view=d.v;render();scrollTo(0,0)}else if(d.open)openL(d.open,'watch');else if('t' in d){topic=d.t;render()}
  else if(d.bad){const x=L.get($('#home').dataset.x),l0=S.l;undo=()=>{delete S.bad[x.vid];S.l=l0;save();render()};S.bad[x.vid]=d.bad;if(d.bad==='hard')S.l=clamp(S.l-.15,1,6);if(d.bad==='easy')S.l=clamp(S.l+.15,1,6);save();render();toast('不再推薦這支影片',true)}
  else if(d.a==='review')startReview();else if(d.a==='tr')translate();else if(d.a==='update')update();else if(d.a==='check')newer>VERSION?update():check(true);else if(d.a==='lessons')dl('lessons.json',{kind:'lessons',lessons:[...R.values()]});else if(d.a==='quiet'){S.quiet=!S.quiet;save();render()}
  else if(d.a==='backup'){S.bk=today();save();dl('影片開口備份.json',{kind:'backup',S});render()}
  else if(d.a==='undo'){undo&&undo();undo=null;$('.toast')?.remove()}});
document.addEventListener('change',async e=>{if(e.target.dataset.a==='file'&&e.target.files[0]){await take(await e.target.files[0].text());e.target.value=''}});

/* ── YouTube 播放器 ── */
let P,ready,vid,cur=null,line=-1,stopAt=null,loop=0,over=false,rng=null,mode='watch',hintT;
const yt=()=>ready||=new Promise((ok,no)=>{window.onYouTubeIframeAPIReady=()=>{P=new YT.Player('yt',{width:'100%',height:'100%',playerVars:{playsinline:1,rel:0,cc_load_policy:0},events:{onReady:()=>ok(P),onStateChange:onState,onError:ev=>hint([101,150,153].includes(ev.data)?'這支影片不能在這裡播，請換一支。':'影片讀不到，可能已下架，請換一支。')}})};
  const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.onerror=()=>{ready=null;s.remove();hint('連不到 YouTube，請確認網路後再點一次。');no(new Error('offline'))};document.head.append(s)});
const hint=m=>{$('#hint').hidden=!m;$('#hint').textContent=m||''};
const playing=()=>P&&P.getPlayerState&&P.getPlayerState()===1;
const ICON={play:'<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',pause:'<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>'};
function onState(e){if(e.data===1){clearTimeout(hintT);hint('')}if(e.data===0&&cur&&mode==='watch'){heard();loop===1&&line>=0?go(line):loop===3&&rng[1]!==null?go(rng[0]):endPart()}$('#d-pp').innerHTML=playing()?ICON.pause:ICON.play}
async function clip(id,a,b){try{await yt()}catch(e){return}stopAt=b;const t=Math.max(0,a-.15);if(vid!==id){vid=id;P.loadVideoById({videoId:id,startSeconds:t})}else{P.seekTo(t,true);P.playVideo()}P.setPlaybackRate(S.spd);clearTimeout(hintT);hintT=setTimeout(()=>{if(!playing())hint('沒聽到聲音的話，先點一下影片上的播放鍵，之後就會自動播。')},2500)}
const voice=en=>{pause();const u=new SpeechSynthesisUtterance(en);u.lang='en-US';u.rate=.95*Math.min(S.spd,1);speechSynthesis.speak(u)};
const sound=r=>r.s===undefined?voice(r.en):clip(cur.vid,r.s,r.e);
const pause=()=>{if(window.speechSynthesis)speechSynthesis.cancel();stopAt=null;if(P&&P.pauseVideo)P.pauseVideo()};
const heard=()=>{S.heard[cur.id]=1;S.last=cur.vid;save()};
/* 一段播完：整段循環就重來，連續播就接下一段，否則停下來讓你選 */
function endPart(){const nx=after(cur);if(loop===2)return go(0);if(loop===4&&nx)return part(nx);
  pause();line=-1;over=true;$('#hint').hidden=false;$('#hint').innerHTML=`<span>${nx?'這段聽完了':'這支聽完了'}</span><span class="row"><button data-m="prac">練習</button>${nx?'<button data-n="1">下一段</button>':''}</span>`}
let lastT=0;setInterval(()=>{const now=Date.now(),dt=(now-lastT)/1e3;lastT=now;if($('#les').hidden||document.hidden)return;
  if((playing()||mode!=='watch')&&dt<2)S.sec[today()]=(S.sec[today()]||0)+dt;
  if(!playing()||!cur||vid!==cur.vid)return;const t=P.getCurrentTime();if(mode==='watch')caption(t);
  if(mode!=='watch'){if(stopAt!==null&&t>=stopAt+.2)pause();return}
  if(loop===3&&rng&&rng[1]!==null&&t>=cur.lines[rng[1]].e+.15)return void P.seekTo(Math.max(0,cur.lines[rng[0]].s-.15),true);
  const LZ=cur.lines.at(-1);if(t>=LZ.e+.4&&(t<LZ.e+3||loop===2||loop===4)){if(t<LZ.e+3)heard();return endPart()}
  if(loop===1&&line>=0&&t>=cur.lines[line].e+.15){P.seekTo(Math.max(0,cur.lines[line].s-.15),true);return}
  let i=-1;for(let j=0;j<cur.lines.length&&cur.lines[j].s<=t+.15;j++)i=j;if(loop!==1&&i!==line&&i>=0)mark(i)},100);
setInterval(()=>{if(!$('#les').hidden)save()},15e3);addEventListener('pagehide',save);

/* ── 看影片 ── */
function openL(id,m){mode='';loop=loop===4?4:0;dim(false);$('#les').hidden=false;document.body.classList.add('les');$('#tabs').hidden=false;part(L.get(id));hint('');dock();render();
  setMode(m);yt().then(()=>{if(cur&&cur.id===id&&m==='watch'){vid=cur.vid;P.cueVideoById({videoId:vid,startSeconds:Math.max(0,cur.lines[0].s-.15)})}}).catch(()=>{})}
/* 換到某一段，影片不中斷 */
function part(x){cur=x;line=-1;over=false;rng=null;$('#ttl').innerHTML=esc(cur.title)+(cur.sub?`<small>${esc(cur.sub)}</small>`:'');
  const star=i=>S.srs[key(x.id,i)]?'true':'false';
  $('#subs').innerHTML=cur.lines.map((r,i)=>`<div class="ln" data-i="${i}"><button class="t"><span class="en">${esc(r.en)}</span><span class="z">${esc(r.zh)}</span></button><button class="st" aria-label="收藏到複習" aria-pressed="${star(i)}"><svg viewBox="0 0 24 24"><path d="M6 4h12v16l-6-4-6 4z"/></svg></button></div>`).join('');$('#subs').scrollTop=0}
function setMode(m){if(m===mode)return;document.body.classList.toggle('pr',m!=='watch');$('#menu').hidden=true;pause();mode=m;stopRec();$('#prac').innerHTML='';$$('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.m===m));$('#watch').hidden=m!=='watch';$('#prac').hidden=m!=='prac';$('#gram').hidden=m!=='gram';if(m==='gram')gram();if(m==='prac'&&!$('#tabs').hidden)startLesson()}
function gram(){const by={};cur.lines.forEach((r,i)=>grammarOf(r.en).forEach(g=>(by[g]||=[]).push(i)));const ks=Object.keys(by).sort((a,b)=>weak(b)-weak(a)||by[a].length-by[b].length);
  $('#gram').innerHTML=ks.length?ks.map((g,n)=>`<details ${n?'':'open'}><summary><span>${esc(G[g].name)}</span><span class="mut">${weak(g)>0?'你常卡・':''}${by[g].length} 句</span></summary><p>${esc(G[g].tip)}</p>${by[g].slice(0,5).map(i=>`<button class="gl" data-i="${i}">${esc(cur.lines[i].en)}<span class="mut">${esc(cur.lines[i].zh)}</span></button>`).join('')}<button class="pri s w" data-g="${g}">用這個文法說兩句</button></details>`).join(''):'<p class="mut">這支影片沒有抓到常用句型，直接去練習就好。</p>'}
const weak=g=>{const x=S.gr[g];return x&&x[0]+x[1]>=1?x[1]-x[0]*.7:0};
$('#gram').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.i){const r=cur.lines[+b.dataset.i];clip(cur.vid,r.s,r.e)}else{const g=b.dataset.g;setMode('');mode='prac';$('#prac').hidden=false;$$('#tabs button').forEach(x=>x.setAttribute('aria-selected',x.dataset.m==='prac'));review='gram';Q=G[g].ex.map(v=>variant(cur.id,g,v));begin()}};
const variant=(id,g,[zh,en])=>({t:'s',id,g,v:{zh,en,k:words(en).map((w,i)=>[w.length,i]).sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1])}});
function mark(i){line=i;$$('.ln.on').forEach(x=>x.classList.remove('on'));const e=$(`.ln[data-i="${i}"]`);if(!e)return;e.classList.add('on');const b=$('#subs');b.scrollTo({top:e.offsetTop-b.offsetTop-b.clientHeight/3,behavior:'smooth'})}
function go(i){i=clamp(i,0,cur.lines.length-1);over=false;hint('');mark(i);clip(cur.vid,cur.lines[i].s,null)}
$('#hint').onclick=e=>{const d=e.target.dataset;if(d.m){hint('');dim(false);setMode('prac')}else if(d.n){part(after(cur));go(0)}};
$('#tabs').onclick=e=>{const m=e.target.dataset.m;if(m)setMode(m)};
$('#subs').onclick=e=>{const l=e.target.closest('.ln');if(!l)return;const i=+l.dataset.i,b=e.target.closest('.st');if(b){const k=key(cur.id,i);if(S.srs[k])delete S.srs[k];else S.srs[k]={n:0,d:today()+1};save();b.setAttribute('aria-pressed',!!S.srs[k])}
  else if(loop===3&&rng[1]===null){if(rng[0]===null){rng[0]=i;paint();hint('再點最後一句。只要一句就再點它一次。')}else{rng=[Math.min(rng[0],i),Math.max(rng[0],i)];paint();go(rng[0])}}else go(i)};
const paint=()=>$$('.ln').forEach(e=>{const i=+e.dataset.i;e.classList.toggle('in',!!rng&&rng[0]!==null&&i>=rng[0]&&i<=(rng[1]??rng[0]))});
/* 聽模式字幕：長句切成幾個短句輪流出現，早 0.3 秒顯示，唸完就清空 */
const chunks=t=>{const out=[];let c=[];const w=t.split(/\s+/);w.forEach((x,i)=>{const left=w.length-i;if(c.length&&(c.length>=9&&left>2||c.length>=4&&left>2&&(/[,;:.!?—]$/.test(c.at(-1))||c.length>=6&&/^(and|but|so|because|that|which|who|when|where|if|to|with|for|in|on|at|from)$/i.test(x)))){out.push(c.join(' '));c=[]}c.push(x)});out.push(c.join(' '));return out};
const spoken=r=>Math.min(r.e,r.s+words(r.en).length*.55+.8);
function capAt(t){let r;for(const x of cur.lines){if(x.s>t+.3)break;r=x}if(!r||t>spoken(r)+.15)return null;const c=chunks(r.en),all=r.en.length,d=spoken(r)-r.s;let at=r.s,i=0;while(i<c.length-1&&t+.3>=(at+=d*(c[i].length+1)/all))i++;return[c[i],r.zh]}
let capNow='';function caption(t){if(!document.body.classList.contains('dim'))return;const c=capAt(t),h=c?`${S.txt&2?'':`<b>${esc(c[0])}</b>`}${S.txt&1?'':`<span>${esc(c[1])}</span>`}`:'';if(h!==capNow){capNow=h;$('#cap').innerHTML=h}}
/* 聽模式：全黑畫面、螢幕不自動關，重複播放目前的循環範圍 */
let lock;async function awake(){try{lock=await navigator.wakeLock?.request('screen')}catch(e){}}
function dim(on){$('#menu').hidden=true;document.body.classList.toggle('dim',on);$('#dimb').textContent=on?'離開':'聽模式';capNow='';$('#cap').innerHTML='';if(on)awake();else{lock?.release?.().catch(()=>{});lock=null}}
$('#dimb').onclick=()=>{const on=!document.body.classList.contains('dim');if(on){setMode('watch');if(!loop||loop===3&&rng[1]===null){loop=2;rng=null;paint();hint('');dock()}}dim(on);if(on&&!playing())$('#d-pp').click();if(line>=0)mark(line)};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.body.classList.contains('dim'))awake()});
$('#d-prev').onclick=()=>go(line-1);$('#d-next').onclick=()=>go(line+1);
$('#d-pp').onclick=()=>playing()?pause():!over&&line>=0&&P&&vid===cur.vid&&P.playVideo?(P.playVideo(),P.setPlaybackRate(S.spd)):go(0);
/* 選單：點一下列出選項，不用一直切 */
function menu(b,names,now,pick){const m=$('#menu');if(!m.hidden&&m.dataset.b===b.id){m.hidden=true;return}m.dataset.b=b.id;m.hidden=false;m.innerHTML=names.map((n,i)=>`<button aria-pressed="${i===now}">${n}</button>`).join('');[...m.children].forEach((x,i)=>x.onclick=()=>{m.hidden=true;pick(i)})}
$('#d-loop').onclick=()=>menu($('#d-loop'),['不循環','這一句','整段','自選','連續播'],loop,setLoop);
function setLoop(n){if(n===3)dim(false);loop=n;rng=loop===3?[null,null]:null;dock();paint();hint(loop===3?'點你要的第一句，再點最後一句。':'');if((loop===1||loop===2||loop===4)&&line<0)go(0)}
const SPD=[.75,1,1.25,1.5];$('#d-spd').onclick=()=>menu($('#d-spd'),SPD.map(x=>x+'x'),SPD.indexOf(S.spd),i=>{S.spd=SPD[i];save();dock();if(P&&P.setPlaybackRate)P.setPlaybackRate(S.spd)});
$('#d-txt').onclick=()=>menu($('#d-txt'),['中英','只看英文','只看中文','都不看'],S.txt,i=>{S.txt=i;save();dock();capNow=''});
function dock(){$('#d-loop').innerHTML=['不<br>循環','單句<br>循環','整段<br>循環','自選<br>循環','連續<br>播放'][loop];$('#d-loop').setAttribute('aria-pressed',!!loop);$('#d-spd').innerHTML=S.spd+'x<br>速度';$('#d-txt').innerHTML=['中英','英文','中文','不看'][S.txt]+'<br>字幕';$('#subs').className=['','nz','ne','ne nz'][S.txt];$('#d-pp').innerHTML=playing()?ICON.pause:ICON.play}
$('#back').onclick=()=>{dim(false);pause();stopRec();clearTimeout(hintT);$('#les').hidden=true;document.body.classList.remove('les');cur=null;mode='';save();render()};

/* ── 練習：先聽懂，再說出來 ── */
let Q=[],at=0,total=0,tally,review=false;
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const usable=r=>{const n=words(r.en).length;return n>=4&&n<=16&&r.k.length};
/* 好題目：完整的一句、夠長聽得到、語速合理 */
const whole=r=>/^["“'‘]?[A-Z0-9]/.test(r.en)&&/[.!?]["”]?$/.test(r.en)&&r.e-r.s>=1.2&&words(r.en).length/(r.e-r.s)<=4.5;
function pickLines(x){const a=x.lines.map((r,i)=>({r,i})).filter(o=>usable(o.r)),w=a.filter(o=>whole(o.r)),u=w.length>=5?w:a,c=u.filter(o=>o.r.zh),pool=c.length>=5?c:u;
  const fresh=pool.filter(o=>!S.srs[key(x.id,o.i)]),p=fresh.length>=5?fresh:pool;
  if(!known('l')||!known('s')){const s=[...p].sort((a,b)=>a.r.bl-b.r.bl);return [...new Set([.1,.3,.5,.7,.9].map(q=>s[Math.floor(q*(s.length-1))]))].sort((a,b)=>a.i-b.i)}
  const fit=o=>Math.abs(o.r.bs-S.s-.3)-(grammarOf(o.r.en).some(g=>weak(g)>0)?.6:0);
  return p.sort((a,b)=>fit(a)-fit(b)).slice(0,5).sort((a,b)=>a.i-b.i)}
function startLesson(){review=false;const o=pickLines(cur);Q=o.map(({i})=>({t:'l',id:cur.id,i}));o.forEach(({i},n)=>Q.splice(Math.min(2*n+2,Q.length),0,{t:'s',id:cur.id,i}));begin()}
function startReview(){const d=due();if(!d.length)return;openL(d[0][0],'watch');$('#tabs').hidden=true;$('#ttl').textContent='複習';mode='prac';document.body.classList.add('pr');$('#watch').hidden=true;$('#prac').hidden=false;review=true;Q=d.map(([id,i])=>({t:'s',id,i}));begin()}
let streak=0;
/* 句子的開頭：前兩三個字 */
const head=t=>{const w=t.split(/\s+/);return w.slice(0,Math.min(3,Math.max(2,Math.ceil(w.length/3)))).join(' ').replace(/[,.;:!?]+$/,'')};
/* 找其他影片裡開頭相同的短句，換內容再練一次 */
const START=/^(i|you|we|he|she|it|they|there|this|that|what|how|why|where|do|does|did|can|could|would|is|are|have|has|let|if)\b/i;
function opener(q,r){if(!START.test(r.en))return null;const h=norm(head(r.en)),two=norm(r.en.split(/\s+/).slice(0,2).join(' ')),all=[...R.values()].flatMap(x=>x.lines).filter(o=>o.zh&&o.en!==r.en&&whole(o)&&words(o.en).length>=4&&words(o.en).length<=10),hit=p=>all.filter(o=>norm(o.en).startsWith(p+' '));
  let p=h,c=hit(h);if(!c.length){p=two;c=hit(two)}if(!c.length)return null;const o=mix(c)[0];return{t:'s',id:q.id,op:o.en.split(/\s+/).slice(0,p.split(' ').length).join(' '),v:{zh:o.zh,en:o.en,k:o.k}}}
/* 連續兩句說不出來：把還沒考的換成短句 */
function ease(){const used=new Set(Q.map(q=>q.i)),short=cur.lines.map((r,i)=>({r,i})).filter(o=>o.r.zh&&usable(o.r)&&whole(o.r)&&words(o.r.en).length<=7&&!used.has(o.i)).sort((a,b)=>a.r.bs-b.r.bs);let n=0;
  for(const i of new Set(Q.slice(at+1).filter(q=>q.t==='l').map(q=>q.i))){if(!short.length||words(cur.lines[i].en).length<=7)continue;const j=short.shift().i;n++;for(let k=at+1;k<Q.length;k++)if(!Q[k].v&&Q[k].i===i)Q[k]={...Q[k],i:j}}if(n)toast('接下來換短一點的句子')}
function begin(){streak=0;at=0;total=Q.length;tally={l:[0,0],s:[0,0]};card()}
function card(){stopRec();const q=Q[at],el=$('#prac');el.scrollTop=0;if(!q)return finish();cur=L.get(q.id);const r=q.v||cur.lines[q.i];
  const bar=`<div class="pg" role="progressbar" aria-valuemin="0" aria-valuemax="${Q.length}" aria-valuenow="${at}"><i style="width:${at/Q.length*100}%"></i></div>`;
  el.innerHTML=bar+'<div id="c"></div>';q.t==='l'?hear(q,r):say(q,r)}
const next=()=>{pause();at++;card()};
function hide(text,k,fill){let n=-1;return esc(text).replace(/&(?:amp|lt|gt|quot);|[A-Za-z]+(?:['’][A-Za-z]+)*/g,m=>{if(m[0]==='&')return m;n++;return k.includes(n)?fill(m):m})}
/* 聽力：先聽不看字，選中文意思；看了英文只算一半 */
function hear(q,r){const zs=[...new Set(cur.lines.filter(o=>o!==r&&o.zh&&o.zh!==r.zh&&words(o.en).length>=3).map(o=>o.zh))];if(!r.zh||zs.length<3)return cloze(q,r);
  const op=mix([...mix(zs.sort((a,b)=>Math.abs(a.length-r.zh.length)-Math.abs(b.length-r.zh.length)).slice(0,6)).slice(0,3),r.zh]);let tries=0,peek=false;
  $('#c').innerHTML=`<div class="kind">聽</div><p class="big" id="en">這句是什麼意思？</p><div class="row"><button id="re">再聽一次</button><button id="pk">看英文</button></div><div class="opts one">${op.map(z=>`<button>${esc(z)}</button>`).join('')}</div><div id="fb"></div>`;
  $('#re').onclick=()=>{tries++;clip(cur.vid,r.s,r.e)};$('#pk').onclick=()=>{peek=true;$('#en').textContent=r.en;$('#pk').disabled=true};clip(cur.vid,r.s,r.e);
  $$('.opts button').forEach((b,i)=>b.onclick=()=>{const ok=op[i]===r.zh;$$('.opts button').forEach((o,j)=>{o.disabled=true;if(op[j]===r.zh)o.classList.add('ok');else if(o!==b)o.hidden=true});if(!ok)b.classList.add('no');$('#pk').disabled=true;
    score('l',r.bl,ok?(peek?.5:tries>2?.7:1):0);tally.l[ok?0:1]++;$('#en').textContent=r.en;$('#fb').innerHTML='<button class="pri w" id="nx">下一題</button>';$('#nx').onclick=next})}
function cloze(q,r){const ws=words(r.en),k=r.k[Math.floor(Math.random()*Math.min(2,r.k.length))],ans=ws[k].toLowerCase(),bag=new Set();
  cur.lines.forEach(o=>o.k.forEach(j=>{const w=(words(o.en)[j]||'').toLowerCase();if(w&&w!==ans)bag.add(w)}));
  const op=[...bag].sort((a,b)=>Math.abs(a.length-ans.length)-Math.abs(b.length-ans.length)||Math.random()-.5).slice(0,8).sort(()=>Math.random()-.5).slice(0,3).concat(ans).sort(()=>Math.random()-.5);let tries=0;
  $('#c').innerHTML=`<div class="kind">聽</div><p class="big">${hide(r.en,[k],()=>'<s aria-label="空格"></s>')}</p><div class="opts">${op.map(w=>`<button>${esc(w)}</button>`).join('')}</div><button class="w" id="re">再聽一次</button><div id="fb"></div>`;
  $('#re').onclick=()=>{tries++;clip(cur.vid,r.s,r.e)};clip(cur.vid,r.s,r.e);
  $$('.opts button').forEach(b=>b.onclick=()=>{const ok=b.textContent===ans;$$('.opts button').forEach(o=>{o.disabled=true;if(o.textContent===ans)o.classList.add('ok')});if(!ok)b.classList.add('no');
    score('l',r.bl,ok?(tries>2?.6:1):0);tally.l[ok?0:1]++;$('.big').innerHTML=hide(r.en,[k],m=>`<mark>${m}</mark>`);$('#fb').innerHTML=`<p style="margin-top:14px">${esc(r.zh)}</p><button class="pri w" id="nx">下一題</button>`;$('#nx').onclick=next})}
/* 說 */
let rec,recURL,sr;const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function stopRec(){if(rec&&rec.state==='recording')rec.stop();rec=null;if(sr){const x=sr;sr=null;release(x)}}
/* 手機的麥克風一次只能給一個人用：等上一次真的放掉，才開下一次 */
let freed=Promise.resolve();
function release(x){x.onstart=x.onresult=x.onerror=null;freed=new Promise(ok=>{x.onend=ok;setTimeout(ok,800)});try{x.abort()}catch(e){}}
/* 聽你說：中間停頓不會中斷，停 2.5 秒才算說完；手機沒接上會自動再試兩次 */
function listen(btn,ms,done,fail){let tries=0;
  const count=c=>{S.mic[c]=(S.mic[c]||0)+1;save()};
  const start=async()=>{await freed;if(!btn.isConnected)return;const x=sr=new SR();let heard='',err='',tm;x.lang='en-US';x.interimResults=true;x.continuous=true;
    const after=(s,f)=>{clearTimeout(tm);tm=setTimeout(()=>sr===x&&f(),s)};
    const settle=()=>{if(sr!==x)return;clearTimeout(tm);sr=null;release(x);
      if(heard){count('ok');return done(heard)}const c=err||'no-speech';count(c);
      if(tries<2&&!btn.stopped&&!['no-speech','not-allowed'].includes(c)){tries++;ms('麥克風沒接上，再試一次，先不要說…');return setTimeout(start,600)}fail(c)};
    const stop=()=>{try{x.stop()}catch(e){}after(1500,settle)};btn.finish=stop;
    x.onstart=()=>{ms('請說…說完停一下就好');after(9000,stop)};
    x.onresult=e=>{let s='';for(const q of e.results){const v=q[0].transcript.trim();s=v.toLowerCase().startsWith(s.toLowerCase())?v:s+' '+v}heard=s.trim();ms(heard);after(2500,stop)};
    x.onerror=e=>{err=e.error;after(500,settle)};x.onend=settle;
    after(3500,()=>{err='timeout';settle()});try{x.start()}catch(e){err='start';settle()}};
  start()}
const norm=w=>w.toLowerCase().replace(/’/g,"'");
const LONG={"i'm":'i am',"you're":'you are',"we're":'we are',"they're":'they are',"it's":'it is',"that's":'that is',"he's":'he is',"she's":'she is',"what's":'what is',"there's":'there is',"don't":'do not',"doesn't":'does not',"didn't":'did not',"can't":'can not',"cannot":'can not',"won't":'will not',"isn't":'is not',"wasn't":'was not',"i've":'i have',"we've":'we have',"i'll":'i will',"i'd":'i would',"gonna":'going to',"wanna":'want to'};
const flat=t=>words(t).flatMap((w,i)=>(LONG[norm(w)]||norm(w)).split(' ').map(x=>[x,i]));
/** 比對說出的字：回傳對上的比例與漏掉的字序 */
function match(want,got){const a=flat(want),b=flat(got).map(x=>x[0]),m=[...Array(a.length+1)].map(()=>Array(b.length+1).fill(0));
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)m[i][j]=a[i][0]===b[j]?m[i+1][j+1]+1:Math.max(m[i+1][j],m[i][j+1]);
  const miss=new Set();let i=0,j=0;while(i<a.length){if(j<b.length&&a[i][0]===b[j]){i++;j++}else if(j<b.length&&m[i][j+1]>=m[i+1][j])j++;else miss.add(a[i++][1])}return{p:a.length?m[0][0]/a.length:0,miss:[...miss]}}
function say(q,r){const again=q.again,ask=again?hide(r.en,r.k.slice(0,again),()=>'<s aria-label="空格"></s>'):esc(r.zh);
  $('#c').innerHTML=`<div class="kind s">${again?'換個方式，再說一次整句':q.op?'同樣的開頭，換一句':q.v?'同一個文法，換一句':r.zh?'用英文說出來，意思對就算':'聽完，不看字說一遍'}</div><p class="big">${ask||'・・・'}</p>${again?`<p class="mut">${esc(r.zh)}</p>`:''}${q.op?`<p>${esc(q.op)} …</p>`:q.v?`<p class="mut">${esc(G[q.g].name)}</p>`:''}<p id="hp" class="why o" hidden></p>
   ${S.quiet?'<p class="mut">安靜模式：在心裡把整句說完，再看答案。</p>':`${SR?'<button class="pri s w" id="sp">說給它聽，自動對答案</button><div style="height:8px"></div>':''}${navigator.mediaDevices&&window.MediaRecorder?`<button class="w ${SR?'':'pri s'}" id="rc">錄下來自己比對</button><div style="height:8px"></div>`:''}`}
   <div class="row">${!again&&!q.op&&r.zh?'<button id="tip">給我提示</button>':''}<button id="sh">看答案</button></div><button class="bare mut" id="qt">${S.quiet?"改成可以出聲":"不方便出聲？開安靜模式"}</button><p id="ms" class="mut" role="status" style="margin-top:10px"></p>`;
  if(!r.zh&&!again)sound(r);else pause();
  let tip=0;if($('#tip'))$('#tip').onclick=()=>{tip++;$('#hp').hidden=false;$('#hp').innerHTML=tip===1?`開頭是：<b>${esc(head(r.en))} …</b>`:hide(r.en,r.k.slice(0,Math.min(3,Math.floor(words(r.en).length/2))),()=>'<s aria-label="空格"></s>');if(tip===1)$('#tip').textContent='再多給一點';else $('#tip').disabled=true};
  const show=(m)=>{stopRec();$('#c').innerHTML=`<div class="kind s">答案</div><p class="big">${hide(r.en,m?m.miss:[],w=>`<span class="miss">${w}</span>`)}</p><p class="mut">${esc(r.zh)}</p>${m?`<p>它聽到：${esc(m.heard)||'（沒聽清楚）'}</p><p class="mut">${m.miss.length?'紅字是和原句不同的字。意思對、只是用字不同，就選「說得出來」。':'整句都對上了。'}</p>`:''}<div class="row"><button id="re">聽原音</button>${recURL?'<button id="me">聽我的</button>':''}</div>
     ${tip>1&&!q.v?'<p class="mut" style="margin-top:12px">這句還不熟，明天會再考一次。</p>':''}<div class="rate">${tip>1?'<button data-g="0">繼續</button>':`<button data-g="0">說不出來<small>只講得出幾個字</small></button><button data-g=".5">${tip?'靠提示說出來':'卡卡的'}<small>${tip?'有說完整句':'停很久或有錯'}</small></button>${tip?'':'<button data-g="1">說得出來<small>一次說完，意思對</small></button>'}`}</div>`;
    if(m){const g=m.p>=.85&&!tip?'1':m.p>=.5?'.5':'0';$(`.rate [data-g="${g}"]`)?.classList.add('sg')}
    $('#re').onclick=()=>sound(r);if(recURL)$('#me').onclick=()=>{pause();new Audio(recURL).play()};sound(r);
    $$('.rate button').forEach(b=>b.onclick=()=>{const g=+b.dataset.g;const gs=q.op?[]:q.v?[q.g]:grammarOf(r.en);let op=null;if(!again){gs.forEach(x=>{const o=S.gr[x]||=[0,0];o[g===1?0:1]++});tally.s[g===1?0:1]++;if(q.v)save();else{score('s',r.bs,g,S.quiet?.5:1);plan(q.id,q.i,g)}
        if(!q.v){streak=g?0:streak+1;if(streak>=2&&!review){streak=0;ease()}if(g<1&&tip)op=opener(q,r)}
        if(op)Q.splice(Math.min(at+2,Q.length),0,op);else if(g<1&&!q.v&&gs[0])Q.splice(Math.min(at+2,Q.length),0,variant(q.id,gs[0],G[gs[0]].ex[Math.floor(Math.random()*2)]))}
      if(g<1&&(again||0)<(q.v?1:3))Q.splice(Math.min(at+2,Q.length),0,{...q,t:'s',again:(again||0)+1});if(g<1&&!again)repeat(r,gs[0],op);else next()})};
  recURL=null;$('#sh').onclick=()=>show();$('#qt').onclick=()=>{S.quiet=!S.quiet;save();stopRec();say(q,r)};
  const ms=t=>{if($('#ms'))$('#ms').textContent=t};
  if($('#sp'))$('#sp').onclick=()=>{const b=$('#sp');if(b.busy){b.stopped=true;b.finish?.();return}pause();b.busy=true;b.stopped=false;b.textContent='說完了';ms('準備麥克風…');
     listen(b,ms,h=>show({...match(r.en,h),heard:h}),c=>{b.busy=false;b.textContent='說給它聽，自動對答案';ms(c==='no-speech'?'沒聽到聲音，靠近一點再試一次。':c==='not-allowed'?'沒有麥克風或語音辨識的權限。到 iPhone 設定允許後再試。':`這次沒接上（${c}）。再按一次，或改用錄音。`)})};
  if($('#rc'))$('#rc').onclick=async()=>{if(rec){rec.stop();return}stopRec();pause();await freed;let st;try{st=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){return ms(e.name==='NotAllowedError'?'沒有麥克風權限。可以直接看答案，或到設定允許麥克風。':'麥克風還在忙，過一秒再按一次。')}
     if(Q[at]!==q||!$('#rc'))return st.getTracks().forEach(t=>t.stop());const ch=[],R=rec=new MediaRecorder(st);R.ondataavailable=e=>ch.push(e.data);R.onstop=()=>{st.getTracks().forEach(t=>t.stop());if(rec!==R)return;rec=null;recURL=URL.createObjectURL(new Blob(ch,{type:R.mimeType}));show()};R.start();$('#rc').textContent='停止並比對';ms('錄音中…')}}
function repeat(r,g,op){pause();$('#c').innerHTML=`<div class="kind s">跟著說一次</div><p class="big">${op?`<mark>${esc(head(r.en))}</mark>`+esc(r.en.slice(head(r.en).length)):hide(r.en,r.k.slice(0,2),m=>`<mark>${m}</mark>`)}</p><p class="mut">${esc(r.zh)}</p>${op?'<p class="why o">先把開頭唸順。開頭說得出來，後面就容易接下去。</p>':g?`<p class="why o"><b>${esc(G[g].name)}</b><br>${esc(G[g].tip)}</p>`:''}<button class="w" id="re">再聽一次</button><div style="height:8px"></div><button class="pri s w" id="nx">說好了</button><p class="mut" style="margin-top:12px">等一下會挖掉幾個字，再考你同一句${op?'，也會用同樣的開頭換一句':g?'，也會用同一個文法換一句':''}。</p>`;$('#re').onclick=()=>sound(r);sound(r);$('#nx').onclick=next}
function finish(){pause();if(!review){S.last=cur.vid;S.heard[cur.id]=1;S.done[cur.id]=(S.done[cur.id]||0)+1}save();const nx=!review&&L.get(cur.vid+'.'+(cur.n+1)),[lo,ln]=tally.l,[so,sn]=tally.s;
  $('#prac').innerHTML=`<h1>${review?(review==='gram'?'這個文法練完了':'複習完成'):'這輪練完了'}</h1>${ruler()}${review?'':`<p>聽：${lo+ln} 題對 ${lo} 題</p>`}<p>說：${so+sn} 句說得出 ${so} 句</p><p class="mut">${sn?review==='gram'?'這個文法之後會優先出現。':`卡住的 ${sn} 句明天會再出現。`:'這幾句過幾天再考你一次。'}</p>${nx?`<button class="pri w" id="nxp">看下一段</button><div style="height:8px"></div>`:''}<button class="w ${nx?'':'pri'}" id="fin">回到今天</button>${review?'':'<div style="height:8px"></div><button class="w" id="more">同一支再練五句</button>'}`;
  if(nx)$('#nxp').onclick=()=>{setMode('watch');part(nx);go(0)};$('#fin').onclick=()=>{view='home';$('#back').click()};if($('#more'))$('#more').onclick=startLesson}

/* ── 啟動：在電腦上開會自動讀同資料夾的 lessons.json ── */
(async()=>{dock();try{await loadAll()}catch(e){toast('這個瀏覽器不能存字幕，請關閉無痕模式')}
  if(PC)try{const r=await fetch('../lessons.json',{cache:'no-store'});if(r.ok){const ls=(await r.json()).lessons.filter(good);const d=await db,t=d.transaction('l','readwrite');for(const id of R.keys())if(!ls.some(x=>x.id===id))t.objectStore('l').delete(id);await put(ls);await loadAll()}}catch(e){}
  render();if(!PC)check()})();
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!PC)check()});
