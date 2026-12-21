'use strict';
const $=id=>document.getElementById(id), app=$('app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const modes={reader:{name:'Beginner',zh:'童話故事練習'},teller:{name:'Experienced Storyteller',zh:'主題故事挑戰'},master:{name:'Story Master',zh:'我的故事舞台'}};
const genres={All:'全部',Fantasy:'奇幻',Mystery:'懸疑',Adventure:'冒險',Romance:'浪漫'};
const hints=['Introduce the characters. 介紹角色，讓聽眾準備好。','Pause between ideas. 在句意之間適度停頓。','Show the mood. 用語調營造情緒。','Give characters different voices. 嘗試角色聲音變化。','Build suspense. 在關鍵情節前適度停頓。','Finish clearly. 用自然、有力的語調結束。'];
let artReady=false, view='home', mode='reader', genre='All', search='', session=null, page=0, showScript=true, recording=null, phase='idle', timerId, started=0, worker, modelState='尚未載入本機模型', modelReady=false, modelProgress=0, req=0, pending=new Map(), audioUrls=[], toastTimer, dbPromise, testBlob=null, masterText='', masterTitle='', busy=false;
function toast(t){$('toast').textContent=t;$('toast').style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').style.display='none',3000);}
function art(i){const x=(i%4)*100/3,y=Math.floor(i/4)*100/3;return '<div class="art '+(artReady?'has-art':'')+'" style="--ax:'+x+'%;--ay:'+y+'%" aria-hidden="true"></div>';}
function cleanup(){for(const u of audioUrls)URL.revokeObjectURL(u);audioUrls=[];if('speechSynthesis' in window)speechSynthesis.cancel();}
function render(html){cleanup();app.innerHTML=html;window.scrollTo({top:0,behavior:'instant'});}
function on(id,fn){const el=$(id);if(el)el.onclick=fn;}
function canLeave(){if(phase!=='idle'||busy){toast('請先完成目前的錄音或辨識。');return false;}return true;}
function duration(s){s=Math.max(0,Math.floor(s||0));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');}
function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('storytelling-studio',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});return dbPromise;}
async function tx(action){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('sessions','readwrite'),s=t.objectStore('sessions');let r=action(s);t.oncomplete=()=>resolve(r?.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
async function save(){if(!session)return;try{await tx(s=>s.put(session));}catch(e){toast('本機儲存失敗：請先下載目前的練習紀錄。');}}
function home(){if(!canLeave())return;view='home';render('<section class="hero"><div><p class="eyebrow">English storytelling practice</p><h1>Every story<br>deserves a voice.</h1><p class="lead">從熟悉的童話，到自己的故事。聽一聽、說一說、重聽錄音，讓每一次練習都更有自信。</p><p class="mini sub">本機錄音 · 語速與停頓分析 · 個人化 AI 回饋</p></div>'+art(14)+'</section><h2>Choose your level</h2><div class="grid">'+modeCard('reader',0,'LEVEL 1','10 個經典童話故事','逐頁閱讀、聽示範、錄音和重錄。','')+modeCard('teller',10,'LEVEL 2','20 個原創主題故事','奇幻、懸疑、冒險、浪漫。完整段落演練。','purple')+modeCard('master',15,'LEVEL 3','用自己的故事說書','自己的故事文字、文件或照片。外部 AI 教練引導。','gold')+'</div><div class="note section-title"><strong>使用前提醒：</strong>建議使用 Chrome / Edge / Safari 並準備耳機。第一次載入本機 Whisper 模型需網路及裝置空間。你也可以先不載入模型，直接錄音與回放。請勿在共用裝置留下個人資料。</div>');
for(const k of Object.keys(modes))on('mode-'+k,()=>{mode=k;if(k==='master')master();else{genre='All';search='';choose();}});}
function modeCard(k,a,level,title,desc,cls){return '<article class="card mode">'+art(a)+'<div class="pad"><span class="tag '+cls+'">'+level+'</span><h3>'+modes[k].name+'</h3><strong>'+title+'</strong><p class="sub">'+desc+'</p><button class="btn" id="mode-'+k+'">開始練習 →</button></div></article>';}
function choose(){if(!canLeave())return;view='choose';const reader=mode==='reader';const list=reader?STORIES:CHALLENGES;render('<button id="back" class="quiet">← 回首頁</button><div class="toolbar"><div><p class="eyebrow">'+(reader?'Level 1 · Page by page':'Level 2 · Full paragraph')+'</p><h2>'+modes[mode].name+'</h2><p class="sub">'+(reader?'選擇你熟悉的故事，每一頁獨立練習。':'選擇你喜歡的類型，完整說出一篇故事。')+'</p></div><button class="btn" id="random">隨機挑戰 ✦</button></div>'+(!reader?'<div class="tabs">'+Object.entries(genres).map(([k,v])=>'<button class="outline '+(genre===k?'active':'')+'" data-genre="'+k+'">'+k+(k==='All'?'':' · '+v)+'</button>').join('')+'</div>':'')+'<div class="toolbar"><input id="search" class="search" placeholder="搜尋故事名稱" value="'+esc(search)+'"><span id="storyCount" class="sub"></span></div><div id="storyGrid" class="grid story-grid"></div>');on('back',home);document.querySelectorAll('[data-genre]').forEach(b=>b.onclick=()=>{genre=b.dataset.genre;choose();});$('search').oninput=e=>{search=e.target.value;drawList();};function filtered(){return list.filter(s=>(reader||genre==='All'||s.genre===genre)&&((s.title+' '+(s.zh||'')).toLowerCase().includes(search.toLowerCase())));}
function drawList(){const l=filtered();$('storyCount').textContent=l.length+' 篇故事';$('storyGrid').innerHTML=l.length?l.map(s=>'<button class="story-card" data-index="'+list.indexOf(s)+'">'+art(s.art)+'<div class="pad"><h3>'+esc(s.title)+'</h3><div class="sub mini">'+esc(s.zh||s.genre)+' · '+(reader?s.pages.length+' pages':s.text.split(/\s+/).length+' words')+'</div></div></button>').join(''):'<p class="empty">沒有符合的故事。</p>';document.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>start(list[Number(b.dataset.index)]));}
drawList();on('random',()=>{const l=filtered();if(l.length)start(l[Math.floor(Math.random()*l.length)]);else toast('沒有符合的故事。');});}
function start(story){session={id:crypto.randomUUID?.()||String(Date.now()),mode,title:story.title,art:story.art,pages:story.pages||[story.text],created:Date.now(),attempts:{},complete:false};page=0;showScript=true;testBlob=null;practice();}
function current(){return session.attempts[page];}
function practice(){if(!session)return home();view='practice';const total=session.pages.length, a=current();render('<div class="toolbar"><button id="back" class="quiet">← 故事選單</button><span class="tag">'+modes[session.mode].name+'</span><button id="finish" class="outline">完成／查看報告 →</button></div><h2>'+esc(session.title)+'</h2><div class="practice"><div><div class="book">'+art(session.art)+'<div class="pad row spread"><strong>'+(total===1?'Full Story':'Page '+(page+1)+' / '+total)+'</strong><label class="check"><input id="show" type="checkbox" '+(showScript?'checked':'')+'> 顯示原稿</label></div><div id="script" class="script '+(total===1?'long-script':'')+'">'+(showScript?esc(session.pages[page]):'<div class="hidden-script">Tell the story in your own words.</div>')+'</div></div><div class="toolbar"><button id="prev" class="outline" '+(page===0?'disabled':'')+'>← Previous</button><button id="listen" class="outline">🔊 Listen</button><button id="next" class="btn" '+(page===total-1?'disabled':'')+'>Next →</button></div>'+(total>1?'<div class="steps">'+session.pages.map((_,i)=>'<button aria-label="Page '+(i+1)+'" data-page="'+i+'" class="'+(i===page?'active ':'')+(session.attempts[i]?'done':'')+'">'+(i+1)+'</button>').join('')+'</div>':'')+'<div class="note">✦ '+esc(total===1?'Tell the whole story. Focus on pacing, expression and transitions. 練習完整故事，注意語速、情緒及情節轉折。':hints[page%hints.length])+'</div></div><aside><div class="box"><h3>Microphone check</h3><p class="sub mini">第一次練習建議先試錄 5 秒。</p><button id="micTest" class="outline">🎙 試錄 5 秒</button><div id="micPlayback"></div></div><div class="box"><div class="row spread"><h3>Local AI</h3><span id="modelStatus" class="mini sub"></span></div><progress id="progress" max="100" value="0" hidden></progress><button id="load" class="outline">載入本機模型</button><p class="mini sub">可略過。錄音後可自行啟動辨識。</p></div><div class="box controls"><div id="recordStatus" class="status">Ready to tell your story?</div><div id="clock" class="timer">00:00</div><button id="record" aria-label="Start recording" class="rec">●</button><p id="recordLabel" class="sub">開始錄音</p><div id="recorded"></div></div></aside></div>');
$('show').onchange=e=>{showScript=e.target.checked;$('script').innerHTML=showScript?esc(session.pages[page]):'<div class="hidden-script">Tell the story in your own words.</div>';};
on('back',()=>{if(!canLeave())return;choose();});on('finish',async()=>{if(!canLeave())return;session.complete=true;await save();report(session);});on('prev',()=>go(page-1));on('next',()=>go(page+1));document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(+b.dataset.page));on('listen',speak);on('record',()=>phase==='recording'?stopRecording():startRecording(false));on('micTest',()=>phase==='testing'?stopRecording():startRecording(true));on('load',async()=>{try{await loadModel();}catch(e){toast('模型載入失敗，可繼續錄音。');}});drawRecorded();updateModel();if(testBlob)$('micPlayback').innerHTML=audioMarkup(testBlob);}
function go(i){if(!canLeave()||i<0||i>=session.pages.length)return;page=i;practice();}
function speak(){if(phase!=='idle')return toast('請先停止錄音。');if(!('speechSynthesis' in window))return toast('此裝置不支援示範朗讀。');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(session.pages[page]);u.lang='en-US';u.rate=.84;const v=speechSynthesis.getVoices().find(x=>x.lang==='en-US'&&x.localService)||speechSynthesis.getVoices().find(x=>x.lang==='en-US');if(v)u.voice=v;speechSynthesis.speak(u);}
function audioMarkup(blob){let url=URL.createObjectURL(blob);audioUrls.push(url);return '<audio controls preload="metadata" src="'+url+'"></audio>';}
function updateModel(){if(!$('modelStatus'))return;$('modelStatus').textContent=modelState;$('progress').hidden=modelReady||!modelProgress;$('progress').value=modelProgress;$('load').disabled=modelReady||busy;$('load').textContent=modelReady?'模型已就緒':'載入本機模型';}
function getWorker(){if(worker)return worker;worker=new Worker('whisper-worker.js',{type:'module'});worker.onmessage=({data:d})=>{if(d.type==='progress'){if(d.status==='progress'&&Number.isFinite(d.progress))modelProgress=d.progress;modelState='下載／初始化中…';updateModel();return;}const p=pending.get(d.id);if(!p)return;pending.delete(d.id);clearTimeout(p.timeout);if(d.type==='error')p.reject(new Error(d.message));else p.resolve(d);};worker.onerror=()=>{for(const p of pending.values()){clearTimeout(p.timeout);p.reject(new Error('模型工作程序無法載入。'));}pending.clear();worker?.terminate();worker=null;modelReady=false;modelState='模型載入失敗';updateModel();};return worker;}
function send(type,samples){return new Promise((resolve,reject)=>{const id=++req;const w=getWorker();const timeout=setTimeout(()=>{pending.delete(id);w.terminate();worker=null;modelReady=false;reject(new Error('處理逾時，請重試。'));},300000);pending.set(id,{resolve,reject,timeout});w.postMessage({id,type,samples},samples?[samples.buffer]:[]);});}
async function loadModel(){if(modelReady)return;if(busy)throw Error('模型處理中');busy=true;modelState='正在載入…';updateModel();try{await send('load');modelReady=true;modelState='Whisper 已就緒';}catch(e){modelState='模型載入失敗，請重試';throw e;}finally{busy=false;updateModel();}}
function stopStream(){if(recording?.stream)recording.stream.getTracks().forEach(t=>t.stop());}
async function startRecording(test){if(phase!=='idle'||busy)return toast('目前正在處理，請稍候。');if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast('錄音需要 HTTPS 及支援麥克風的瀏覽器。');phase='requesting';$('recordStatus').textContent='請允許麥克風權限…';if('speechSynthesis' in window)speechSynthesis.cancel();let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(x=>MediaRecorder.isTypeSupported(x));const mr=new MediaRecorder(stream,mime?{mimeType:mime}:undefined),chunks=[];recording={mr,stream,chunks,test};mr.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};mr.onerror=()=>{stopStream();clearInterval(timerId);recording=null;phase='idle';practice();toast('錄音發生錯誤，請重試。');};mr.onstop=()=>finishRecording();started=Date.now();mr.start(1000);phase=test?'testing':'recording';$('recordStatus').textContent=test?'試錄中…':'Recording…';$('record').classList.toggle('recording',!test);$('record').textContent=test?'●':'■';$('recordLabel').textContent=test?'試錄中':'停止並儲存';$('micTest').textContent=test?'停止試錄':'🎙 試錄 5 秒';timerId=setInterval(()=>{const t=(Date.now()-started)/1000;$('clock').textContent=duration(t);if(t>=(test?5:180))stopRecording();},200);}catch(e){stream?.getTracks().forEach(t=>t.stop());phase='idle';recording=null;practice();toast('無法錄音：請確認麥克風權限與裝置。');}}
function stopRecording(){if(!recording||!['recording','testing'].includes(phase))return;phase='stopping';clearInterval(timerId);if(recording.mr.state!=='inactive')recording.mr.stop();}
async function finishRecording(){
  if(!recording)return;const {mr,chunks,test}=recording;const seconds=Math.max(.1,(Date.now()-started)/1000),blob=new Blob(chunks,{type:mr.mimeType||chunks[0]?.type||'audio/webm'});stopStream();recording=null;phase='idle';
  if(!blob.size){practice();return toast('沒有錄到聲音，請重試。');}if(test){testBlob=blob;practice();return;}
  const old=current(),a={blob,seconds,text:'',attempts:(old?.attempts||0)+1,status:'尚未辨識',date:Date.now()};session.attempts[page]=a;
  phase='analyzing';if($('recordStatus'))$('recordStatus').textContent='正在本機分析音量…';
  try{a.localAudio=analyzePCM(await toPCM(blob));}catch(e){a.localAudio=null;}
  await save();phase='idle';practice();toast('錄音已儲存。');
  if(modelReady)await transcribe();
}
// Deterministic, local practice indicators (not language or pronunciation scores).
function words(text){return String(text||'').toLowerCase().replace(/[’‘]/g,"'").match(/[a-z]+(?:'[a-z]+)*/g)||[];}
function compareWords(reference,transcript){
  const ref=words(reference), heard=words(transcript), n=ref.length,m=heard.length;
  if(!n||!m)return null;
  // Levenshtein alignment, prioritizing exact matches, bounded to prevent excessive memory.
  if(n*m>2000000)return null;
  const dp=Array.from({length:n+1},()=>new Uint32Array(m+1));
  for(let i=0;i<=n;i++)dp[i][0]=i;
  for(let j=0;j<=m;j++)dp[0][j]=j;
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(ref[i-1]===heard[j-1]?0:1));
  const differences=[];let i=n,j=m,matched=0,inserted=0;
  while(i||j){
    if(i&&j&&ref[i-1]===heard[j-1]&&dp[i][j]===dp[i-1][j-1]){matched++;i--;j--;}
    else if(i&&j&&dp[i][j]===dp[i-1][j-1]+1){differences.push({expected:ref[i-1],heard:heard[j-1],index:i});i--;j--;}
    else if(i&&dp[i][j]===dp[i-1][j]+1){differences.push({expected:ref[i-1],heard:null,index:i});i--;}
    else {inserted++;j--;}
  }
  return {matched,referenceCount:n,heardCount:m,matchPercent:Math.round(matched/n*100),inserted,differences:differences.reverse()};
}
function analyzePCM(samples,rate=16000){
  const frame=Math.max(1,Math.round(rate*.025)),levels=[];
  for(let i=0;i<samples.length;i+=frame){
    let sum=0,len=Math.min(frame,samples.length-i);
    for(let j=0;j<len;j++){const v=samples[i+j];sum+=v*v;}
    levels.push(Math.sqrt(sum/len));
  }
  if(!levels.length)return null;
  const sorted=levels.slice().sort((a,b)=>a-b),q=p=>sorted[Math.floor((sorted.length-1)*p)];
  const high=q(.95), noise=q(.2),threshold=Math.max(.003,Math.min(high*.28,Math.max(noise*2.5,high*.08)));
  const active=levels.map(v=>v>=threshold),first=active.indexOf(true),last=active.lastIndexOf(true);
  const durationSec=samples.length/rate,pauses=[],unit=frame/rate;
  // Count only interior low-energy runs, not initial or trailing silence.
  if(first>=0&&last>first)for(let i=first;i<=last;){
    if(active[i]){i++;continue;}let j=i+1;while(j<=last&&!active[j])j++;
    if((j-i)*unit>=.65)pauses.push({start:+(i*unit).toFixed(2),end:+(j*unit).toFixed(2),seconds:+((j-i)*unit).toFixed(2)});
    i=j;
  }
  const size=Math.min(80,levels.length),bars=Array.from({length:size},(_,i)=>{
    const lo=Math.floor(i*levels.length/size),hi=Math.max(lo+1,Math.floor((i+1)*levels.length/size));
    let peak=0;for(let k=lo;k<hi;k++)peak=Math.max(peak,levels[k]);
    const t=((lo+hi)/2)*unit;
    return {level:Math.round(Math.min(1,peak/Math.max(high,.003))*100),pause:pauses.some(p=>t>=p.start&&t<p.end)};
  });
  const quiet=high<.006||first<0;
  return {durationSec:+durationSec.toFixed(2),pauses:quiet?[]:pauses,bars,quiet,version:1};
}
function statsFor(a,reference){
  if(!a)return null;const audio=a.localAudio||null,alignment=compareWords(reference,a.text);
  const recordedSeconds=audio?.durationSec>0?audio.durationSec:a.seconds;
  const wordCount=words(a.text).length;
  const wpm=wordCount&&recordedSeconds>=2&&!audio?.quiet?Math.round(wordCount*60/recordedSeconds):null;
  return {audio,alignment,recordedSeconds,wordCount,wpm};
}
function localMetrics(a,reference){
  const s=statsFor(a,reference);if(!s)return '';
  const {audio,alignment,wpm,wordCount}=s;
  const metric=(label,value,detail)=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
  let html='<section class="local-metrics"><h4>Practice Insights <span>本機分析</span></h4><div class="metric-grid">'+
    metric('估計語速',wpm===null?'—':wpm+' WPM',wordCount?wordCount+' 個辨識詞 / 全程時間':'等待語音轉錄')+
    metric('長停頓',!audio||audio.quiet?'—':audio.pauses.length+' 次','內部低音量 ≥ 0.65 秒')+
    metric('原稿詞序符合度',alignment?alignment.matchPercent+'%':'—',alignment?alignment.matched+' / '+alignment.referenceCount+' 個原稿詞對應':'等待語音轉錄')+
    metric('錄音長度',duration(s.recordedSeconds),'包含前後及中間停頓')+'</div>';
  if(audio){
    html+='<div class="wave-caption"><strong>Audio activity</strong><span>'+duration(s.recordedSeconds)+'</span></div><div class="wave" role="img" aria-label="音量活動圖，黃色表示長低音量區間">'+audio.bars.map(b=>'<i class="'+(b.pause?'wave-pause':'')+'" style="height:'+Math.max(3,b.level)+'%"></i>').join('')+'</div><div class="wave-caption"><span>綠色：音量活動　黃色：長低音量</span><span>非語音偵測</span></div>';
    if(audio.quiet)html+='<div class="note">錄音音量偏低，無法可靠判讀停頓。請確認麥克風並重聽。</div>';
    else if(audio.pauses.length)html+='<p class="mini pause-list">重聽位置：'+audio.pauses.slice(0,8).map(p=>esc(duration(p.start))+'（約 '+p.seconds.toFixed(1)+' 秒）').join('、')+(audio.pauses.length>8?'⋯':'')+'</p>';
  }else html+='<p class="mini sub">尚無音量分析資料。可在練習頁點選「本機音訊分析」。</p>';
  if(alignment){
    html+='<div class="review-words"><strong>Words to Review · 建議重聽</strong>';
    if(alignment.differences.length)html+='<div class="word-chips">'+alignment.differences.slice(0,16).map(d=>'<span title="'+esc('辨識為：'+(d.heard||'未對應')+'；原稿第 '+d.index+' 詞')+'">'+esc(d.expected)+' <small>→ '+esc(d.heard||'未對應')+'</small></span>').join('')+'</div>'+(alignment.differences.length>16?'<p class="mini">完整差異見文字報告。</p>':'');
    else html+='<p class="mini sub">所有原稿詞都有對應。仍請重聽確認發音。</p>';
    if(alignment.inserted)html+='<p class="mini sub">另外有 '+alignment.inserted+' 個未對應原稿的辨識詞。</p>';
    html+='</div>';
  }
  return html+'<p class="mini insight-note">這些是練習線索，不是發音分數。Whisper 可能誤辨、漏字或修正口語；若是自由說故事，原稿差異十分正常。長停頓也可能是有意的表現技巧。</p></section>';
}
function metricsText(a,ref){
  const s=statsFor(a,ref);if(!s)return '未練習';
  const {audio,alignment,wpm,wordCount}=s;
  let out='錄音全長 '+s.recordedSeconds.toFixed(1)+' 秒；辨識詞數 '+wordCount+'；估計 WPM '+(wpm??'未取得')+'（含所有停頓）。';
  if(audio)out+=audio.quiet?' 音量過低，停頓不可靠。':' 內部低音量 ≥0.65秒：'+audio.pauses.length+' 次；位置（秒） '+(audio.pauses.map(p=>p.start+'–'+p.end).join(', ')||'無')+'。非語音偵測。';
  else out+=' 未取得音量分析。';
  if(alignment)out+=' 原稿詞序符合度 '+alignment.matchPercent+'%（'+alignment.matched+'/'+alignment.referenceCount+'，非發音準確率）；原稿→辨識差異：'+(alignment.differences.map(d=>d.expected+'→'+(d.heard||'未對應')).join('、')||'無')+'；額外辨識詞 '+alignment.inserted+'。';
  else out+=' 未取得原稿比對。';
  return out;
}
async function analyzeCurrent(){
  const a=current();if(!a||phase!=='idle'||busy)return;
  phase='analyzing';drawRecorded();
  try{a.localAudio=analyzePCM(await toPCM(a.blob));toast('本機音訊分析完成');}
  catch(e){toast('音訊分析失敗，錄音仍保留。');}
  finally{await save();phase='idle';drawRecorded();}
}

function drawRecorded(){
  const a=current(),target=$('recorded');if(!target)return;if(!a){target.innerHTML='<p class="mini sub">尚未錄音</p>';return;}
  const locked=phase!=='idle'||busy?' disabled':'';
  target.innerHTML='<div class="row spread"><strong>My Recording</strong><span class="mini sub">'+duration(a.seconds)+' · 第 '+a.attempts+' 次</span></div>'+audioMarkup(a.blob)+'<div class="status">'+esc(a.status)+'</div><div class="transcript" style="text-align:left">'+esc(a.text||'尚無辨識文字')+'</div><div class="toolbar"><button id="transcribe" class="outline"'+locked+'>AI 語音轉文字</button><button id="dlAudio" class="quiet">下載錄音</button></div>'+localMetrics(a,session.pages[page])+(a.localAudio?'':'<button id="analyzeAudio" class="outline"'+locked+'>本機音訊分析</button>')+'<div class="mini sub">再次錄音會取代本頁的上一份錄音。</div>';
  on('transcribe',transcribe);on('analyzeAudio',analyzeCurrent);on('dlAudio',()=>download(a.blob,'story-'+(page+1)+'.'+ext(a.blob)));
}
function ext(b){return b?.type?.includes('mp4')?'m4a':b?.type?.includes('ogg')?'ogg':'webm';}
async function toPCM(blob){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('瀏覽器不支援音訊解碼');const ac=new AC();try{const decoded=await ac.decodeAudioData(await blob.arrayBuffer());const off=new OfflineAudioContext(1,Math.ceil(decoded.duration*16000),16000);const src=off.createBufferSource();src.buffer=decoded;src.connect(off.destination);src.start();const rendered=await off.startRendering();return new Float32Array(rendered.getChannelData(0));}finally{await ac.close().catch(()=>{});}}
async function transcribe(){const a=current();if(!a||phase!=='idle'||busy)return;if(!modelReady){try{await loadModel();}catch(e){a.status='模型無法載入；錄音仍保留';await save();drawRecorded();return;}}phase='transcribing';a.status='辨識中…';drawRecorded();try{const pcm=await toPCM(a.blob);if(!a.localAudio)a.localAudio=analyzePCM(pcm);const result=await send('run',pcm);a.text=result.text||'';a.status=a.text?'辨識完成（請重聽核對）':'未辨識到文字';}catch(e){a.status='辨識失敗：'+String(e.message||e).slice(0,180);modelState=modelReady?'Whisper 已就緒':'模型需要重新載入';}finally{await save();phase='idle';drawRecorded();updateModel();}}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
const rubric=`請使用 Storytelling Performance Rubric（英語說書表現評量規準），不是正式英檢或創作能力評量。先以繁體中文簡要解釋四項：1. Pronunciation 發音：單字發音、音節、重音與可理解性；2. Fluency 流暢度：語速、停頓、卡頓與連貫；3. Intonation 語調：音高、句子重音與意群；4. Expression 表現力：情緒、角色聲音、故事氣氛。每項 25 分，以 5（25）/4（20）/3（15）/2（10）/1（5）為評量等第，0 只用於確認有可評量機會但沒有表現。只有實際聽到足夠且清楚的音檔才能給各項分數；缺失證據標記未評量，不給零分，不推測，也不換算總分。若僅有逐字稿和本機數據，提供形成性練習建議，不提供發音、流暢度、語調、表現力分數。語速為辨識詞數除以全錄音時間；低音量長停頓不一定是卡頓；原稿詞序符合度不是發音準確率。辨識差異只提示重聽，不診斷音素或單字發音錯誤。自由說故事不因文字與原稿不同扣分；不要評量給定故事的文法、用詞或創作能力。以可理解性為主，不要求母語口音；不要把某一 WPM 當作標準答案。根據可靠證據，提供兩個優點（若證據不足則說明）、兩個具體練習建議，含英文示範及下一次練習目標。語氣鼓勵，避免虛構。 `;
function buildPrompt(s){
  return '你是一位高中英語說故事教練。請先解釋評量規準，再根據學生實際提供的資訊給回饋。\n'+rubric+'\n練習等級：'+modes[s.mode].name+'\n故事：'+s.title+'\n'+s.pages.map((p,i)=>{
    const a=s.attempts[i];return '【'+(s.pages.length>1?'第 '+(i+1)+' 頁':'完整故事')+'】\n參考故事稿：'+p+'\n語音辨識稿（可能誤辨）：'+(a?.text||(a?'（有錄音，未取得轉錄）':'（未練習）'))+'\n'+(a?'本機練習指標：'+metricsText(a,p)+'；第 '+a.attempts+' 次練習':'');
  }).join('\n\n')+'\n若附有音檔且你確實能直接聽取音訊，請按頁碼分析。若不能，請使用上述客觀資料提供練習建議，並說明尚不能評分的項目。';
}
function copy(t){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(t).then(()=>toast('已複製')).catch(()=>manualCopy(t));else manualCopy(t);}
function manualCopy(t){const ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();try{if(document.execCommand('copy'))toast('已複製');else toast('請在指令框手動複製。');}catch{toast('請在指令框手動複製。');}ta.remove();}
function report(s){if(!canLeave())return;session=s;view='report';const count=Object.keys(s.attempts).length,seconds=Object.values(s.attempts).reduce((n,a)=>n+a.seconds,0),prompt=buildPrompt(s);render('<button id="back" class="quiet">← 回到練習</button><p class="eyebrow section-title">Personal practice report</p><h2>'+esc(s.title)+'</h2><div class="two"><div class="report-stat"><strong>'+count+' / '+s.pages.length+'</strong>完成頁面</div><div class="report-stat"><strong>'+duration(seconds)+'</strong>總錄音時間</div></div><div class="box section-title"><h3>My recordings</h3>'+s.pages.map((p,i)=>{const a=s.attempts[i];return '<details class="report-item" '+(s.pages.length===1?'open':'')+'><summary>'+(s.pages.length===1?'Full Story':'Page '+(i+1))+' · '+(a?duration(a.seconds):'未完成')+'</summary><p>'+esc(p)+'</p>'+(a?audioMarkup(a.blob)+'<p class="transcript">'+esc(a.text||'無辨識文字')+'</p>'+localMetrics(a,p)+'<button class="outline" data-download="'+i+'">下載音檔</button>':'')+'</details>';}).join('')+'</div><div class="box"><h3>AI Storytelling Coach</h3><p class="sub">複製下面的指令，貼到你自己的 ChatGPT。若工具支援音檔分析，可下載並附上音檔。本機報告已附客觀練習資訊；沒有可分析的原始音檔時，GPT 只能提供練習建議，不能合理給四向度分數。</p><div class="note">請勿分享姓名、學號或其他可辨識個人身分的資料。傳送與否由你決定，網站不會代為上傳。</div><label for="prompt">AI 評量指令</label><textarea readonly id="prompt">'+esc(prompt)+'</textarea><div class="toolbar"><button id="copy" class="btn">複製評量指令</button><a class="outline" target="_blank" rel="noopener noreferrer" href="https://chatgpt.com/">開啟 ChatGPT ↗</a><button id="download" class="outline">下載文字報告</button></div></div><button id="home" class="quiet">回到首頁</button>');on('back',()=>{page=0;practice();});on('home',home);on('copy',()=>copy(prompt));on('download',()=>download(new Blob([prompt],{type:'text/plain;charset=utf-8'}),'storytelling-report.txt'));document.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>{const i=+b.dataset.download,a=s.attempts[i];download(a.blob,'story-page-'+(i+1)+'.'+ext(a.blob));});}
function master(){if(!canLeave())return;view='master';const initial='你是一位友善的高中英語說故事教練。請引導我上傳自己創作的英文故事 Word、PDF、TXT 或繪本照片，或貼上故事。如果是照片，請先轉錄可辨識的文字，標註不確定處，請我確認而非猜測。請先解釋說書表現評量規準，將故事依自然段落切分，每次給我一段的朗讀建議（停頓、重音、情緒），等我練習並提供錄音或作答後再回饋，不要一次替我重寫整篇。\n'+rubric;render('<button id="back" class="quiet">← 回首頁</button><div class="hero section-title"><div><p class="eyebrow">Level 3 · Your own story</p><h1>Story Master</h1><p>讓你自己的故事成為練習教材。AI 教練會協助分段，提供練習建議與評量。</p></div>'+art(15)+'</div><div class="two"><div class="box"><h3>1. Prepare your story</h3><label for="masterTitle">故事名稱（選填）</label><input id="masterTitle" value="'+esc(masterTitle)+'" placeholder="My Story"><label for="masterText">貼上故事文字（選填）</label><textarea id="masterText" placeholder="Once upon a time…">'+esc(masterText)+'</textarea><label class="filelabel" for="textFile">讀取本機 TXT / Markdown 檔（選填）<input id="textFile" type="file" accept=".txt,.md,text/plain"></label><p class="note">Word、PDF 或繪本照片不必在這裡上傳。請在 ChatGPT 對話中直接附加，讓外部 AI 讀取。</p></div><div class="box"><h3>2. Meet your coach</h3><p>複製指令，開啟 ChatGPT 並貼上。若未貼故事文字，再加入自己的文件或照片。請勿上傳個人資料。</p><label for="masterPrompt">專屬 AI 教練指令</label><textarea id="masterPrompt" readonly></textarea><div class="row"><button id="masterCopy" class="btn">複製教練指令</button><a class="outline" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">開啟 ChatGPT ↗</a></div></div></div>');const update=()=>{$('masterPrompt').value=initial+(masterTitle?'\n故事名稱：'+masterTitle:'')+(masterText?'\n我的故事：\n'+masterText:'\n我會另外上傳我的故事檔案或照片。');};$('masterTitle').oninput=e=>{masterTitle=e.target.value;update();};$('masterText').oninput=e=>{masterText=e.target.value;update();};$('textFile').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;if(f.size>1000000){toast('文字檔太大，請分段貼上。');return;}masterText=await f.text();$('masterText').value=masterText;update();};on('back',home);on('masterCopy',()=>copy($('masterPrompt').value));update();}
async function history(){if(!canLeave())return;view='history';render('<button id="back" class="quiet">← 回首頁</button><h2 class="section-title">練習紀錄</h2><p class="sub">儲存在目前瀏覽器。共用裝置使用後請清除紀錄。</p><div id="hist" class="box">讀取中…</div>');on('back',home);try{const all=(await tx(s=>s.getAll())).sort((a,b)=>b.created-a.created);if(view!=='history')return;$('hist').innerHTML=all.length?all.map((s,i)=>'<div class="history-item"><div><strong>'+esc(s.title)+'</strong><div class="mini sub">'+new Date(s.created).toLocaleString('zh-TW')+' · '+Object.keys(s.attempts).length+'/'+s.pages.length+' · '+(s.complete?'已完成':'練習中')+'</div></div><div class="row"><button class="outline" data-resume="'+i+'">繼續</button><button class="outline" data-report="'+i+'">報告</button><button class="danger" data-delete="'+i+'">刪除</button></div></div>').join('')+'<button class="danger section-title" id="clear">清除所有本機練習</button>':'<p class="empty">尚無本機練習紀錄。</p>';document.querySelectorAll('[data-resume]').forEach(b=>b.onclick=()=>{session=all[+b.dataset.resume];mode=session.mode;page=0;practice();});document.querySelectorAll('[data-report]').forEach(b=>b.onclick=()=>{session=all[+b.dataset.report];mode=session.mode;report(session);});document.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{if(confirm('確定永久刪除這筆本機練習？')){const id=all[+b.dataset.delete].id;await tx(s=>s.delete(id));if(session?.id===id)session=null;history();}});on('clear',async()=>{if(confirm('確定永久清除所有本機練習？')){await tx(s=>s.clear());session=null;history();}});}catch(e){if(view==='history')$('hist').textContent='無法讀取本機儲存空間。';}}
$('homeBtn').onclick=home;$('historyBtn').onclick=history;window.addEventListener('beforeunload',e=>{if(phase!=='idle'||busy){e.preventDefault();e.returnValue='';}});const cover=new Image();cover.onload=()=>{artReady=true;document.querySelectorAll('.art').forEach(a=>a.classList.add('has-art'));};cover.src='art.png';home();
