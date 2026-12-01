// AI事業・農業事業のアイコンと、事業モデル・事例のタブ。
(function(){
  if(window.lucide&&lucide.createIcons) lucide.createIcons();
  document.querySelectorAll('[role="tablist"]').forEach(function(list){
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const panelId = tab => tab.getAttribute('aria-controls');
    const fragmentTab = () => tabs.find(tab => '#' + panelId(tab) === location.hash);

    function select(tab,focus){
      tabs.forEach(function(t){
        var on=t===tab; t.setAttribute('aria-selected',on?'true':'false'); t.tabIndex=on?0:-1;
        var p=document.getElementById(panelId(t)); if(p) p.hidden=!on;
      });
      if(focus) tab.focus();
    }

    function selectFromTab(tab, focus) {
      select(tab, focus);
      if (fragmentTab()) history.replaceState(history.state, '', '#' + panelId(tab));
    }

    function selectFromFragment() {
      const tab = fragmentTab();
      if (!tab) return;
      select(tab, false);
      // 初期状態で非表示のパネルは、表示してから目的の位置へ移動する。
      document.getElementById(panelId(tab)).scrollIntoView({behavior: 'instant'});
    }

    tabs.forEach(function(t,i){
      t.addEventListener('click',function(){selectFromTab(t,false);});
      t.addEventListener('keydown',function(e){
        var k=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0; if(!k) return;
        e.preventDefault(); selectFromTab(tabs[(i+k+tabs.length)%tabs.length],true);
      });
    });
    const current = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
    select(current || tabs[0], false);
    selectFromFragment();
    window.addEventListener('hashchange', selectFromFragment);
  });
})();

// 事例・事業モデルのタブを、スクロールで順に進むようにする（押す人が少ないため。2026-11-29 代表）。
// タブの帯を画面の上に留め、パネルは縦に全部並べる。いま読んでいるパネルのタブが選ばれ、線が進む。
// タブを押すと、そのパネルまでスクロールする。
(function(){
  var HEADER=88;
  document.querySelectorAll('[role="tablist"]').forEach(function(list){
    var tabs=[].slice.call(list.querySelectorAll('[role="tab"]'));
    var panels=tabs.map(function(t){ return document.getElementById(t.getAttribute('aria-controls')); });
    if(tabs.length<2||panels.some(function(p){return !p;})) return;
    var wrap=document.createElement('div'); wrap.className='stab';
    list.parentNode.insertBefore(wrap,list); wrap.appendChild(list);
    panels.forEach(function(p){ wrap.appendChild(p); p.hidden=false; p.classList.add('stab-panel'); });
    list.classList.add('stab-bar');
    list.hidden=true;   // タブの帯は出さない（2026-11-29 代表「これなくていい」）。パネルを縦に並べるだけにする
    // 押して切り替える元の仕組みが hidden を付け直しても、全部見せたままにする
    new MutationObserver(function(ms){ ms.forEach(function(m){ if(m.target.hidden) m.target.hidden=false; }); })
      .observe(wrap,{subtree:true,attributes:true,attributeFilter:['hidden']});
    var ticking=false;
    function offset(){ var h=document.querySelector('.site-header'); return (h?h.offsetHeight:HEADER)+list.offsetHeight+24; }
    function update(){
      ticking=false;
      var line=offset(), act=0, fills=[];
      panels.forEach(function(p,k){
        var r=p.getBoundingClientRect();
        if(r.top<=Math.max(line+40,innerHeight*0.5)) act=k;
        fills[k]=Math.max(0,Math.min(1,(line-r.top)/Math.max(1,r.height)));
      });
      tabs.forEach(function(t,k){
        var sel=k===act; t.setAttribute('aria-selected',sel?'true':'false'); t.tabIndex=sel?0:-1;
        t.style.setProperty('--fill',k<act?1:k===act?Math.max(0.04,fills[k]):0);
      });
    }
    tabs.forEach(function(t,k){
      t.addEventListener('click',function(e){
        e.stopImmediatePropagation();
        var y=panels[k].getBoundingClientRect().top+scrollY-offset()+8;
        scrollTo({top:y,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      },true);
    });
    addEventListener('scroll',function(){ if(!ticking){ ticking=true; requestAnimationFrame(update); } },{passive:true});
    addEventListener('resize',update); addEventListener('load',update);
    update();
  });
})();
