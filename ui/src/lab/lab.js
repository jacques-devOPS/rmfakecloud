// The UI lab (#165): the controls and the mock of the app. The layout's data, its checks and
// its defaults are shared with the app (../layout/schema.js), so a preset means the same in both.
import {ALIGN,GROUPS,WHERE,PRESET,PRESET_NAMES,FONTS,GORD,PRESET_FORMAT,
  HEX,clone,tidy,findPart,sortBars,cleanLayout,fromPreset,presetOf,DEF_LAYOUT} from '../layout/schema.js';
import {useInApp} from '../layout/store.js';
import {NAMES,PARTS,SIZES,ALLBTN,OVER,ITEMS,FIXED,BACK} from '../layout/blocks.js';

// the build this lab came with (#186): the version the app's top bar shows
const BUILD=import.meta.env.VITE_APP_VERSION||'dev';
const ICON={
 thumbs:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="6" height="16" rx="1"/><path d="M13 4h8M13 9h8M13 14h8M13 19h8"/></svg>',
 prev:'<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>', next:'<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
 minus:'<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>', plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
 rotate:'<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',
 eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
 info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
 dl:'<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
 up:'<svg viewBox="0 0 24 24"><path d="M12 20V9M7 14l5-5 5 5M5 4h14"/></svg>',
 fit:'<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
 lay:'<svg viewBox="0 0 24 24"><rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/></svg>',
 folder:'<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10H3z"/></svg>', file:'<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/></svg>',
 back:'<svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
 side:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg>',
 newf:'<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10H3zM12 12v5M9.5 14.5h5"/></svg>', move:'<svg viewBox="0 0 24 24"><path d="M3 7h6l2 2h10v10H3zM10 14h6M13 11l3 3-3 3"/></svg>',
 edit:'<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>', trash:'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
 list:'<svg viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/></svg>', grid:'<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
 docs:'<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z"/></svg>', plug:'<svg viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 0 1-12 0zM12 18v3"/></svg>',
 link:'<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg>', screen:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1"/><path d="M8 20h8M12 16v4"/></svg>',
 cog:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/></svg>'};
const FITS={page:'Whole page',width:'Width',height:'Height',tablet:'Tablet size (100 %)'};
const LAYS={one:'One page',cont:'Continuous',two:'Two pages'};

// the lab's own view of the mock, around the layout
const DEF={screen:'viewer',vp:'desktop',edit:true,...DEF_LAYOUT};
const UI={fit:'page',layout:'two',rot:0,thumbs:true,props:true,page:1,side:false,sel:[]};
const KEY='rmf-ui-lab-3';
// a lab state from outside (storage): its view settings, then the layout, checked
function clean(src){
  const o={...clone(DEF),...cleanLayout(src)};if(!src||typeof src!=='object')return o;
  if(['viewer','library'].includes(src.screen))o.screen=src.screen;
  if(['desktop','tablet','phone'].includes(src.vp))o.vp=src.vp;
  if(typeof src.edit==='boolean')o.edit=src.edit;
  return o;
}
const $=id=>document.getElementById(id);
// text into HTML strings
const esc=t=>String(t).replace(/[&<>"']/g,ch=>`&#${ch.charCodeAt(0)};`);
const app=$('app');
const narrow=()=>S.vp==='phone';

/* ---------- the tree: find, take out, put in ---------- */
const has=(n,p)=>n.p===p||(n.c||[]).some(k=>has(k,p));
function parentOf(root,node){for(let i=0;i<(root.c||[]).length;i++){const k=root.c[i];if(k===node)return [root,i];const f=parentOf(k,node);if(f)return f}return null}
function takeOut(node){const f=parentOf(S.tree,node);if(f){f[0].c.splice(f[1],1);delete f[0].sz}}
function putAt(target,edge,node){
  const f=parentOf(S.tree,target);if(!f)return;
  const [P,i]=f,dir=edge==='left'||edge==='right'?'row':'col',before=edge==='left'||edge==='top';
  if(P.d===dir)P.c.splice(before?i:i+1,0,node);else P.c[i]={d:dir,c:before?[node,target]:[target,node]};
  delete P.sz;
}
function finish(){S.tree=tidy(S.tree);if(!S.tree.d)S.tree={d:'col',c:[S.tree]};sortBars(S.tree,S.align)}
function allBars(n,out=[]){if(n.bar)out.push(n);(n.c||[]).forEach(k=>allBars(k,out));return out}
function barOf(id){return allBars(S.tree).find(b=>b.bar.includes(id))}

/* ---------- state ---------- */
let S=clone(DEF),hist=[],picked=null;
try{const s=JSON.parse(localStorage.getItem(KEY));if(s)S=clean(s)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const dropPick=()=>{if(picked||zones.classList.contains('on')){picked=null;zones.classList.remove('on');zones.innerHTML='';$('ovpick').innerHTML=''}};
const change=f=>{dropPick();hist.push(clone(S));if(hist.length>60)hist.shift();f();finish();save();render()};

/* ---------- buttons ---------- */
function shown(id){
  const g=S.groups;
  if(id==='thumbs')return g.thumbs==='button'&&!!findPart(S.tree,'thumbs');
  if(id==='props')return g.props==='button'&&!!findPart(S.tree,'props');
  if(id==='rotate')return g.rotate==='button';
  if(id==='fitbtn')return g.fit==='button';
  if(id==='layoutbtn')return g.layout==='button';
  if(id==='view')return Object.values(g).includes('view');
  return true;
}
const zoomPct=()=>({page:78,width:112,height:78,tablet:100}[UI.fit]);
function item(id){
  const b=(a,c,t,p)=>`<button class="btn ${c||''}" data-a="${a}" title="${t}" aria-label="${t}"${p!==undefined?` aria-pressed="${p}"`:''}>`;
  switch(id){
   case 'thumbs':return b('thumbs','','Thumbnails',UI.thumbs)+ICON.thumbs+'</button>';
   case 'prev':return b('prev','','Previous page')+ICON.prev+'</button>';
   case 'next':return b('next','','Next page')+ICON.next+'</button>';
   case 'page':return `<input class="pin" value="${UI.page}" aria-label="Page" data-a="page"${S.edit?' tabindex="-1" readonly':''}>`;
   case 'count':return S.groups.layout==='count'?b('menu:count','anchor','Layout')+'/ 288</button>':'<span class="btn lbl">/ 288</span>';
   case 'zminus':return b('zminus','','Zoom out')+ICON.minus+'</button>';
   case 'zoom':return S.groups.fit==='zoom'?b('menu:zoom','anchor','Fit')+zoomPct()+' %</button>':'<span class="btn lbl">'+zoomPct()+' %</span>';
   case 'zplus':return b('zplus','','Zoom in')+ICON.plus+'</button>';
   case 'rotate':return b('rotate','','Rotate')+ICON.rotate+'</button>';
   case 'fitbtn':return b('menu:fitbtn','anchor','Fit')+ICON.fit+'</button>';
   case 'layoutbtn':return b('menu:layoutbtn','anchor','Layout')+ICON.lay+'</button>';
   case 'view':return b('menu:view','anchor','View')+ICON.eye+' View</button>';
   case 'props':return b('props','','Properties',UI.props)+ICON.info+'</button>';
   case 'export':return b('menu:export','anchor','Export')+ICON.dl+'</button>';
  }
}
const JOIN=[['prev','next','page','count'],['zminus','zoom','zplus']];

let LEAF=[]; // DOM index -> tree node, rebuilt on every render
const alignOf=id=>S.align[id]||'left';
function runsHTML(ids){
  let h='',i=0;
  while(i<ids.length){
    const set=JOIN.find(j=>j.includes(ids[i]));let run=[ids[i]];
    if(set)while(i+run.length<ids.length&&set.includes(ids[i+run.length]))run.push(ids[i+run.length]);
    const inner=run.map(r=>`<span class="it${picked&&picked.btn===r?' picked':''}" draggable="${S.edit}" data-id="${r}">${item(r)}</span>`).join('');
    h+=run.length>1?`<span class="grp">${inner}</span>`:inner;i+=run.length;
  }
  return h;
}
// a toolbar has three groups, left (or top), centre and right (or bottom); each button says which
function barHTML(n,vertical,cls){
  const k=LEAF.push(n)-1,ids=n.bar.filter(shown);
  const h=Object.keys(ALIGN).map(a=>{const g=ids.filter(i=>alignOf(i)===a);return g.length?`<span class="bz bz-${a}">${runsHTML(g)}</span>`:''}).join('');
  return `<div class="bar${vertical?' v':''}${cls?' '+cls:''}${picked&&picked.node===n?' picked':''}" data-leaf="${k}" data-name="Toolbar"><span class="hd" draggable="true" data-hd="${k}" role="button" tabindex="0" title="Drag onto any edge, or click and pick a place">⠿ Toolbar</span>${h}</div>`;
}

/* ---------- parts ---------- */
function pageHTML(n,w,rot){
  const lines=[22,28,34,40,46,52,58,64,70].map((t,k)=>`<i class="ln" style="top:${t}%;right:${12+(k*7)%18}%"></i>`).join('');
  return `<div class="pg" style="width:${w}px${rot&&UI.rot?`;transform:rotate(${UI.rot}deg)`:''}">${n===1?'<i class="tt"></i>':''}${lines}<span class="no">${n}</span></div>`;
}
function pagesHTML(){
  const box=app.querySelector('.pages');if(!box)return '';
  const W=box.clientWidth-16,Hh=box.clientHeight-16,two=UI.layout==='two',cols=two?2:1,ar=178/254;
  let w;
  if(UI.fit==='width')w=(W-10*(cols-1))/cols;else if(UI.fit==='tablet')w=Math.min(500,W);else w=Math.min(Hh*ar,(W-10*(cols-1))/cols);
  w=Math.max(60,Math.floor(w));
  if(UI.layout==='cont')return [0,1,2].map(k=>pageHTML(UI.page+k,w,1)).join('');
  return two?pageHTML(UI.page,w,1)+pageHTML(UI.page+1,w,1):pageHTML(UI.page,w,1);
}

function partInner(p,dir,withPages){
  const lib=S.screen==='library',r=(k,v)=>`<div><dt>${k}</dt><dd>${v}</dd></div>`;
  switch(p){
   case 'nav':return dir==='row'
     ?`<b>rm</b><span class="on">${ICON.docs}Docs</span><span>${ICON.plug}Integr.</span><span>${ICON.link}Connect</span><span>${ICON.screen}Share</span><span>${ICON.cog}Admin</span>`
     :`<b>rmfakecloud</b><span class="ver">${esc(BUILD)}</span>${narrow()?'':`<span class="on">Documents</span><span>Integrations</span><span>Connect</span><span>Screen Share</span><span>Admin</span>`}<span class="me">Account ▾</span>`;
   case 'side':{const f=n=>`<div class="in" data-a="open-lib">${ICON.folder} ${n}</div>`;return `<div data-a="open-lib">${ICON.folder} My Files</div>${f('Folder A')}${f('Folder B')}${f('Sample folder')}${f('Folder C')}<div>${ICON.trash} Trash</div>`}
   case 'crumbs':return `${drawerOn()?`<span class="ic" data-a="side" title="Folders" aria-label="Folders">${ICON.folder}</span>`:''}<span class="ic" data-a="open-lib" title="Back">${ICON.back}</span> My Files <i>›</i> Sample folder${lib?'':' <i>›</i> Sample document'}`;
   case 'thumbs':{const strip=dir==='col'&&(withPages||narrow()),w=S.size.thumbs,tw=strip?Math.round(w*.7):w;return [1,2,3,4,5,6,7,8].map(n=>`<div class="${n===UI.page||(UI.layout==='two'&&n===UI.page+1)?'cur':''}" data-a="goto:${n}">${pageHTML(n,tw,0)}${n}</div>`).join('')}
   case 'props':return `<header><h3>Properties</h3><button class="x" data-a="props" aria-label="Close properties">✕</button></header>
     <h4>Document</h4><dl>${r('Type','PDF')+r('Size','8.85 MB')+r('Pages','288')+r('Folder','Sample folder')+r('Last page read','101')+r('Orientation','Portrait')}</dl>
     <h4>PDF file</h4><dl>${r('Producer','Sample PDF library')+r('Page size','178 × 254 mm')+r('PDF version','1.4')+r('File size','8.51 MB')}</dl>`;
   case 'pages':return lib?libraryHTML():`<div class="pages ${UI.layout==='cont'?'cont':''}"></div>`;
  }
}
// is the part drawn at all on this screen, now
function live(p){
  if(S.screen==='library'&&(p==='thumbs'||p==='props'))return false;
  if(p==='thumbs')return UI.thumbs&&S.groups.thumbs!=='hidden';
  if(p==='props')return UI.props&&S.groups.props!=='hidden';
  return true;
}
// over the pages: chosen for the block, or, on the phone, as the app does there
function ovOf(n){if(narrow()&&n.p==='side')return 'drawer';if(narrow()&&n.p==='props')return 'cover';return n.o||null}
let OVL=[]; // blocks drawn over the pages, collected on every render
function ovHTML(n){
  const o=ovOf(n);
  if(n.bar)return S.screen==='library'?'':barHTML(n,false,'ov ov-float');
  if(o==='drawer'&&!UI.side)return '';
  if(!live(n.p))return '';
  return leafHTML(n,'ov',false,false,'ov ov-'+o);
}
const drawerOn=()=>{const n=findPart(S.tree,'side');return !!n&&ovOf(n)==='drawer'};
function leafHTML(n,dir,withPages,sized,ovCls){
  const p=n.p;if(!live(p))return '';
  const k=LEAF.push(n)-1,strip=dir==='strip'||(dir==='col'&&(withPages||narrow())),cls=p==='pages'?'':p;
  // a width only side by side with other blocks (in a row); stacked in a column, blocks
  // share the column's width (the widest block's size, set on the column)
  let style='';
  if(dir==='row'&&!strip&&!sized&&partWidth(p))style=`width:${partWidth(p)}px`;
  if(ovCls&&p!=='props'||ovCls==='ov ov-card')style=`width:${partWidth(p)}px`;
  const navCls=p==='nav'&&dir==='row'?'rail':cls;
  return `<div class="leaf ${navCls} ${p!=='pages'?(strip?'l-strip':'l-col'):'pagesleaf'}${ovCls?' '+ovCls:''} bd${picked&&picked.node===n?' picked':''}" data-leaf="${k}" data-name="${NAMES[p]}" data-part="${p}" style="${style}"><span class="hd" draggable="true" data-hd="${k}" role="button" tabindex="0" title="Drag onto any edge, or click and pick a place">⠿ ${NAMES[p]}</span>${partInner(p,dir,withPages)}</div>`;
}
const partWidth=p=>p==='thumbs'?S.size.thumbs+18:(S.size[p]||0);
function widest(n){if(ovOf(n))return 0;if(n.p)return SIZES[n.p]&&live(n.p)?partWidth(n.p):0;return Math.max(0,...(n.c||[]).map(widest))}
// on the phone screen there is no room side by side: rows are stacked as columns
const dirOf=n=>narrow()&&n.d==='row'?'col':n.d;
// blocks whose size can be dragged: parts other than the top menu and the path, and
// rows or columns holding such a part (toolbars keep their own size)
// a block takes a resize line unless it keeps its size (FIXED, blocks.js) or floats
function sizable(k){if(ovOf(k))return false;return k.c?k.c.some(sizable):!!(k.p&&!FIXED.has(k.p))}
let BOX=[]; // DOM index -> row or column node, rebuilt on every render
function nodeHTML(n,dir,withPages,sized){
  if((n.p||n.bar)&&ovOf(n)){OVL.push(n);return ''}
  if(n.p)return leafHTML(n,dir,withPages,sized);
  if(n.bar)return S.screen==='library'?'':barHTML(n,dir==='row');
  const d=dirOf(n),bi=BOX.push(n)-1,useSz=n.sz&&!narrow();
  // a row of only toolbars, the top menu and the path sets no height of its own: it stays
  // one strip (nothing turns vertical), the top menu and the path fill what is left
  const stripRow=d==='row'&&!sizable(n),cd=stripRow?'strip':d;
  const out=[];
  n.c.forEach((k,i)=>{
    if(narrow()&&n.d==='row'&&k.p==='thumbs')return;
    const mine=useSz&&sizable(k);
    const inner=nodeHTML(k,cd,has(n,'pages'),mine);if(!inner)return;
    const grow=mine||has(k,'pages')||(stripRow?FIXED.has(k.p):!narrow()&&!has(n,'pages')&&(k.c||Object.hasOwn(SIZES,k.p)));
    const w=!mine&&d==='row'&&k.c&&!has(k,'pages')?widest(k):0;
    const st=mine?`flex:${Math.max(1,n.sz[i])} 1 0`:w?`width:${w}px`:'';
    out.push({i,k,html:`<div class="${grow?'b-grow':'b-fix'} box b-${k.c?dirOf(k):d}" data-ci="${i}"${st?` style="${st}"`:''}>${inner}</div>`});
  });
  const name=k=>k.p?NAMES[k.p]:'blocks';
  return out.map((o,j)=>{
    const prev=out[j-1];
    const split=prev&&!narrow()&&sizable(prev.k)&&sizable(o.k)
      ?`<div class="split s-${d}" data-box="${bi}" role="separator" tabindex="0" aria-orientation="${d==='row'?'vertical':'horizontal'}" aria-label="Resize ${name(prev.k)} and ${name(o.k)}" title="Drag to resize"></div>`:'';
    return split+o.html;
  }).join('');
}

/* ---------- library ---------- */
const FILES=[['f','Folder A','—','2026-11-02'],['f','Folder B','—','2026-10-21'],['d','Sample document','8.85 MB','2026-03-08'],['d','Notes, week 12','1.2 MB','2026-11-30'],['d','Sample book','3.4 MB','2026-09-14'],['d','Meeting notebook','640 KB','2026-12-01'],['d','Reading list','95 KB','2026-08-19'],['d','Sketches','4.1 MB','2026-07-05']];
function libBar(){
  const n=UI.sel.length,b=(a,i,t,show=1)=>show?`<button class="btn" data-a="${a}" title="${t}" aria-label="${t}">${ICON[i]}${narrow()?'':' '+t}</button>`:'';
  const pos=S.lib.bar,cls=pos==='float'?'float':pos==='bottom'?'bottom':'';
  const selActs=n&&S.lib.sel==='bar'?`<span class="btn lbl">${n} selected</span>${b('noop','move','Move')}${b('noop','edit','Rename',n===1)}${b('noop','trash','Trash')}${b('clear','plus','Clear')}`:'';
  return `<div class="tb ${cls} r"><div class="zone">${b('noop','up','Upload')}${b('noop','newf','New folder')}${selActs}</div><div class="zone right">
   <span class="grp"><button class="btn" data-a="lv:list" aria-pressed="${S.lib.view==='list'}" aria-label="List">${ICON.list}</button><button class="btn" data-a="lv:grid" aria-pressed="${S.lib.view==='grid'}" aria-label="Grid">${ICON.grid}</button></span></div></div>`;
}

function libraryHTML(){
  const sel=i=>UI.sel.includes(i);
  const items=S.lib.view==='list'
   ?`<div class="lrow lhead bd"><span></span><span>Name</span><span>Size</span><span class="d">Modified</span></div>`+FILES.map(([k,n,s,d],i)=>`<div class="lrow bd ${sel(i)?'sel':''}" data-a="${k==='d'?'pick:'+i:'noop'}" data-open="${k==='d'?1:''}">${ICON[k==='f'?'folder':'file']}<span class="n">${n}</span><span class="m">${s}</span><span class="m d">${d}</span></div>`).join('')
   :`<div class="lgrid" style="--card:${S.lib.card}px">`+FILES.map(([k,n],i)=>`<div class="card ${sel(i)?'sel':''}" data-a="${k==='d'?'pick:'+i:'noop'}" data-open="${k==='d'?1:''}">${k==='f'?`<div class="fold">${ICON.folder}</div>`:pageHTML(i===2?1:i,S.lib.card,0)}<span>${n}</span></div>`).join('')+'</div>';
  const bar=libBar();
  return `${S.lib.bar==='top'?bar:''}<div class="lib r">${items}${S.lib.bar==='float'?bar:''}</div>${S.lib.bar==='bottom'?bar:''}
   <p style="font-size:.8em;color:var(--f2);opacity:.7;margin:6px 0 0">Click to select a document; double-click to open it.</p>`;
}

/* ---------- render ---------- */
function render(){
  const t=S.theme,st=app.style;
  [['--b1',t.b1],['--b2',t.b2],['--f1',t.f1],['--f2',t.f2],['--ac',t.ac],['--cv',t.cv],['--nav',t.nav],['--ring',t.ring+'px'],['--rad',t.rad+'px'],['--h',t.h+'px'],['--fs',t.fs+'px'],['--ln',t.lines?'1px':'0'],['--font',FONTS[t.font]],['--sh',t.shadow?'0 2px 10px rgba(0,0,0,.35)':'none'],['--hov',`color-mix(in srgb,${t.f1} ${t.hov}%,transparent)`]].forEach(([k,v])=>st.setProperty(k,v));
  $('frame').className='frame '+S.vp;
  app.className='app'+(narrow()?' narrow':'')+(t.style!=='outline'?' '+t.style:'')+(S.edit?' edit':'');
  LEAF=[];BOX=[];OVL=[];
  app.innerHTML=`<div class="box b-${dirOf(S.tree)} b-grow" style="height:100%">${nodeHTML(S.tree,null,true)}</div>`;
  const pl=app.querySelector('.pagesleaf');
  if(pl){
    const tog=drawerOn()&&!(findPart(S.tree,'crumbs')&&!ovOf(findPart(S.tree,'crumbs')))?`<button class="btn ov-tog" data-a="side" title="Folders" aria-label="Folders">${ICON.folder}</button>`:'';
    pl.classList.toggle('has-tog',!!tog);
    pl.insertAdjacentHTML('beforeend',tog+OVL.map(ovHTML).join(''));
  }
  const pg=app.querySelector('.pages');if(pg)pg.innerHTML=pagesHTML();
  controls();
}

/* ---------- menus in the preview ---------- */
let open=null;
function menuFor(anchor){
  const g=S.groups,sec=[];
  const fit=()=>'<h6>Fit</h6>'+Object.entries(FITS).map(([k,v])=>`<button data-a="fit:${k}">${v}<span>${UI.fit===k?'✓':''}</span></button>`).join('');
  const lay=()=>'<h6>Layout</h6>'+Object.entries(LAYS).map(([k,v])=>`<button data-a="layout:${k}">${v}<span>${UI.layout===k?'✓':''}</span></button>`).join('');
  if(anchor==='export')return '<button>PDF</button><button>PDF pages…</button><button>reMarkable file (.rmdoc)</button>';
  if(anchor==='fitbtn')return fit();
  if(anchor==='layoutbtn')return lay();
  if(g.fit===anchor)sec.push(fit());
  if(g.layout===anchor)sec.push(lay());
  const extra=[];
  if(g.rotate===anchor)extra.push('<button data-a="rotate">Rotate</button>');
  if(g.thumbs===anchor)extra.push(`<button data-a="thumbs">Thumbnails<span>${UI.thumbs?'✓':''}</span></button>`);
  if(g.props===anchor)extra.push(`<button data-a="props">Properties<span>${UI.props?'✓':''}</span></button>`);
  if(extra.length)sec.push(extra.join(''));
  return sec.join('<hr>');
}
function showMenu(btn,anchor){
  closeMenu();const html=menuFor(anchor);if(!html)return;
  const m=document.createElement('div');m.className='menu';m.setAttribute('role','menu');m.innerHTML=html;app.appendChild(m);
  const r=btn.getBoundingClientRect(),p=app.getBoundingClientRect(),mh=m.offsetHeight;
  let x=r.left-p.left;if(x+210>p.width)x=Math.max(4,r.right-p.left-210);
  let y=r.bottom-p.top+4;if(y+mh>p.height)y=Math.max(4,r.top-p.top-mh-4);
  m.style.left=x+'px';m.style.top=y+'px';open=m;
}
function closeMenu(){if(open){open.remove();open=null}}

app.addEventListener('click',e=>{
  if(zonesOn())return;
  const hd=e.target.closest('.hd');if(hd){pick({node:LEAF[+hd.dataset.hd]});return}
  if(S.edit){const it=e.target.closest('.it');if(it&&!e.target.closest('.menu')){pick({btn:it.dataset.id});return}}
  const el=e.target.closest('[data-a]');if(!el||el.tagName==='INPUT')return;
  const a=el.dataset.a;
  if(a.startsWith('menu:')){const was=open&&open.dataset.for===a;closeMenu();if(!was){showMenu(el,a.slice(5));if(open)open.dataset.for=a}return}
  const [k,v]=a.split(':');
  if(k==='fit')UI.fit=v;else if(k==='layout')UI.layout=v;else if(k==='rotate')UI.rot=(UI.rot+90)%360;
  else if(k==='thumbs')UI.thumbs=!UI.thumbs;else if(k==='props')UI.props=!UI.props;else if(k==='side')UI.side=!UI.side;
  else if(k==='prev')UI.page=Math.max(1,UI.page-(UI.layout==='two'?2:1));else if(k==='next')UI.page=Math.min(287,UI.page+(UI.layout==='two'?2:1));
  else if(k==='goto')UI.page=+v;else if(k==='zplus'||k==='zminus')UI.fit=k==='zplus'?'width':'page';
  else if(k==='open-lib'){S.screen='library';UI.side=false;save()}
  else if(k==='pick'){const i=+v;UI.sel=UI.sel.includes(i)?UI.sel.filter(x=>x!==i):[...UI.sel,i]}
  else if(k==='clear')UI.sel=[];else if(k==='lv'){S.lib.view=v;save()}
  closeMenu();render();
});
app.addEventListener('dblclick',e=>{const el=e.target.closest('[data-open="1"]');if(el){S.screen='viewer';UI.sel=[];save();render()}});
document.addEventListener('click',e=>{if(open&&!e.target.closest('.menu')&&!e.target.closest('[data-a^="menu:"]'))closeMenu()});

/* ---------- moving blocks: drop places on every edge of every block ---------- */
const zones=$('zones');
const zonesOn=()=>zones.classList.contains('on');
function pick(what){
  picked=what;render();
  const fr=$('frame').getBoundingClientRect(),moving=what.node||null;
  const movingName=moving?(moving.p?NAMES[moving.p]:'Toolbar'):ITEMS[what.btn];
  let h='';
  // a compass per block, shown on the block under the pointer (or tapped, or focused)
  app.querySelectorAll('[data-leaf]').forEach(el=>{
    const n=LEAF[+el.dataset.leaf];if(n===moving||ovOf(n))return;
    const r=el.getBoundingClientRect(),x=r.left-fr.left,y=r.top-fr.top,w=r.width,hh=r.height,name=el.dataset.name,k=+el.dataset.leaf;
    const b=(edge,sym,label)=>`<button type="button" class="zn${edge==='into'?' into':''}" data-e="${edge}" data-to="${k}:${edge}" data-box="${x},${y},${w},${hh}" title="${label}" aria-label="${label}">${sym}</button>`;
    const flat=hh<100||w<100;
    h+=`<div class="tgt" style="left:${x}px;top:${y}px;width:${w}px;height:${hh}px"><div class="cmp${flat?' flat':''}">${b('left','←','Left of '+name)}${b('top','↑','Above '+name)}${b('bottom','↓','Below '+name)}${b('right','→','Right of '+name)}</div></div>`;
  });
  // moving a button: a mark before every button of every toolbar, and after the last
  if(what.btn)app.querySelectorAll('.bar[data-leaf]').forEach(bar=>{
    const n=LEAF[+bar.dataset.leaf],k=+bar.dataset.leaf,v=bar.classList.contains('v');
    const its=[...bar.querySelectorAll('.it')].filter(it=>it.dataset.id!==what.btn),br=bar.getBoundingClientRect();
    // r: where the mark goes; at: the index in the toolbar's list; g: the group it joins
    const mark=(r,after,at,g,label)=>{
      const st=v?`left:${r.left-fr.left}px;top:${(after?r.bottom:r.top)-fr.top-7}px;width:${r.width}px;height:14px`:`left:${(after?r.right:r.left)-fr.left-7}px;top:${r.top-fr.top}px;width:14px;height:${r.height}px`;
      return `<button type="button" class="slot zn-slot" data-to="${k}:at:${at}:${g}" style="${st}" title="${label}" aria-label="${label}"></button>`;
    };
    const rest=n.bar.filter(i=>i!==what.btn);
    Object.keys(ALIGN).forEach(g=>{
      const mine=its.filter(it=>alignOf(it.dataset.id)===g);
      mine.forEach(it=>{h+=mark(it.getBoundingClientRect(),false,n.bar.indexOf(it.dataset.id),g,`Before ${ITEMS[it.dataset.id]}`)});
      const end=rest.filter(i=>GORD[alignOf(i)]<=GORD[g]).length,endAt=end<rest.length?n.bar.indexOf(rest[end]):n.bar.length;
      if(mine.length){const l=mine[mine.length-1];h+=mark(l.getBoundingClientRect(),true,endAt,g,`After ${ITEMS[l.dataset.id]}`)}
      else{ // an empty group: a mark where it would be
        // between the groups around it: after the last button before it, before the first after it
        const before=its.filter(it=>GORD[alignOf(it.dataset.id)]<GORD[g]).pop(),after=its.find(it=>GORD[alignOf(it.dataset.id)]>GORD[g]);
        const lo=before?(v?before.getBoundingClientRect().bottom:before.getBoundingClientRect().right)+10:(v?br.top+22:br.left+22);
        const hi=after?(v?after.getBoundingClientRect().top:after.getBoundingClientRect().left)-10:(v?br.bottom-8:br.right-8);
        if(hi-lo<14)return; // no room left between the groups
        const size=v?br.width:br.height,pos=g==='left'?lo:g==='right'?hi:(lo+hi)/2;
        const r=v?{left:br.left,top:pos,width:size,bottom:pos}:{left:pos,right:pos,top:br.top,height:size};
        h+=mark(r,false,endAt,g,`${ALIGN[g]} group (empty) of the toolbar`);
      }
    });
  });
  const ovs=moving?OVER[moving.bar?'bar':moving.p]:null;
  $('ovpick').innerHTML=ovs?Object.entries(ovs).map(([o,l])=>`<button type="button" class="sb ovb" data-ov="${o}" aria-pressed="${ovOf(moving)===o}">${l}</button>`).join('')+(ovOf(moving)?'<span>or an arrow docks it again</span>':''):'';
  zones.innerHTML=h+`<div class="shade" id="shade"></div><div class="hint">Moving ${movingName}: point at the block it goes next to and pick an arrow${what.btn?', or a mark inside a toolbar':''}. Esc or a click outside the blocks cancels.</div>`;
  zones.classList.add('on');
  const first=zones.querySelector(what.btn?'.slot':'.zn');if(first)first.focus({preventScroll:true});
}
// shade the half of the target block where the moved block will land
function shadeFor(btn){
  const sh=$('shade');if(!sh)return;
  if(!btn){sh.classList.remove('on');return}
  const [x,y,w,h]=btn.dataset.box.split(',').map(Number),e=btn.dataset.e;
  const r={left:[x,y,w/2,h],right:[x+w/2,y,w/2,h],top:[x,y,w,h/2],bottom:[x,y+h/2,w,h/2],into:[x,y,w,h]}[e];
  Object.assign(sh.style,{left:r[0]+'px',top:r[1]+'px',width:r[2]+'px',height:r[3]+'px'});
  sh.textContent=btn.title;sh.classList.add('on');
}
zones.addEventListener('pointerover',e=>shadeFor(e.target.closest('.zn')));
zones.addEventListener('pointerout',e=>{if(!e.relatedTarget||!e.relatedTarget.closest||!e.relatedTarget.closest('.zn'))shadeFor(null)});
zones.addEventListener('focusin',e=>shadeFor(e.target.closest('.zn')));
function endPick(){picked=null;zones.classList.remove('on');zones.innerHTML='';$('ovpick').innerHTML='';render()}
function dropOn(to){
  const [k,edge]=to.split(':'),target=LEAF[+k],what=picked;
  if(k==='ov'&&what&&what.node){picked=null;change(()=>{what.node.o=edge;if(edge==='drawer')UI.side=true;if(what.node.p==='props')UI.props=true});return}
  if(!target||!what)return endPick();
  picked=null;
  change(()=>{
    let node=what.node;
    if(what.btn){
      const b=barOf(what.btn);
      if(edge==='at'){ // into a toolbar, before the button at that place
        let [,,at,g]=to.split(':');at=+at;
        if(b===target&&b.bar.indexOf(what.btn)<at)at--;
        if(b)b.bar=b.bar.filter(i=>i!==what.btn);
        // the button joins the group of the mark
        if(g==='center'||g==='right')S.align[what.btn]=g;else delete S.align[what.btn];
        target.bar.splice(Math.min(at,target.bar.length),0,what.btn);return;
      }
      if(b)b.bar=b.bar.filter(i=>i!==what.btn);node={bar:[what.btn]};
    }
    else{takeOut(node);delete node.o}
    putAt(target,edge,node);
  });
  picked=null;zones.classList.remove('on');zones.innerHTML='';$('ovpick').innerHTML='';render();
}
zones.addEventListener('click',e=>{
  const d=e.target.closest('.zn,.slot');if(d)return dropOn(d.dataset.to);
  const t=e.target.closest('.tgt');
  if(t){zones.querySelectorAll('.tgt.show').forEach(x=>x.classList.remove('show'));t.classList.add('show');return} // a tap shows that block's arrows
  endPick();
});
zones.addEventListener('dragover',e=>{
  const t=e.target.closest('.tgt');if(t&&!t.classList.contains('show')){zones.querySelectorAll('.tgt.show').forEach(x=>x.classList.remove('show'));t.classList.add('show')}
  const d=e.target.closest('.zn,.slot');if(!d)return;e.preventDefault();zones.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));d.classList.add('over');if(d.classList.contains('zn'))shadeFor(d);
});
zones.addEventListener('drop',e=>{const d=e.target.closest('.zn,.slot');if(!d)return;e.preventDefault();dropOn(d.dataset.to)});
app.addEventListener('dragstart',e=>{
  const hd=e.target.closest('.hd'),it=e.target.closest('.it');
  if(!hd&&!(it&&S.edit))return;
  e.dataTransfer.setData('text/plain','block');e.dataTransfer.effectAllowed='move';
  const what=hd?{node:LEAF[+hd.dataset.hd]}:{btn:it.dataset.id};
  setTimeout(()=>pick(what),0);
});
document.addEventListener('dragend',()=>{if(zonesOn()&&!zones.querySelector('.over'))return});
app.addEventListener('keydown',e=>{const hd=e.target.closest('.hd');if(hd&&(e.key==='Enter'||e.key===' ')){e.preventDefault();hd.click()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();if(zonesOn())endPick();else if(UI.side&&drawerOn()){UI.side=false;render()}else if(document.body.classList.contains('full')){document.body.classList.remove('full');render()}}});

/* ---------- the controls column ---------- */
const opt=(o,v)=>Object.entries(o).map(([k,l])=>`<option value="${k}"${String(v)===k?' selected':''}>${l}</option>`).join('');
// a part's place: in the layout, over the pages (a group of its own, where the part has one), or hidden
function partChoices(p){
  const n=findPart(S.tree,p),v=n?ovOf(n)||'on':'off';
  return opt({on:'Shown'},v)+(OVER[p]?`<optgroup label="Over the pages">${opt(OVER[p],v)}</optgroup>`:'')+opt({off:'Hidden'},v);
}
// the theme presets: a card each, its name and colours, dark ones then light ones; the one
// in use is marked
function presetsHTML(){
  const same=k=>Object.keys(PRESET[k]).every(x=>S.theme[x]===PRESET[k][x]);
  const card=k=>{const t=PRESET[k];return `<button type="button" data-p="${k}" aria-pressed="${same(k)}" title="${PRESET_NAMES[k][0]}"><span class="sw">${[t.b1,t.b2,t.f1,t.ac,t.nav].map(c=>`<i style="background:${c}"></i>`).join('')}</span>${PRESET_NAMES[k][0]}${same(k)?' ✓':''}</button>`};
  return ['dark','light'].map(kind=>`<h3>${kind==='dark'?'Dark':'Light'}</h3><div class="grid">${Object.keys(PRESET_NAMES).filter(k=>PRESET_NAMES[k][1]===kind).map(card).join('')}</div>`).join('');
}
function controls(){
  $('presets').innerHTML=presetsHTML();
  document.querySelectorAll('#screen button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===S.screen));
  document.querySelectorAll('#vp button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S.vp));
  $('editmode').checked=S.edit;
  document.querySelectorAll('#mode button').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.m==='edit')===S.edit));
  $('full').textContent=document.body.classList.contains('full')?'Leave full screen':'Full screen';
  $('parts').innerHTML=PARTS.map(p=>`<div class="row"><label for="pt-${p}">${NAMES[p]}</label>${p==='pages'?'<span class="note">always shown</span>':`<select id="pt-${p}" data-pt="${p}">${partChoices(p)}</select>${narrow()&&OVER[p]&&findPart(S.tree,p)?'<span class="note">as on the phone</span>':''}`}</div>`+
    (SIZES[p]?`<div class="row"><label for="s-${p}">${NAMES[p]}: width, px</label><input type="number" id="s-${p}" data-sz="${p}" min="${SIZES[p][0]}" max="${SIZES[p][1]}" step="10" value="${S.size[p]}"></div>`:'')).join('');
  $('groups').innerHTML=Object.entries(GROUPS).map(([g,n])=>{
    const o=Object.fromEntries(Object.entries(WHERE).filter(([w])=>!((w==='zoom'||w==='count')&&!['fit','layout'].includes(g))&&!(w==='hidden'&&['fit','layout'].includes(g))));
    return `<div class="row"><label for="g-${g}">${n}</label><select id="g-${g}" data-g="${g}">${opt(o,S.groups[g])}</select></div>`}).join('');
  $('items').innerHTML=ALLBTN.map(id=>`<li class="${shown(id)&&barOf(id)?'':'off'}"><span>${ITEMS[id]}</span><select data-b="${id}" aria-label="${ITEMS[id]}">${opt({left:'Toolbar, left',center:'Toolbar, centre',right:'Toolbar, right',off:'Hidden'},barOf(id)?alignOf(id):'off')}</select></li>`).join('');
  $('lib').innerHTML=`<div class="row"><label for="l-view">View</label><select id="l-view" data-l="view">${opt({list:'List',grid:'Grid'},S.lib.view)}</select></div>
   <div class="row"><label for="l-bar">Action bar</label><select id="l-bar" data-l="bar">${opt({top:'Top',bottom:'Bottom',float:'Floating'},S.lib.bar)}</select></div>
   <div class="row"><label for="l-sel">Selection actions</label><select id="l-sel" data-l="sel">${opt({bar:'In the action bar',none:'Hidden'},S.lib.sel)}</select></div>
   <div class="row"><label for="l-card">Grid card width, px</label><input type="number" id="l-card" data-l="card" min="90" max="220" step="10" value="${S.lib.card}"></div>`;
  const t=S.theme,num=(k,l,min,max)=>`<div class="row"><label for="t-${k}">${l}</label><input type="number" id="t-${k}" data-t="${k}" min="${min}" max="${max}" value="${t[k]}"></div>`;
  const col=(k,l)=>`<div class="row"><label for="t-${k}">${l}</label><input type="color" id="t-${k}" data-t="${k}" value="${t[k]}"></div>`;
  const sel=(k,l,o)=>`<div class="row"><label for="t-${k}">${l}</label><select id="t-${k}" data-t="${k}">${opt(o,t[k])}</select></div>`;
  $('theme').innerHTML='<h3>Colours</h3>'+col('b1','Background')+col('nav','Top menu')+col('cv','Behind the pages')+col('b2','Background, deep')+col('f1','Text')+col('f2','Text, quiet; borders')+col('ac','Accent (hover, focus, on)')+
   '<h3>Shape and type</h3>'+sel('font','Font',{system:'System',inter:'Inter',serif:'Serif',mono:'Monospace'})+num('fs','Text size, px',12,18)+num('h','Button height, px',24,48)+num('rad','Corner radius, px',0,18)+
   sel('style','Buttons',{outline:'Outlined',filled:'Filled',ghost:'No border'})+sel('lines','Dividing lines',{1:'Shown',0:'None'})+sel('shadow','Page shadow',{0:'None',1:'Soft'})+num('hov','Hover fill, %',0,40)+num('ring','Focus ring, px',1,5);
  $('out').textContent=output();
  $('undo').disabled=!hist.length;
}
function treeText(n){const o=n.o?' ('+(OVER[n.bar?'bar':n.p][n.o]).toLowerCase()+')':'';if(n.p)return NAMES[n.p]+o;if(n.bar)return 'Toolbar('+n.bar.map(i=>ITEMS[i]).join(', ')+')'+o;return (n.d==='row'?'row[ ':'column[ ')+n.c.map(treeText).join(', ')+' ]'}
function output(){
  const t=S.theme;
  return `Layout: ${treeText(S.tree)}
Toolbar groups: centre ${ALLBTN.filter(i=>alignOf(i)==='center').map(i=>ITEMS[i]).join(', ')||'—'}; right ${ALLBTN.filter(i=>alignOf(i)==='right').map(i=>ITEMS[i]).join(', ')||'—'}
Sizes: folder tree ${S.size.side}px, thumbnails ${S.size.thumbs}px, properties ${S.size.props}px
Menus: ${Object.entries(S.groups).map(([g,w])=>GROUPS[g]+' → '+WHERE[w]).join('; ')}
Library: ${S.lib.view}, action bar ${S.lib.bar}, selection actions ${S.lib.sel}, card ${S.lib.card}px

// ui/src/theme.scss
$background1: ${t.b1};
$background2: ${t.b2};
$foreground1: ${t.f1};
$foreground2: ${t.f2};
$action: ${t.ac};
$app-hover-fill: rgba(255, 255, 255, ${(t.hov/100).toFixed(2)});
$app-focus-ring-width: ${t.ring}px;
// new: top menu ${t.nav}, behind the pages ${t.cv}, radius ${t.rad}px, control ${t.h}px, text ${t.fs}px,
// font ${t.font}, buttons ${t.style}, lines ${t.lines?'on':'off'}, page shadow ${t.shadow?'on':'off'}

${JSON.stringify({tree:S.tree,size:S.size,groups:S.groups,lib:S.lib,align:S.align,theme:S.theme})}`;
}
// where a part or button comes back when shown again
function showPart(p){const pages=findPart(S.tree,'pages');putAt(pages,BACK[p],{p})}
function showButton(id){const b=allBars(S.tree)[0];if(b)b.bar.push(id);else putAt(findPart(S.tree,'pages'),'top',{bar:[id]})}
document.querySelector('.stagebar').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m)return change(()=>{S.edit=b.dataset.m==='edit'});
  if(b.id==='full'){document.body.classList.toggle('full');render()}
  if(b.dataset.ov&&picked&&picked.node)return dropOn('ov:'+b.dataset.ov);
});
/* ---------- resizing: the line between two blocks ---------- */
// sizes of a row's or column's blocks, in pixels as drawn now (sizable blocks only)
function measure(split){
  const box=BOX[+split.dataset.box],axis=split.classList.contains('s-row')?'width':'height';
  const sz=box.c.map(()=>0);
  [...split.parentElement.children].forEach(el=>{if(el.dataset.ci!==undefined&&sizable(box.c[+el.dataset.ci]))sz[+el.dataset.ci]=Math.max(1,Math.round(el.getBoundingClientRect()[axis]))});
  // a block not drawn now (closed, or not on this screen) keeps its weight, or gets its usual
  // width, so it does not come back squeezed to nothing
  box.c.forEach((k,i)=>{if(!sz[i]&&sizable(k))sz[i]=box.sz&&box.sz[i]>0?box.sz[i]:axis==='width'&&k.p&&partWidth(k.p)?partWidth(k.p):200});
  return {box,axis,sz,a:+split.previousElementSibling.dataset.ci,b:+split.nextElementSibling.dataset.ci};
}
function moveSplit(m,delta){
  const sz=[...m.sz],tot=sz[m.a]+sz[m.b],min=Math.min(60,Math.floor(tot/2));
  sz[m.a]=Math.round(Math.max(min,Math.min(tot-min,sz[m.a]+delta)));sz[m.b]=tot-sz[m.a];
  return sz;
}
function applyLive(split,m,sz){[...split.parentElement.children].forEach(el=>{if(el.dataset.ci!==undefined&&sz[+el.dataset.ci])el.style.flex=`${sz[+el.dataset.ci]} 1 0`})}
app.addEventListener('pointerdown',e=>{
  const split=e.target.closest('.split');if(!split||zonesOn())return;
  e.preventDefault();split.setPointerCapture(e.pointerId);split.classList.add('drag');
  const m=measure(split),start=m.axis==='width'?e.clientX:e.clientY;let sz=m.sz,moved=false;
  applyLive(split,m,sz);
  const mv=ev=>{moved=true;sz=moveSplit(m,(m.axis==='width'?ev.clientX:ev.clientY)-start);applyLive(split,m,sz)};
  const up=()=>{split.removeEventListener('pointermove',mv);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);if(moved)change(()=>{m.box.sz=sz});else render()};
  split.addEventListener('pointermove',mv);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
});
app.addEventListener('keydown',e=>{
  const split=e.target.closest('.split');if(!split||zonesOn())return;
  const k={ArrowLeft:-16,ArrowUp:-16,ArrowRight:16,ArrowDown:16}[e.key];if(!k)return;
  e.preventDefault();const m=measure(split),bi=split.dataset.box,ci=split.nextElementSibling.dataset.ci;
  change(()=>{m.box.sz=moveSplit(m,k)});
  const again=[...app.querySelectorAll(`.split[data-box="${bi}"]`)].find(x=>x.nextElementSibling&&x.nextElementSibling.dataset.ci===ci);if(again)again.focus();
});

const ctl=document.querySelector('.ctl');
const clampNum=el=>Math.min(+el.max,Math.max(+el.min,+el.value||+el.min));
ctl.addEventListener('change',e=>{
  const el=e.target,d=el.dataset;
  if(el.id==='editmode')return change(()=>{S.edit=el.checked;picked=null});
  if(d.pt)return change(()=>{let n=findPart(S.tree,d.pt);if(el.value==='off'){if(n)takeOut(n);return}if(!n){showPart(d.pt);n=findPart(S.tree,d.pt)}if(OVER[d.pt]&&Object.hasOwn(OVER[d.pt],el.value)){n.o=el.value;if(el.value==='drawer')UI.side=true;if(d.pt==='props')UI.props=true}else delete n.o});
  if(d.b)return change(()=>{const b=barOf(d.b);if(el.value==='off'){if(b)b.bar=b.bar.filter(i=>i!==d.b);return}if(!b)showButton(d.b);if(el.value==='left')delete S.align[d.b];else if(ALIGN[el.value])S.align[d.b]=el.value});
  // a width typed in wins over dragged sizes: the row or column holding that part goes back to widths
  if(d.sz)return change(()=>{S.size[d.sz]=clampNum(el);const f=findPart(S.tree,d.sz);if(f){const pf=parentOf(S.tree,f);if(pf)delete pf[0].sz}});
  if(d.g)return change(()=>S.groups[d.g]=el.value);
  if(d.l)return change(()=>S.lib[d.l]=el.type==='number'?clampNum(el):el.value);
  if(d.t){const k=d.t;return change(()=>S.theme[k]=el.type==='number'?clampNum(el):(k==='lines'||k==='shadow')?+el.value:el.value)}
});
ctl.addEventListener('input',e=>{const el=e.target;if(el.type==='color'&&HEX.test(el.value)){S.theme[el.dataset.t]=el.value;save();app.style.setProperty('--'+el.dataset.t,el.value);$('out').textContent=output()}});
ctl.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.s)return change(()=>S.screen=b.dataset.s);
  if(b.dataset.v)return change(()=>S.vp=b.dataset.v);
  if(b.dataset.p){const p=b.dataset.p;change(()=>S.theme={...PRESET[p]});const c=$('presets').querySelector(`[data-p="${p}"]`);if(c)c.focus();return} // the cards are drawn again: focus back on the one picked
  if(b.id==='reset')return change(()=>{const vp=S.vp,sc=S.screen;S=clone(DEF);S.vp=vp;S.screen=sc;picked=null});
  if(b.id==='undo'&&hist.length){dropPick();S=hist.pop();save();render();return}
  if(b.id==='copy')navigator.clipboard.writeText(output()).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy settings',1400)},()=>{b.textContent='Select the text below';setTimeout(()=>b.textContent='Copy settings',2000)});
});

/* ---------- presets as files ---------- */
const pmsg=t=>{$('pmsg').textContent=t};
$('savep').addEventListener('click',()=>{
  const name=$('pname').value.trim().replace(/[^A-Za-z0-9 ._-]/g,'')||'preset';
  const url=URL.createObjectURL(new Blob([JSON.stringify(presetOf(S),null,2)],{type:'application/json'}));
  const a=Object.assign(document.createElement('a'),{href:url,download:name+'.json'});
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  pmsg('Saved as '+name+'.json');
});
$('loadp').addEventListener('click',()=>$('presetfile').click());
// the app in this browser uses this layout (#165 step 3); the account menu switches back
$('useapp').addEventListener('click',()=>{
  pmsg(useInApp(S)?'The app in this browser now uses this layout: open or reload it. Account menu → Layout switches back to the default.':'Could not save in this browser (storage refused).');
});
$('presetfile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  let p;try{p=JSON.parse(await f.text())}catch(err){return pmsg('Not a preset: the file is not JSON.')}
  // only known keys with allowed values are taken (schema.js); anything else keeps its default
  const r=fromPreset(p);
  if(!r)return pmsg('Not a preset of this lab ('+PRESET_FORMAT+').');
  change(()=>{S={...S,...r.layout}});
  pmsg('Loaded '+f.name+(r.v1?' (an older preset: its theme and menus; the layout is the default)':''));
});

const ro=new ResizeObserver(()=>{const p=app.querySelector('.pages');if(p)p.innerHTML=pagesHTML()});
$('labbuild').textContent=BUILD;
ro.observe($('frame'));
sortBars(S.tree,S.align);render();
