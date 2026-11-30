(function(){
"use strict";
var W=1600,H=900;
var stage=document.getElementById('stage');
var slides=[].slice.call(document.querySelectorAll('.slide'));
var cur=0,step=0,notesOpen=false;
var DATA=JSON.parse(document.getElementById('deck-data').textContent);
function nums(v){return String(v).split(',').map(Number);}
function maxSteps(s){
  var m=+(s.getAttribute('data-steps')||0);
  s.querySelectorAll('[data-b]').forEach(function(e){m=Math.max(m,+e.getAttribute('data-b'));});
  s.querySelectorAll('[data-only]').forEach(function(e){nums(e.getAttribute('data-only')).forEach(function(n){m=Math.max(m,n);});});
  s.querySelectorAll('[data-upto]').forEach(function(e){m=Math.max(m,+e.getAttribute('data-upto')+1);});
  s.querySelectorAll('[data-hot]').forEach(function(e){nums(e.getAttribute('data-hot')).forEach(function(n){m=Math.max(m,n);});});
  return m;
}
var STEPS=slides.map(maxSteps);
slides.forEach(function(s,i){var p=s.querySelector('.ftr .pgno'); if(p) p.textContent=(i+1)+' / '+slides.length;});
/* ---------- formatting ---------- */
function fmtNum(v,d){return v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});}
function money(v,cur,rate){
  if(cur==='IDR'){return 'Rp\u00a0'+Math.round(v*rate).toLocaleString('id-ID');}
  var d=(v>0&&v<1)?4:2; if(v>=100000) d=0;
  return '$'+fmtNum(v,d);
}
/* ---------- count-up ---------- */
function countUp(el){
  var to=parseFloat(el.getAttribute('data-to')),dec=+(el.getAttribute('data-dec')||0),pre=el.getAttribute('data-pre')||'',suf=el.getAttribute('data-suf')||'';
  var t0=performance.now(),dur=1100;
  el._run=true;
  (function tick(t){
    if(!el._run) return;
    var p=Math.min(1,(t-t0)/dur); p=1-Math.pow(1-p,3);
    el.textContent=pre+fmtNum(to*p,dec)+suf;
    if(p<1) requestAnimationFrame(tick);
  })(t0);
}
function resetCount(el){el._run=false;var dec=+(el.getAttribute('data-dec')||0);el.textContent=(el.getAttribute('data-pre')||'')+fmtNum(0,dec)+(el.getAttribute('data-suf')||'');}
/* ---------- diagrams ---------- */
var packets=[];
function dgStep(d,st){
  var spec=d._spec; if(!spec){var sc=d.querySelector('script.dgspec'); spec=d._spec=sc?JSON.parse(sc.textContent):{hops:[]};}
  var hops=spec.hops||[], live={}, done={};
  if(st>=1&&hops[st-1]) hops[st-1].forEach(function(e){live[e]=1;});
  for(var i=0;i<Math.min(st-1,hops.length);i++) hops[i].forEach(function(e){done[e]=1;});
  d.querySelectorAll('[data-e]').forEach(function(p){
    var id=p.getAttribute('data-e'), sh=+(p.getAttribute('data-show')||0);
    p.classList.toggle('live',!!live[id]); p.classList.toggle('done',!live[id]&&!!done[id]);
    p.classList.toggle('hide',st<sh);
  });
  d.querySelectorAll('.hopn').forEach(function(g){var h=+g.getAttribute('data-h');g.classList.toggle('on',st>=h);g.classList.toggle('cur',st===h);});
  d.querySelectorAll('.node[data-n]').forEach(function(n){
    var on=false; Object.keys(live).forEach(function(e){var ends=(spec.ends||{})[e]; if(ends&&ends.indexOf(n.getAttribute('data-n'))>=0) on=true;});
    n.classList.toggle('hot',on);
  });
  /* packets */
  var svg=d.querySelector('svg.edges'); if(!svg) return;
  svg.querySelectorAll('circle.pk').forEach(function(c){c.remove();});
  packets=packets.filter(function(p){return p.svg!==svg;});
  Object.keys(live).forEach(function(id){
    var path=svg.querySelector('[data-e="'+id+'"]'); if(!path) return;
    var len=path.getTotalLength(), alt=path.classList.contains('ret');
    for(var k=0;k<2;k++){
      var c=document.createElementNS('http://www.w3.org/2000/svg','circle');
      c.setAttribute('r',k?5:7.5); c.setAttribute('class','pk'+(alt?' alt':'')); svg.appendChild(c);
      packets.push({svg:svg,path:path,len:len,c:c,dur:Math.max(1300,len*3.2),off:k*0.18});
    }
  });
}
function loop(t){
  var act=slides[cur];
  packets.forEach(function(p){
    if(!act.contains(p.svg)){p.c.style.opacity=0;return;}
    var f=((t/p.dur)+1-p.off)%1, pt=p.path.getPointAtLength(f*p.len);
    p.c.setAttribute('cx',pt.x); p.c.setAttribute('cy',pt.y);
    p.c.style.opacity=f<.08?f/.08:(f>.9?(1-f)/.1:1);
  });
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
/* ---------- apply step ---------- */
var HOOKS={};
function apply(s,st){
  s.querySelectorAll('[data-b]').forEach(function(e){e.classList.toggle('on',st>=+e.getAttribute('data-b'));});
  s.querySelectorAll('[data-only]').forEach(function(e){e.classList.toggle('on',nums(e.getAttribute('data-only')).indexOf(st)>=0);});
  s.querySelectorAll('[data-upto]').forEach(function(e){e.classList.toggle('off',st>+e.getAttribute('data-upto'));});
  s.querySelectorAll('[data-hot]').forEach(function(e){e.classList.toggle('hot',nums(e.getAttribute('data-hot')).indexOf(st)>=0);});
  s.querySelectorAll('[data-dimrest]').forEach(function(box){
    var any=box.querySelector('[data-hot].hot');
    box.querySelectorAll('[data-hot]').forEach(function(e){e.classList.toggle('dimmed',!!any&&!e.classList.contains('hot'));});
  });
  s.querySelectorAll('.count').forEach(function(c){
    var host=c.closest('[data-b]'); var vis=!host||host.classList.contains('on');
    if(vis&&!c._shown){c._shown=true;countUp(c);} if(!vis){c._shown=false;resetCount(c);}
  });
  s.querySelectorAll('.dg').forEach(function(d){dgStep(d,st);});
  s.querySelectorAll('.hop').forEach(function(g){var h=+g.getAttribute('data-h');g.classList.toggle('seen',st>h);g.classList.toggle('cur',st===h);});
  if(HOOKS[s.id]) HOOKS[s.id](s,st);
}
function resetSlide(s){s.querySelectorAll('.count').forEach(function(c){c._shown=false;resetCount(c);}); if(typeof SIM!=='undefined'&&SIM) SIM.reset(s);}
/* ---------- navigation ---------- */
function go(i,st,dir){
  i=Math.max(0,Math.min(slides.length-1,i));
  var old=slides[cur]; old.classList.remove('active','back');
  if(old!==slides[i]) resetSlide(old);
  cur=i; step=(st===undefined)?0:Math.max(0,Math.min(STEPS[i],st));
  var s=slides[cur]; void s.offsetWidth; s.classList.add('active'); if(dir<0) s.classList.add('back');
  apply(s,step); ui();
}
function next(){ if(step<STEPS[cur]){step++;apply(slides[cur],step);ui();} else if(cur<slides.length-1) go(cur+1,0,1); }
function prev(){ if(step>0){step--;apply(slides[cur],step);ui();} else if(cur>0) go(cur-1,STEPS[cur-1],-1); }
function byId(id){for(var i=0;i<slides.length;i++) if(slides[i].id===id) return i; return -1;}
function ui(){
  document.getElementById('cnt').textContent=(cur+1)+' / '+slides.length;
  var tot=slides.length, frac=(cur+(STEPS[cur]?step/(STEPS[cur]+1):0))/(tot-1||1);
  document.querySelector('#prog i').style.width=(Math.min(1,frac)*100)+'%';
  var n=slides[cur].querySelector('.notes');
  document.querySelector('#notes .nc').innerHTML=n?n.innerHTML:'<p>No notes.</p>';
  document.querySelector('#notes .nh span').textContent='Speaker notes \u00b7 '+(cur+1)+'. '+(slides[cur].getAttribute('data-title')||'');
  var h='#/'+(cur+1)+(step?'/'+step:''); if(location.hash!==h) history.replaceState(null,'',h);
  document.querySelectorAll('.ovc').forEach(function(c,i){c.classList.toggle('cur',i===cur);});
  if(NARR) NARR.onNav();
}
/* ---------- fit ---------- */
function fit(){
  var nh=notesOpen?Math.round(innerHeight*0.34):0, aw=innerWidth, ah=innerHeight-nh;
  var s=Math.min(aw/W,ah/H), x=(aw-W*s)/2, y=(ah-H*s)/2;
  stage.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';
}
addEventListener('resize',fit);
/* ---------- input ---------- */
function interactive(t){return t.closest('button,a,input,select,textarea,label,.tabs,.flipc,.hop,.noadv,.code,.calc');}
stage.addEventListener('click',function(e){ if(interactive(e.target)) return; next(); });
var tx=null; stage.addEventListener('touchstart',function(e){tx=e.touches[0].clientX;},{passive:true});
stage.addEventListener('touchend',function(e){ if(tx===null) return; var dx=e.changedTouches[0].clientX-tx; if(Math.abs(dx)>50){dx<0?next():prev();} tx=null; });
var jump='';
addEventListener('keydown',function(e){
  var t=e.target; if(t&&/INPUT|SELECT|TEXTAREA/.test(t.tagName)) { if(e.key==='Escape') t.blur(); return; }
  var k=e.key;
  if(k==='ArrowRight'||k==='PageDown'||k===' '){e.preventDefault();next();}
  else if(k==='ArrowLeft'||k==='PageUp'||k==='Backspace'){e.preventDefault();prev();}
  else if(k==='Home'){go(0,0,-1);} else if(k==='End'){go(slides.length-1,0,1);}
  else if(k==='n'||k==='N'){toggleNotes();}
  else if(k==='o'||k==='O'){toggle('overview');}
  else if(k==='?'||k==='h'||k==='H'){toggle('help');}
  else if(k==='f'||k==='F'){fullscreen();}
  else if(k==='p'||k==='P'){if(NARR) NARR.toggle();}
  else if(k==='c'||k==='C'){if(NARR) NARR.caps();}
  else if(k==='l'||k==='L'){if(NARR) NARR.switchLang();}
  else if(k==='Escape'){close('overview');close('help');}
  else if(/^[0-9]$/.test(k)){jump+=k; clearTimeout(go._t); go._t=setTimeout(function(){jump='';},1500);}
  else if(k==='Enter'&&jump){go(+jump-1,0,1);jump='';}
});
var hideT; addEventListener('mousemove',function(){document.body.classList.add('showui');clearTimeout(hideT);hideT=setTimeout(function(){document.body.classList.remove('showui');},2600);});
function toggle(id){var el=document.getElementById(id);el.classList.toggle('open');}
function close(id){document.getElementById(id).classList.remove('open');}
function toggleNotes(){notesOpen=!notesOpen;document.getElementById('notes').classList.toggle('open',notesOpen);fit();}
function fullscreen(){ if(!document.fullscreenElement){(document.documentElement.requestFullscreen||function(){}).call(document.documentElement);} else {document.exitFullscreen();} }
document.getElementById('bprev').onclick=prev; document.getElementById('bnext').onclick=next;
document.getElementById('bov').onclick=function(){toggle('overview');};
document.getElementById('bnotes').onclick=toggleNotes;
document.getElementById('bfs').onclick=fullscreen;
document.getElementById('bhelp').onclick=function(){toggle('help');};
var bnarr=document.getElementById('bnarr'); if(bnarr) bnarr.onclick=function(){if(NARR) NARR.toggle();};
document.querySelectorAll('.closex').forEach(function(b){b.onclick=function(){close(b.getAttribute('data-close'));};});
document.getElementById('nclose').onclick=toggleNotes;
/* overview */
(function(){
  var g=document.querySelector('.ovgrid');
  slides.forEach(function(s,i){
    var c=document.createElement('div'); c.className='ovc'+(s.classList.contains('divider')||s.classList.contains('cover')?' div':'');
    var lv=s.getAttribute('data-level')||'';
    c.innerHTML='<div class="on1"><span>'+(i+1)+' \u00b7 '+(s.getAttribute('data-chapter')||'')+'</span>'+(lv?'<span class="lvl '+(s.getAttribute('data-lvcls')||lv)+'">'+lv+'</span>':'')+'</div><div class="ot"></div>';
    c.querySelector('.ot').textContent=s.getAttribute('data-title');
    c.onclick=function(){close('overview');go(i,0,1);}; g.appendChild(c);
  });
})();
/* goto links */
document.querySelectorAll('[data-goto]').forEach(function(el){el.addEventListener('click',function(e){e.preventDefault();var i=byId(el.getAttribute('data-goto'));if(i>=0)go(i,0,1);});});
/* tabs */
document.querySelectorAll('.tabs').forEach(function(tb){
  var box=tb.parentNode;
  tb.querySelectorAll('button').forEach(function(b){b.addEventListener('click',function(){
    tb.querySelectorAll('button').forEach(function(x){x.classList.toggle('sel',x===b);});
    box.querySelectorAll(':scope > .pane').forEach(function(p){p.classList.toggle('sel',p.getAttribute('data-pane')===b.getAttribute('data-tab'));});
  });});
});
/* copy */
document.querySelectorAll('.copy').forEach(function(b){b.addEventListener('click',function(){
  var src=b.closest('.code').querySelector('code'); var txt=src?src.innerText:'';
  (navigator.clipboard?navigator.clipboard.writeText(txt):Promise.reject()).then(function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy';},1400);},function(){b.textContent='Select & copy';});
});});
/* flip cards */
document.querySelectorAll('.flipc').forEach(function(c){c.addEventListener('click',function(){c.classList.toggle('flip');});});
/* hop list click */
document.querySelectorAll('.hop').forEach(function(h){h.addEventListener('click',function(){step=+h.getAttribute('data-h');apply(slides[cur],step);ui();});});
/* ---------- SSML playground ---------- */
(function(){
  var root=document.getElementById('ssmlpg'); if(!root) return;
  var V=DATA.voices, P=DATA.prices.voice;
  var selV=root.querySelector('#pgVoice'), selM=root.querySelector('#pgModel'), chips=root.querySelector('.chips'), codeEl=root.querySelector('#pgCode'), wave=root.querySelector('.pgwave');
  var state={voice:'id-ID-Grant',style:'customer_call_center',model:'MAI-Voice-2.1-Flash'};
  function esc(s){return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  function build(){
    var v=V[state.voice], st=state.style, inner;
    var text=v.text;
    if(st==='(none)') inner='\n    '+text+'\n  ';
    else inner='\n    <mstts:express-as style="'+st+'">\n      '+text+'\n    </mstts:express-as>\n  ';
    var ssml='<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis"\n       xmlns:mstts="http://www.w3.org/2001/mstts" xml:lang="'+v.lang+'">\n  <voice name="'+state.voice+':'+state.model+'">'+inner+'</voice>\n</speak>';
    var hl=esc(ssml).replace(/(&lt;\/?)([\w:.-]+)|([\w:.-]+)=("[^"]*")/g,function(m,lt,tag,attr,val){
      if(lt) return lt+'<span class="nt">'+tag+'</span>';
      var v='<span class="s">'+val+'</span>'; if(attr==='style') v='<span class="hl">'+v+'</span>';
      return '<span class="na">'+attr+'</span>='+v; });
    codeEl.innerHTML=hl;
    var bill=inner.length, textOnly=text.length, price=P[state.model];
    root.querySelector('#pgBill').textContent=fmtNum(bill,0);
    root.querySelector('#pgText').textContent=fmtNum(textOnly,0);
    root.querySelector('#pgOver').textContent=fmtNum(Math.max(0,bill-textOnly),0);
    root.querySelector('#pgCost').textContent='$'+fmtNum(bill/1e6*price*1000,4);
    root.querySelector('#pgPrice').textContent='$'+price+' per 1M characters';
    var mood=DATA.moods[st]||DATA.moods.neutral;
    wave.style.setProperty('--amp',mood[0]); wave.style.setProperty('--spd',mood[1]+'s'); wave.setAttribute('data-mood',mood[2]);
    root.querySelector('#pgMood').textContent=mood[3];
  }
  function renderChips(){
    chips.innerHTML='';
    ['(none)'].concat(V[state.voice].styles).forEach(function(s){
      var b=document.createElement('button'); b.textContent=s; b.className='chip'+(s===state.style?' sel':'');
      b.onclick=function(){state.style=s;renderChips();build();}; chips.appendChild(b);
    });
  }
  selV.onchange=function(){state.voice=selV.value; var sts=V[state.voice].styles; if(sts.indexOf(state.style)<0) state.style=sts[0]; renderChips(); build();};
  selM.onchange=function(){state.model=selM.value;build();};
  function pgKey(){return 'pg_'+state.voice+'_'+(state.model==='MAI-Voice-2.1'?'21':'flash')+'_'+(state.style==='(none)'?'none':state.style);}
  var pgPlay=root.querySelector('#pgPlay');
  if(pgPlay) pgPlay.addEventListener('click',function(e){e.stopPropagation(); if(NARR) NARR.sample(pgKey(),pgPlay);});
  window.__pgSet=function(a){state.voice=a[0];state.model=a[1];state.style=a[2];selV.value=a[0];selM.value=a[1];renderChips();build();};
  renderChips(); build();
})();
/* ---------- calculator ---------- */
(function(){
  var root=document.getElementById('calc'); if(!root) return;
  var P=DATA.prices, F=DATA.fx;
  function v(id){return parseFloat(root.querySelector('#'+id).value)||0;}
  function set(id,val){root.querySelector('#'+id).value=val;}
  function calc(){
    var cur=root.querySelector('input[name=cur]:checked').value, rate=v('cRate')||F.rate;
    var req=v('cReq'), tin=v('cTin'), cs=Math.min(100,Math.max(0,v('cCache')))/100, tout=v('cTout');
    var fresh=req*tin*(1-cs), cached=req*tin*cs, out=req*tout;
    var tc=fresh/1e6*P.think['in']+cached/1e6*P.think.cached+out/1e6*P.think.out;
    var vm=root.querySelector('#cVModel').value, mins=v('cMin'), cpm=v('cCpm'), ov=v('cOver')/100;
    var chars=mins*cpm*(1+ov), vc=chars/1e6*P.voice[vm];
    var sm=root.querySelector('#cSModel').value, hrs=v('cHrs'), sc=hrs*P.stt[sm];
    var tot=tc+vc+sc;
    root.querySelector('#oThink').textContent=money(tc,cur,rate);
    root.querySelector('#oVoice').textContent=money(vc,cur,rate);
    root.querySelector('#oStt').textContent=money(sc,cur,rate);
    root.querySelector('#oTot').textContent=money(tot,cur,rate);
    root.querySelector('#oYear').textContent=money(tot*12,cur,rate)+' per year';
    root.querySelector('#oChars').textContent=fmtNum(chars,0)+' characters';
    root.querySelector('#oTok').textContent=fmtNum((fresh+cached)/1e6,1)+'M in \u00b7 '+fmtNum(out/1e6,1)+'M out';
    var m=Math.max(tot,1e-9);
    root.querySelector('.stack .s1').style.width=(tc/m*100)+'%';
    root.querySelector('.stack .s2').style.width=(vc/m*100)+'%';
    root.querySelector('.stack .s3').style.width=(sc/m*100)+'%';
    root.querySelector('#cRateRow').style.display=cur==='IDR'?'flex':'none';
  }
  root.querySelectorAll('input,select').forEach(function(e){e.addEventListener('input',calc);e.addEventListener('change',calc);});
  root.querySelectorAll('[data-preset]').forEach(function(b){b.addEventListener('click',function(){
    var p=DATA.presets[b.getAttribute('data-preset')];
    Object.keys(p).forEach(function(k){var el=root.querySelector('#'+k); if(el) el.value=p[k];});
    root.querySelectorAll('[data-preset]').forEach(function(x){x.classList.toggle('sel',x===b);});
    calc();
  });});
  set('cRate',F.rate); calc();
})();
/* ---------- slide hooks ---------- */
HOOKS['moe']=function(s,st){
  var cells=[].slice.call(s.querySelectorAll('.ex')); clearInterval(s._t);
  function pick(){cells.forEach(function(c){c.classList.remove('lit');}); if(st<2) return;
    for(var i=0;i<4;i++){cells[Math.floor(Math.random()*cells.length)].classList.add('lit');}}
  pick(); if(st>=2) s._t=setInterval(pick,900);
};
HOOKS['reasoning']=function(s,st){ s.classList.toggle('think-run',st>=2); };
/* ---------- demo simulator (click-through set-up demos) ---------- */
var SIMD=(function(){var el=document.getElementById('sim-data');return el?JSON.parse(el.textContent):{};})();
var SIM=(function(){
  function q(win,sel){return sel?win.querySelector(sel):null;}
  function pt(win,el){var wr=win.getBoundingClientRect(),r=el.getBoundingClientRect(),k=(wr.width/win.offsetWidth)||1;
    if(!r.width&&!r.height)return null; return {x:(r.left-wr.left)/k+Math.min(r.width/k*0.5,70), y:(r.top-wr.top)/k+r.height/k*0.6};}
  function init(s){
    if(s._sim)return s._sim; var spec=SIMD[s.id]; if(!spec)return null;
    var win=s.querySelector('.simwin');
    var o={win:win,spec:spec,k:-1,tm:[],cur:win.querySelector('.simcur'),toast:win.querySelector('.stoast'),load:win.querySelector('.sload')};
    win.querySelectorAll('[data-v]').forEach(function(e){e._v0=e.textContent;});
    s._sim=o; return o;
  }
  function clearT(o){o.tm.forEach(clearTimeout);o.tm=[];
    o.win.querySelectorAll('.typing,.hov,.press').forEach(function(e){e.classList.remove('typing','hov','press');});
    o.toast.classList.remove('on');o.cur.classList.remove('click');}
  function setUrl(o,u){var app=u.indexOf('app:')===0;o.win.classList.toggle('appmode',app);o.win.querySelector(app?'.sapp-t':'.surl-t').textContent=app?u.slice(4):u;}
  function showScr(o,name){var act=null;
    o.win.querySelectorAll('.scr').forEach(function(e){var on=e.getAttribute('data-s')===name;e.classList.toggle('on',on);if(on)act=e;});
    var nav=act&&act.getAttribute('data-nav');
    o.win.querySelectorAll('.snv').forEach(function(n){n.classList.toggle('act',!!nav&&n.getAttribute('data-k')===nav);});}
  function moveCur(o,sel,snap){var el=q(o.win,sel);if(!el)return;var p=pt(o.win,el);if(!p)return;
    if(snap)o.cur.classList.add('snap'); o.cur.style.left=p.x+'px';o.cur.style.top=p.y+'px';
    if(snap){void o.cur.offsetWidth;o.cur.classList.remove('snap');}}
  function render(o,k){
    clearT(o); var st=o.spec.steps[k].state;
    setUrl(o,st.url); showScr(o,st.scr);
    o.win.querySelectorAll('[data-v]').forEach(function(e){var key='#'+e.id; e.textContent=(key in st.vals)?st.vals[key]:e._v0;});
    var on={}; st.on.forEach(function(x){on[x]=1;});
    o.win.querySelectorAll('[data-t]').forEach(function(e){e.classList.toggle('on',!!on['#'+e.id]);});
    if(st.cur) moveCur(o,st.cur,true);
    o.k=k;
  }
  function animate(o,k){
    render(o,k-1); o.k=k;
    var acts=o.spec.steps[k].anim, i=0;
    function after(ms,fn){o.tm.push(setTimeout(fn,ms));}
    function nx(){
      if(i>=acts.length){after(250,function(){render(o,k);});return;}
      var a=acts[i++], el;
      switch(a[0]){
        case 'mv': moveCur(o,a[1]); el=q(o.win,a[1]); if(el&&el.classList.contains('sopt'))el.classList.add('hov'); o.tgt=a[1]; after(720,nx); break;
        case 'ck': o.cur.classList.remove('click'); void o.cur.offsetWidth; o.cur.classList.add('click');
                   el=q(o.win,o.tgt); if(el){el.classList.add('press');} after(170,function(){if(el)el.classList.remove('press');}); after(320,nx); break;
        case 'go': o.load.classList.remove('go'); void o.load.offsetWidth; o.load.classList.add('go'); after(280,function(){showScr(o,a[1]);after(260,nx);}); break;
        case 'url': setUrl(o,a[1]); nx(); break;
        case 'on': el=q(o.win,a[1]); if(el)el.classList.add('on'); after(200,nx); break;
        case 'off': el=q(o.win,a[1]); if(el)el.classList.remove('on'); after(140,nx); break;
        case 'set': el=q(o.win,a[1]); if(el)el.textContent=a[2]; after(160,nx); break;
        case 'wait': after(a[1],nx); break;
        case 'toast': o.toast.querySelector('b').textContent=a[1]; o.toast.classList.add('on'); after(2600,function(){o.toast.classList.remove('on');}); after(160,nx); break;
        case 'play': if(NARR&&!NARR.isOn()) NARR.sample(a[1]); nx(); break;
        case 'ty': el=q(o.win,a[1]); if(!el){nx();break;}
          (function(el,txt){var n=0,sp=Math.max(9,Math.min(40,2000/Math.max(1,txt.length))),inc=sp<13?3:1; el.textContent=''; el.classList.add('typing');
            (function tick(){n=Math.min(txt.length,n+inc); el.textContent=txt.slice(0,n); if(n<txt.length) after(sp,tick); else {el.classList.remove('typing'); after(240,nx);}})();})(el,a[2]); break;
        case 'stream': el=q(o.win,a[1]); if(!el){nx();break;}
          (function(el,w){var n=0; el.textContent='';
            (function tick(){n++; el.textContent=w.slice(0,n).join(' '); if(n<w.length) after(60,tick); else after(220,nx);})();})(el,a[2].split(' ')); break;
        default: nx();
      }
    }
    nx();
  }
  return {step:function(s,st){var o=init(s); if(!o)return; if(o.k>=0&&st===o.k+1&&slides[cur]===s) animate(o,st); else render(o,st);},
          reset:function(s){if(s._sim){clearT(s._sim);s._sim.k=-1;}}};
})();
Object.keys(SIMD).forEach(function(id){HOOKS[id]=function(s,st){SIM.step(s,st);};});
/* ---------- MAI-Voice narration (Bahasa Indonesia + English) ---------- */
var NARR=(function(){
  var el=document.getElementById('narr-data'); if(!el) return null;
  var N=null, base='', waiting=[];
  function load(cb){
    if(N){cb();return;}
    waiting.push(cb); if(waiting.length>1) return;
    function ready(j){N=j; base=(location.protocol==='file:'?N.site:'')+'audio/'; var w=waiting; waiting=[]; w.forEach(function(f){f();});}
    var src=el.getAttribute('data-src');
    if(!src){ready(JSON.parse(el.textContent));return;}
    fetch(src).then(function(r){return r.json();}).then(ready).catch(function(){waiting=[];toast('Narration data could not be loaded.');});
  }
  var cap=document.getElementById('cap'), ct=cap.querySelector('.captxt'), cl=cap.querySelector('.caplbl'), toastEl=document.getElementById('toast');
  var A=new Audio(), PRE=new Audio(), SA=new Audio(); A.preload='auto'; PRE.preload='auto'; SA.preload='auto';
  var on=false, tok=0, timer=null, caps=true, warned={}, sbtn=null;
  var lang='id'; try{lang=localStorage.getItem('maiNarrLang')||'id';}catch(e){}
  if(lang!=='id'&&lang!=='en') lang='id';
  function toast(t){toastEl.textContent=t;toastEl.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(function(){toastEl.classList.remove('show');},4200);}
  function LG(){return N.langs[lang]||N.langs[N['default']];}
  function seg(i,k){var s=LG().segs[slides[i].id];return s?s[String(k)]:null;}
  function nextPos(i,k){if(k<STEPS[i])return[i,k+1];if(i<slides.length-1)return[i+1,0];return null;}
  function caption(t,label){ct.textContent=t||'';cl.textContent=label||(N?LG().label:'');cap.classList.toggle('show',on&&caps&&!!t);}
  function halt(){tok++;A.onended=null;A.onerror=null;A.pause();clearTimeout(timer);timer=null;}
  function later(ms,fn){var my=tok;timer=setTimeout(function(){if(my===tok)fn();},ms);}
  function advance(){if(!on)return;if(!nextPos(cur,step)){stop();toast('End of the narration');return;}next();}
  function play(file,cb){
    var my=tok,done=false;
    function fin(ok){if(done||my!==tok)return;done=true;cb(ok);}
    A.onended=function(){fin(true);}; A.onerror=function(){fin(false);};
    A.src=base+file; var p=A.play();
    if(p&&p.catch)p.catch(function(e){if(my!==tok)return;if(e&&e.name==='NotAllowedError'){stop();toast('Press P or the speaker button to start the narration');return;}fin(false);});
  }
  function missing(){if(warned[lang])return;warned[lang]=1;toast(N.missing);}
  function samplesThen(list){
    list=(list||[]).slice();
    (function nxt(){
      if(!on)return;
      if(!list.length){later(N.pause,advance);return;}
      var smp=N.samples[list.shift()]; if(!smp){nxt();return;}
      if(smp.pg&&window.__pgSet)window.__pgSet(smp.pg);
      caption('\u201C'+smp.say+'\u201D','\u25B6 Sample \u00B7 '+smp.label);
      later(300,function(){play(smp.a,function(){later(450,nxt);});});
    })();
  }
  function preload(){var p=nextPos(cur,step),s=p&&seg(p[0],p[1]);if(s)PRE.src=base+s.a;}
  function here(){
    halt(); stopSample(); if(!on)return;
    var s=seg(cur,step);
    if(!s){caption('');later(N.gap,advance);return;}
    caption(s.c); preload();
    play(s.a,function(ok){
      if(!ok){missing();later(Math.max(2600,s.c.length*60),function(){samplesThen(s.after);});return;}
      samplesThen(s.after);
    });
  }
  function langName(l){return l==='en'?'English':'Bahasa Indonesia';}
  function langUI(){document.body.setAttribute('data-narr-lang',lang);
    var b=document.getElementById('blang'); if(b){b.textContent=lang.toUpperCase(); b.title='Narration language: '+langName(lang)+' (L to switch)';}
    document.querySelectorAll('[data-narrate]').forEach(function(x){x.classList.toggle('cur',x.getAttribute('data-narrate')===lang);});}
  function setLang(l,quiet){if(l!=='id'&&l!=='en')return; var changed=l!==lang; lang=l; try{localStorage.setItem('maiNarrLang',l);}catch(e){}
    langUI(); if(!quiet&&changed) toast('Narration: '+langName(l)); if(on&&changed) here();}
  function start(l){if(l)setLang(l,true); if(on)return; load(function(){if(on)return;stopSample();on=true;document.body.classList.add('narrating');here();});}
  function stop(){on=false;halt();document.body.classList.remove('narrating');cap.classList.remove('show');}
  function stopSample(){SA.pause();if(sbtn){sbtn.classList.remove('playing');sbtn=null;}}
  function sample(id,btn){
    if(!N){load(function(){sample(id,btn);});return;}
    var smp=N.samples[id]; if(!smp)return;
    if(on)stop();
    if(btn&&sbtn===btn&&!SA.paused){stopSample();return;}
    stopSample(); sbtn=btn||null; if(sbtn)sbtn.classList.add('playing');
    SA.onended=function(){stopSample();}; SA.onerror=function(){stopSample();toast('This sample isn\u2019t published yet.');};
    SA.src=base+smp.a; var p=SA.play(); if(p&&p.catch)p.catch(function(){stopSample();});
  }
  document.querySelectorAll('[data-narrate]').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();var l=b.getAttribute('data-narrate'); if(on&&l===lang){stop();return;} if(on){setLang(l);return;} start(l);});});
  var bl=document.getElementById('blang'); if(bl) bl.addEventListener('click',function(e){e.stopPropagation();setLang(lang==='id'?'en':'id');});
  langUI();
  document.querySelectorAll('[data-sample]').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();sample(b.getAttribute('data-sample'),b);});});
  cap.querySelector('.capx').addEventListener('click',function(e){e.stopPropagation();stop();});
  return {toggle:function(){on?stop():start();},start:start,stop:stop,sample:sample,isOn:function(){return on;},
    switchLang:function(){setLang(lang==='id'?'en':'id');},lang:function(){return lang;},
    onNav:function(){if(on)here();else stopSample();},
    caps:function(){caps=!caps;cap.classList.toggle('show',on&&caps&&!!ct.textContent);toast(caps?'Captions on':'Captions off');},
    state:function(){return {on:on,lang:lang,cur:cur,step:step,src:A.currentSrc,paused:A.paused,caption:ct.textContent};}};
})();
/* ---------- start ---------- */
function fromHash(){var m=location.hash.match(/^#\/(\d+)(?:\/(\d+))?/); if(m) go(+m[1]-1,+(m[2]||0),1); else go(0,0,1);}
addEventListener('hashchange',function(){var m=location.hash.match(/^#\/(\d+)(?:\/(\d+))?/); if(m&&(+m[1]-1!==cur||+(m[2]||0)!==step)) go(+m[1]-1,+(m[2]||0),1);});
fit(); fromHash();
document.body.classList.add('showui'); hideT=setTimeout(function(){document.body.classList.remove('showui');},3500);
})();
