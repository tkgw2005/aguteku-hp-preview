// メニュー・出現アニメーション・ヘッダーの切り替え。
(()=>{
 const root=document.documentElement, reduced=matchMedia('(prefers-reduced-motion: reduce)'),header=document.querySelector('.site-header');
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-in');io.unobserve(e.target)}}),{threshold:.08});
 if(!reduced.matches)root.classList.add('reveal-ready');
 document.querySelectorAll('[data-reveal],.vision').forEach(el=>io.observe(el));
 document.querySelectorAll('.biz-item').forEach((el,i)=>el.style.setProperty('--delay',i*60+'ms'));
 const menu=document.getElementById('sp-menu'),opener=document.querySelector('.menu-btn'),closer=menu.querySelector('.menu-close'),main=document.querySelector('main'),footer=document.querySelector('footer');
 const setMenu=open=>{menu.hidden=!open;root.classList.toggle('menu-open',open);opener.setAttribute('aria-expanded',String(open));[header,main,footer].forEach(el=>el.inert=open);(open?closer:opener).focus()};
 opener.addEventListener('click',()=>setMenu(true));closer.addEventListener('click',()=>setMenu(false));
 menu.querySelectorAll('a[href^="#"]').forEach(a=>a.addEventListener('click',()=>setMenu(false)));
 menu.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false);if(e.key==='Tab'){const f=[...menu.querySelectorAll('a,button')],first=f[0],last=f.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
 matchMedia('(min-width: 901px)').addEventListener('change',e=>{if(e.matches&&!menu.hidden)setMenu(false)});
 const item=document.querySelector('.has-sub'),b=item.querySelector('.gnav-link'),panel=item.querySelector('.gnav-sub'),backdrop=document.querySelector('.nav-backdrop');
 const setBusiness=open=>{item.classList.toggle('is-open',open);header.classList.toggle('nav-expanded',open);b.setAttribute('aria-expanded',String(open));panel.inert=!open;backdrop.hidden=!open};
 setBusiness(false);b.addEventListener('click',()=>setBusiness(!item.classList.contains('is-open')));
 panel.querySelector('.mega-close').addEventListener('click',()=>{setBusiness(false);b.focus()});backdrop.addEventListener('click',()=>{setBusiness(false);b.focus()});
 item.addEventListener('focusout',e=>{if(!item.contains(e.relatedTarget))setBusiness(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&item.classList.contains('is-open')){setBusiness(false);b.focus()}});
 panel.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setBusiness(false)));document.addEventListener('click',e=>{if(!item.contains(e.target))setBusiness(false)});matchMedia('(max-width:900px)').addEventListener('change',e=>{if(e.matches)setBusiness(false)});
 const panels=[...document.querySelectorAll('.brand-panel')];let scheduled=false;const update=()=>{scheduled=false;header.classList.toggle('is-scrolled',scrollY>20);if(reduced.matches)return;panels.forEach(p=>{const r=p.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight){const progress=(r.top+r.height/2-innerHeight/2)/innerHeight;p.querySelector('.panel-art').style.transform='translateY('+Math.max(-18,Math.min(18,progress*22))+'px)'}})};addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update)}},{passive:true});update();reduced.addEventListener('change',()=>{root.classList.toggle('reveal-ready',!reduced.matches);if(reduced.matches)panels.forEach(p=>p.querySelector('.panel-art').style.transform='none')});
})();

// TOPのキービジュアルの動画。建物が組み上がる動画（hero-video）を1回流し、終わったら完成した町が動き続ける
// 16秒の動画（hero-loop）に切り替えて繰り返す。2本は継ぎ目なしでつながるように書き出してある。
// 動きを減らす設定では再生せず、組み上がった最後のコマ（data-still）を見せる。画面外では一時停止する。
(function(){
  var v=document.querySelector('.hero-video'); if(!v) return;
  var loop=document.querySelector('.hero-loop');
  var reduced=matchMedia('(prefers-reduced-motion: reduce)'), inView=true, looping=false;
  function play(el){ var p=el.play(); if(p&&p.catch) p.catch(function(){}); return p; }
  function still(){
    if(!v.parentNode) return; v.pause(); if(loop&&loop.parentNode){ loop.pause(); loop.parentNode.removeChild(loop); loop=null; }
    var im=new Image(); im.className='hero-background'; im.alt=''; im.src=v.dataset.still||v.poster; v.parentNode.replaceChild(im,v);
  }
  function apply(){
    if(!v.parentNode) return; if(reduced.matches){ still(); return; }
    var cur=looping?loop:v; if(!looping&&v.ended) return;
    if(!inView) cur.pause(); else play(cur);
  }
  if(loop){
    v.addEventListener('timeupdate',function once(){ if(v.currentTime>1){ loop.preload='auto'; loop.load(); v.removeEventListener('timeupdate',once); } });
    v.addEventListener('ended',function(){
      if(!loop||reduced.matches) return;
      looping=true; loop.currentTime=0;
      var p=play(loop), show=function(){ loop.classList.add('is-on'); };
      if(p&&p.then) p.then(show,function(){}); else show();
      if(!inView) loop.pause();
    });
  }
  new IntersectionObserver(function(es){inView=es[0].isIntersecting; apply();}).observe(v.parentNode);
  reduced.addEventListener('change',apply);
  if(reduced.matches) still();
})();

// 取り組み・事例の横送り。何もしていないあいだは、右から左へゆっくり流れつづける。
// 一覧を複製して後ろにつなぎ、1周分進んだら先頭に戻して継ぎ目を出さない。
// 触る・ホバー・フォーカス・矢印で止まり、離れて少しすると再開する。止めた位置からそのまま再開する（カードへの吸い付きは切る）。
// 動きを減らす設定では流さない。
(function(){
  var track=document.querySelector('.work-track'); if(!track) return;
  var btns=document.querySelectorAll('.carousel-btn');
  var reduced=matchMedia('(prefers-reduced-motion: reduce)');
  var SPEED=60;      // 1秒に進む px
  var RESUME=2500;   // 操作をやめてから再開するまでの ms
  var originals=[].slice.call(track.children), clones=[];
  function addClones(){
    if(clones.length) return;
    originals.forEach(function(li){
      var c=li.cloneNode(true);
      c.removeAttribute('data-reveal'); c.classList.add('is-clone','is-in');
      c.setAttribute('aria-hidden','true'); c.inert=true;
      c.querySelectorAll('a').forEach(function(a){a.tabIndex=-1;});
      track.appendChild(c); clones.push(c);
    });
  }
  function removeClones(){clones.forEach(function(c){c.remove();}); clones=[];}
  function loopWidth(){return clones.length?clones[0].offsetLeft-originals[0].offsetLeft:0;}
  function step(){var item=originals[0]; var gap=parseFloat(getComputedStyle(track).columnGap)||0; return item.getBoundingClientRect().width+gap;}
  function wrap(x){var w=loopWidth(); if(!w) return x; while(x>=w) x-=w; while(x<0) x+=w; return x;}

  var jumped=false, settle=0, pos=0, last=0, raf=0, visible=false, hovering=false, held=false, resumeAt=0, target=null;
  function running(){return clones.length && visible && !hovering && !held && !document.hidden && target===null && performance.now()>=resumeAt;}
  function tick(now){
    raf=requestAnimationFrame(tick);
    var dt=Math.min(64,now-(last||now)); last=now;
    if(!running()){pos=track.scrollLeft; track.classList.remove('is-auto'); return;}
    track.classList.add('is-auto');
    pos=wrap(pos+SPEED*dt/1000);
    track.scrollLeft=pos;
  }
  function pauseFor(ms){resumeAt=performance.now()+(ms||RESUME);}
  function start(){if(raf) return; addClones(); track.classList.add('is-loop'); pos=track.scrollLeft; last=0; raf=requestAnimationFrame(tick);}
  function stop(){cancelAnimationFrame(raf); raf=0; track.classList.remove('is-auto','is-loop'); removeClones();}

  btns.forEach(function(b){b.addEventListener('click',function(){
    var s=step(), dir=+b.dataset.dir;
    if(clones.length){
      // 1周の端をまたぐときは、見た目の同じ位置へ先に移してから送る。
      var cur=target!==null?target:track.scrollLeft;
      if(dir<0 && cur<s){cur+=loopWidth(); jumped=true; track.scrollLeft=cur;}
      if(dir>0 && cur>=loopWidth()){cur-=loopWidth(); jumped=true; track.scrollLeft=cur;}
      target=Math.round(cur/s)*s+dir*s;
    } else {
      var max=track.scrollWidth-track.clientWidth, base=target!==null?target:track.scrollLeft;
      target=Math.max(0,Math.min(max,Math.round(base/s)*s+dir*s));
    }
    pauseFor(RESUME+600);
    track.scrollTo({left:target,behavior:reduced.matches?'auto':'smooth'});
    // scrollend が来ない環境でも、自動の流れが止まったままにならないようにする。
    clearTimeout(settle); settle=setTimeout(function(){if(target!==null){target=null; if(clones.length) track.scrollLeft=wrap(track.scrollLeft); pos=track.scrollLeft; update();}},1500);
  });});
  function update(){
    if(clones.length){btns.forEach(function(b){b.disabled=false;}); return;}
    var max=track.scrollWidth-track.clientWidth-2;
    btns.forEach(function(b){var d=+b.dataset.dir; b.disabled=d<0?track.scrollLeft<=2:track.scrollLeft>=max;});
  }
  track.addEventListener('scrollend',function(){
    if(jumped){jumped=false; return;} // 端をまたぐ瞬間移動の scrollend は、送りの終わりではない。
    if(target!==null){target=null; if(clones.length){track.scrollLeft=wrap(track.scrollLeft);} pos=track.scrollLeft; pauseFor();}
    update();
  });
  track.addEventListener('mouseenter',function(){hovering=true;});
  track.addEventListener('mouseleave',function(){hovering=false; pauseFor(800);});
  track.addEventListener('focusin',function(){held=true;});
  track.addEventListener('focusout',function(){held=false; pauseFor();});
  ['pointerdown','touchstart'].forEach(function(e){track.addEventListener(e,function(){held=true; target=null;},{passive:true});});
  ['pointerup','pointercancel','touchend'].forEach(function(e){addEventListener(e,function(){if(held&&!track.contains(document.activeElement)){held=false; pauseFor();}},{passive:true});});
  track.addEventListener('wheel',function(){target=null; pauseFor();},{passive:true});
  track.addEventListener('scroll',function(){
    // 手で送って1周を越えたら、見た目を変えずに戻す。
    if(clones.length && !track.classList.contains('is-auto') && target===null){var w=loopWidth(); if(track.scrollLeft>=w) track.scrollLeft-=w;}
    requestAnimationFrame(update);
  },{passive:true});
  addEventListener('resize',function(){if(clones.length){track.scrollLeft=wrap(track.scrollLeft); pos=track.scrollLeft;} update();});
  new IntersectionObserver(function(es){visible=es[0].isIntersecting;},{threshold:0}).observe(track);

  function apply(){if(reduced.matches){stop();} else {start();} update();}
  reduced.addEventListener('change',apply);
  apply();
})();

// スマートフォンの下部固定ボタン。
(function(){
  var dock=document.querySelector('.cta-dock'); if(!dock) return;
  var contact=document.getElementById('contact'), contactVisible=false, ticking=false;
  function update(){
    ticking=false;
    var past=window.scrollY>window.innerHeight*0.55;
    dock.classList.toggle('is-on',past&&!contactVisible);
  }
  if(contact&&'IntersectionObserver' in window){
    new IntersectionObserver(function(es){contactVisible=es[0].isIntersecting;update();},{threshold:0.15}).observe(contact);
  }
  window.addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(update);}},{passive:true});
  update();
})();

// 見出しを、スクロールに合わせて1文字ずつ濃く塗り、ロゴの色の線を伸ばす（ホームのビジョン・会社概要。2026-11-29 代表）。
// data-fill を付けた見出しが対象。線は data-fill-rule で指定した要素の --p で伸ばす（なければ見出しのすぐ後ろに作る）。
// 読み込んだ時点で画面に入っている見出しは、スクロールを待たずに約1.4秒で塗り終える。動きを減らす設定では最初から全部見せる。
(function(){
  var vision=document.querySelector('.vision h2'); if(vision) vision.setAttribute('data-fill','');
  var items=[].slice.call(document.querySelectorAll('[data-fill]')); if(!items.length) return;
  var reduced=matchMedia('(prefers-reduced-motion: reduce)'), SOFT=7, t0=performance.now(), ticking=false;
  items=items.map(function(h){
    h.setAttribute('aria-label',h.textContent.trim());
    var chars=[], walker=document.createTreeWalker(h,NodeFilter.SHOW_TEXT), nodes=[], n;
    while((n=walker.nextNode())) if(n.textContent.trim()) nodes.push(n);
    nodes.forEach(function(node){
      var frag=document.createDocumentFragment(), t=node.textContent;
      for(var i=0;i<t.length;i++){ var c=document.createElement('span'); c.className='vc'; c.setAttribute('aria-hidden','true'); c.textContent=t[i]; frag.appendChild(c); chars.push(c); }
      node.parentNode.replaceChild(frag,node);
    });
    var sel=h.getAttribute('data-fill-rule'), rule=sel?h.closest(sel)||document.querySelector(sel):null;
    if(!rule && !h.hasAttribute('data-fill-norule')){ rule=document.createElement('div'); rule.className='fill-rule'; rule.setAttribute('aria-hidden','true'); h.after(rule); }
    var r=h.getBoundingClientRect();
    return {h:h, chars:chars, rule:rule, onLoad:r.top<innerHeight*0.9&&r.bottom>0};
  });
  document.documentElement.classList.add('fill-ready');
  function update(){
    ticking=false;
    var vh=innerHeight, tp=Math.min(1,(performance.now()-t0)/1400);
    items.forEach(function(it){
      var r=it.h.getBoundingClientRect();
      var p=reduced.matches?1:Math.max(0,Math.min(1,(vh*0.88-r.top)/(vh*0.5)));
      if(it.onLoad) p=Math.max(p,tp);
      var N=it.chars.length, head=p*(N+SOFT);
      for(var i=0;i<N;i++) it.chars[i].style.setProperty('--f',Math.max(0,Math.min(1,(head-i)/SOFT)).toFixed(3));
      if(it.rule) it.rule.style.setProperty('--p',Math.max(0,Math.min(1,p*1.25-0.25)).toFixed(3));
    });
    if(tp<1 && !reduced.matches) requestAnimationFrame(update);
  }
  addEventListener('scroll',function(){ if(!ticking){ ticking=true; requestAnimationFrame(update); } },{passive:true});
  addEventListener('resize',update); reduced.addEventListener('change',update);
  update();
})();

// 見出しの下や一覧の区切りにある、ロゴの色の線。ビジョンの線と同じく、スクロールに合わせて左から伸びる（上へ戻せば縮む）。2026-11-29 代表。
// 線が画面の下のほうに入ったところで伸び始め、画面の中ほどで伸び切る。動きを減らす設定では最初から伸び切っている。
(function(){
  var els=[].slice.call(document.querySelectorAll('.s-business .s-head, .news-list, .news-list > li'));
  if(!els.length) return;
  var reduced=matchMedia('(prefers-reduced-motion: reduce)'), ticking=false;
  document.documentElement.classList.add('line-move');
  function update(){
    ticking=false;
    var vh=innerHeight;
    els.forEach(function(el){
      var r=el.getBoundingClientRect();
      if(r.bottom<-vh||r.top>vh*2) return;
      var y=el.classList.contains('news-list')?r.top:r.bottom;   // 線のある辺（一覧は上、それ以外は下）
      var p=reduced.matches?1:Math.max(0,Math.min(1,(vh*0.92-y)/(vh*0.42)));
      el.style.setProperty('--sp',p.toFixed(4));
    });
  }
  addEventListener('scroll',function(){ if(!ticking){ ticking=true; requestAnimationFrame(update); } },{passive:true});
  addEventListener('resize',update); reduced.addEventListener('change',update);
  update();
})();

// 画面下に固定したボタン：マウスの位置を CSS 変数に入れ、光がカーソルについてくるようにする。
(function(){
  document.querySelectorAll('.cta-dock a').forEach(function(a){
    a.addEventListener('pointermove',function(e){
      if(e.pointerType!=='mouse') return;
      var r=a.getBoundingClientRect();
      a.style.setProperty('--mx',(e.clientX-r.left)+'px');
      a.style.setProperty('--my',(e.clientY-r.top)+'px');
    });
  });
})();
