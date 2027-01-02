// The UI lab (#165): the controls and the mock of the app. The layout's data, its checks and
// its defaults are shared with the app (../layout/schema.js), so a preset means the same in both.
import {ALIGN,GROUPS,WHERE,PRESET,PRESET_NAMES,FONTS,GORD,PRESET_FORMAT,shownOn,isLibraryBar,isPagesBox,menuSections,sizable as isSizable,moveShare,cellOf,weightsOf,minOf,partWidth as partWidthOf,hasPart,dirOf as dirOfS,stripRow,allBars,allNamed,allOf,cleanName,isDropdown,PLACES,placeOf,
  HEX,clone,tidy,findPart,sortBars,cleanLayout,fromPreset,presetOf,DEF_LAYOUT,cleanSettings,settingsOf,layoutFor,withView,viewOf,overOn,hiddenOn,hidesOn,setHide,thumbVars,thumbBox,hugSize,linesOf,moveSteps,acrossOf,hugAt,parentOf,THUMB,hiddenOf,noWayOut,MOST_MADE,isBlock,blocksOf,closesOnPick,showsOf,showIn,anchorOf,setAnchor,anchorBar} from '../layout/schema.js';
import {FUNCTIONS,callOf,fnOf,canRun,runsAlone,pressOf,LOOKS,ICONS,FIT_NAMES,LAYOUT_NAMES,MARGINS,marginName,SORT_NAMES} from '../layout/functions.js';
import {barWidth} from '../layout/scrollbar.js';
import {installFieldStyle,layFields} from '../layout/fields.js';
import ICON from 'virtual:icon-text'; // the app's icons (icons.js), as text
import {DEFAULT_SORT,nextSort,sortItems} from '../pages/Documents/sort.js';
import {makeReader,installHideStyle} from '../layout/reading.js';
import {useInApp} from '../layout/store.js';
import {NAMES,PARTS,SITES,SHOWS,SIZES,ALLBTN,LIBBTN,OVER,ITEMS,FIXED,MENU,ALLIDS,HUG} from '../layout/blocks.js';

// the build this lab came with (#186): the version the app's top bar shows
const BUILD=import.meta.env.VITE_APP_VERSION||'dev';
// the lab's own view of the mock, around the layout
const DEF={screen:'viewer',vp:'desktop',edit:true,...DEF_LAYOUT};
// (thumbs, props: open at the start, as in the app: usePanel, #330; site: in Try, the page not
// about documents that is open in the Page viewer, #328)
const UI={fit:'page',margin:MARGINS[0],layout:'spread',rot:0,thumbs:true,props:true,page:1,side:false,site:null,sel:[],sort:DEFAULT_SORT};
const KEY='rmf-ui-lab-3';
// a lab state from outside (storage): its view settings, then the layout, checked
function clean(src){
  const o={...clone(DEF),...cleanLayout(src)};
  // the other views' layouts (LAB step 5e: one layout per kind of screen, one theme)
  o.views=src&&src.views?cleanSettings({theme:o.theme,views:src.views}).views:settingsOf(o).views;
  if(!src||typeof src!=='object')return o;
  if(['viewer','library'].includes(src.screen))o.screen=src.screen;
  if(['desktop','tablet','phone'].includes(src.vp))o.vp=src.vp;
  if(typeof src.edit==='boolean')o.edit=src.edit;
  if(src.auto===true)o.auto=true;
  return o;
}
// the settings being edited: the view shown (S, with the theme) and the others (S.views)
const settings=()=>withView({theme:S.theme,views:S.views},S.vp,S);
// another kind of screen: the one shown kept in the settings, the other's layout shown (the
// desktop one for a view never made)
function showView(vp){const set=settings();S={...S,...layoutFor(set,vp),views:set.views,vp};picked=null}
const $=id=>document.getElementById(id);
// text into HTML strings
const esc=t=>String(t).replace(/[&<>"']/g,ch=>`&#${ch.charCodeAt(0)};`);
const app=$('app');
const narrow=()=>S.vp==='phone';

/* ---------- the tree: find, take out, put in ---------- */
const has=hasPart; // shared (schema.js)
const isMade=n=>!!(n.name&&n.c); // a group of blocks (a layout made before #328)
// a block is called by what it shows, unless it has a name of its own (#328)
const blockName=n=>n.name||(n.p?NAMES[n.p]:barName(n));
const handleName=n=>esc(blockName(n))+(n.anchor?' (Anchor)':'');
// how a block may go over the pages (blocks.js): a group, as a toolbar; not the Page viewer
const overs=n=>n.c?has(n,'pages')?null:OVER.bar:OVER[showsOf(n)];
// where a block sits (its row or column, its place there): parentOf, shared with the app (schema.js)
function takeOut(node){const f=parentOf(S.tree,node);if(f){f[0].c.splice(f[1],1);delete f[0].sz}}
function putAt(target,edge,node){
  const f=parentOf(S.tree,target);if(!f)return;
  const [P,i]=f,dir=edge==='left'||edge==='right'?'row':'col',before=edge==='left'||edge==='top';
  if(P.d===dir)P.c.splice(before?i:i+1,0,node);else P.c[i]={d:dir,c:before?[node,target]:[target,node]};
  delete P.sz;
}
// a new block: above the Page viewer, or at the top when there is none
function addBlock(node){const pages=findPart(S.tree,'pages');if(pages)putAt(pages,'top',node);else S.tree={d:'col',c:[node,S.tree]}}
// another choice in a block's "Shows". Buttons it held are kept on it (`kept`, until the lab is
// loaded again) for when it shows buttons again: those not put elsewhere meanwhile
function setShows(n,what){
  if(!what||what===showsOf(n))return;
  change(()=>{
    if(n.bar)n.kept=n.bar;
    showIn(n,what,(n.kept||[]).filter(i=>(ITEMS[i]||S.menus[i])&&!barOf(i)&&!menuOf(i)));
    if(what==='props')UI.props=true;if(what==='thumbs')UI.thumbs=true; // not closed at once
  });
}
const showsSelect=(n,attrs)=>`<select ${attrs} aria-label="${esc(blockName(n))} shows">${n.p==='empty'?'<option value="" selected>Choose…</option>':''}${Object.entries(SHOWS).map(([g,o])=>`<optgroup label="${g}">${opt(o,showsOf(n))}</optgroup>`).join('')}</select>`;
// with a page not about documents open, only the Page viewers and the anchor show (#328)
const stays=n=>{const a=anchorOf(S.tree);return !UI.site||has(n,'pages')||!!a&&(inside(a,n)||inside(n,a))};
function finish(){S.tree=tidy(S.tree);if(!S.tree.d)S.tree={d:'col',c:[S.tree]};sortBars(S.tree,S.align)}
function barOf(id){return allBars(S.tree).find(b=>b.bar.includes(id))}
// menus: the account menu and the items made in the lab (dd1..dd99: a menu or a button, #256),
// with what they hold in S.menus: entries, and functions they call (functions.js)
const isMenu=id=>id==='account'||isDropdown(id);
const menuOf=id=>Object.keys(S.menus).find(m=>S.menus[m].items.includes(id));
// the item itself, or the outermost menu holding it (a made menu may sit in another's list)
const topOf=id=>{const m=menuOf(id);return m?topOf(m):id};
const nameOf=id=>ITEMS[id]||(S.menus[id]&&S.menus[id].name)||(fnOf(id)&&fnOf(id).name)||id;
// where an item is, in words: its toolbar (by the block holding it, or numbered when there
// are several), its group; its dropdown; or Hidden
function locOf(id){
  const m=menuOf(id);if(m)return 'in '+nameOf(m)+' ▾'+(barOf(topOf(m))?'':' (hidden)');
  const b=barOf(id);if(!b)return 'Hidden';
  const nb=allNamed(S.tree).find(n=>inside(n,b)),plain=allBars(S.tree).filter(x=>blockName(x)==='Toolbar');
  const name=b.name?b.name:nb?nb.name:barName(b)==='Toolbar'&&plain.length>1?'Toolbar '+(plain.indexOf(b)+1):barName(b);
  return name+(ovOf(b)==='float'?' (floating)':'')+', '+{left:'left',center:'centre',right:'right'}[alignOf(id)];
}
/* ---------- renaming a dropdown or a block made in the lab, in place ---------- */
let renaming=null; // a dropdown id, or a block
// a block's handle: its name, ✎ and ×; or the box its name is typed in. `k`: its place in LEAF
function handle(n,k){
  if(renaming===n)return `<span class="hdname">${renameBox(n.name||'')}</span>`;
  const name=esc(blockName(n)),rm=S.edit&&canRemove(n)?`<button type="button" class="rmb rmx" data-rm="${k}" title="Remove ${name}" aria-label="Remove ${name}">×</button>`:'';
  return `<span class="hd" draggable="true" data-hd="${k}" role="button" tabindex="0" title="Drag onto any edge, or click and pick a place; double-click or F2 renames it">⠿ ${handleName(n)}${S.edit?renameBtn(k,blockName(n)):''}${rm}</span>`;
}
// removing a block: a toolbar's buttons go to Hidden buttons, its menu items and dropdowns
// into the anchor's toolbar; a group is undone, its blocks staying in place. Not the anchor (#328)
const canRemove=n=>!n.anchor;
function removeBlock(n){
  if(!canRemove(n))return;
  if(n.p){takeOut(n);return}
  if(n.bar){
    const keep=n.bar.filter(i=>MENU.includes(i)||isMenu(i));
    takeOut(n);
    const home=anchorBar(S.tree);if(home)home.bar.push(...keep);
    return;
  }
  if(isMade(n)){delete n.name;delete n.o;delete n.at;delete n.hide} // tidy then merges or drops the plain row or column
}
// the ✎ beside a name: a dropdown's id, or a block's place in LEAF
const renameBtn=(what,name)=>`<button type="button" class="rmb rnb" data-rnm="${what}" title="Rename ${esc(name)}" aria-label="Rename ${esc(name)}">✎</button>`;
const renameBox=v=>`<input class="rename" data-rn maxlength="40" value="${esc(v)}" aria-label="New name; Enter keeps it, Esc cancels">`;
// the ✎ and × beside an item made in the lab, in a toolbar or in a menu's list
const madeBtns=id=>S.edit?renameBtn(id,S.menus[id].name)+`<button type="button" class="rmb" data-rmdd="${id}" title="Remove ${esc(S.menus[id].name)}" aria-label="Remove ${esc(S.menus[id].name)}">×</button>`:'';
function startRename(what){if(isDropdown(what))made=what; // its settings too, in the controls
  renaming=what;render();const i=app.querySelector('.rename');if(i){i.focus();i.select()}}
function endRename(keep){
  const i=app.querySelector('.rename'),what=renaming;renaming=null;if(!what)return;
  const v=keep&&i?cleanName(i.value):'';
  // cancelled, or emptied: the old name; a block without one is called by what it shows
  const clears=keep&&what.name&&!what.c;
  if(!v&&!clears||v===what.name){render();return}
  change(()=>{if(typeof what==='string')S.menus[what].name=v;else if(v)what.name=v;else delete what.name});
  const back=typeof what==='string'?app.querySelector(`.it[data-id="${what}"]`):null;if(back)back.focus();
}
// a double click: two clicks on the same name within 400 ms (each click draws the preview
// again, so the browser's own double click never reaches the same element)
let lastClick={what:null,t:0};
function twice(what){const now=Date.now(),hit=lastClick.what===what&&now-lastClick.t<400;lastClick={what:hit?null:what,t:now};return hit}
app.addEventListener('keydown',e=>{
  const rn=e.target.closest('[data-rn]');
  if(rn){if(e.key==='Enter'){e.preventDefault();endRename(true)}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();endRename(false)}return}
  if(e.key!=='F2'||!S.edit)return;
  const it=e.target.closest('.it');if(it&&isDropdown(it.dataset.id)){e.preventDefault();return startRename(it.dataset.id)}
  const hd=e.target.closest('.hd');if(hd){e.preventDefault();startRename(LEAF[+hd.dataset.hd])}
},true);
app.addEventListener('focusout',e=>{if(e.target.matches&&e.target.matches('[data-rn]')&&renaming)endRename(true)});
// shows an item in the preview for a moment: its dropdown opened, or its Hidden chip
function flash(id){
  const m=topOf(id);if(m!==id&&openDD!==m){openDD=m;render()}
  const el=document.querySelector(`#app .it[data-id="${id}"]`)||document.querySelector(`#tray .it[data-id="${id}"]`);if(!el)return;
  el.scrollIntoView({block:'nearest'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
}
// an item out of wherever it is: a toolbar or a dropdown
function takeItem(id){const b=barOf(id);if(b)b.bar=b.bar.filter(x=>x!==id);const m=menuOf(id);if(m)S.menus[m].items=S.menus[m].items.filter(x=>x!==id)}
const inside=(a,b)=>a===b||!!(a.c&&a.c.some(k=>inside(k,b))); // b is a or in a

/* ---------- state ---------- */
let S=clean(null),hist=[],fut=[],picked=null; // hist, fut: the designs before and after this one (Undo, Redo)
try{const s=JSON.parse(localStorage.getItem(KEY));if(s)S=clean(s)}catch(e){}
// opened on a phone: its Phone view, as the app picks it (LAB step 5e, #239)
// (`auto`: chosen by the width, not by a button; on a wider screen next time, the view of
// that screen; kept only while S.auto)
if(viewOf(window.innerWidth)==='phone'&&S.vp!=='phone'){showView('phone');S.auto=true}
else if(S.auto&&viewOf(window.innerWidth)!=='phone'){showView(viewOf(window.innerWidth));S.auto=false}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({...S,hidden:hiddenOf(S)}))}catch(e){}};
const dropPick=()=>{if(picked||zones.classList.contains('on')){picked=null;zones.classList.remove('on');zones.innerHTML=''}};
// what is looked at (the screen, Edit or Try, the kind of screen): not a step of Undo
const look=f=>{dropPick();f();finish();save();render()};
// Edit shows every block: what was closed in Try opens
const editMode=on=>look(()=>{S.edit=on;UI.site=null;if(on)UI.thumbs=UI.props=true});
// a change of the design: one step of Undo; a change that changes nothing is none
const change=f=>{const was=clone(S),before=JSON.stringify(S);look(()=>{f();finish();if(JSON.stringify(S)!==before){hist.push(was);if(hist.length>60)hist.shift();fut=[]}})};
// one step back or forward: the design and the screen it was made on; Edit or Try stays
function step(from,to){
  if(!from.length)return;
  const edit=S.edit;to.push(clone(S));look(()=>{S=from.pop();S.edit=edit});
}
const undo=()=>step(hist,fut),redo=()=>step(fut,hist);

/* ---------- buttons ---------- */
// the items of a toolbar that show on this screen: the rule shared with the app (schema.js); in
// Edit a selection's buttons show without one, so they can be dragged
const shownIn=ids=>shownOn(S,ids,{viewing:S.screen==='viewer',selected:UI.sel.length,all:S.edit});
const shown=id=>{if(LIBBTN.includes(id)&&menuOf(id))return true; // a menu shows its entries on every screen
  const b=barOf(id);return shownIn(b?b.bar:[id]).includes(id)};
const zoomPct=()=>({page:78,width:112,height:78,actual:100}[UI.fit]);
function item(id){
  const b=(a,c,t,p)=>`<button class="btn ${c||''}" data-a="${a}" title="${t}" aria-label="${t}"${p!==undefined?` aria-pressed="${p}"`:''}>`;
  switch(id){
   case 'thumbs':return b('thumbs','','Thumbnails',UI.thumbs)+ICON.thumbs+'</button>';
   case 'prev':return b('prev','','Previous page')+ICON.prev+'</button>';
   case 'next':return b('next','','Next page')+ICON.next+'</button>';
   case 'page':return pageBox();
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
   // the library's buttons: each calls the function of its id (functions.js), as a made item does
   case 'upload':case 'newfolder':case 'selectall':case 'rename':case 'move':case 'trash':case 'list':case 'grid':{
    const f=fnOf(callOf(id)),n=UI.sel.length,sw=id==='list'||id==='grid',off=can(f)?'':' aria-disabled="true"',t=ITEMS[id];
    if(id==='selectall')return `<label class="btn chk" data-fn="selectall"${off}>${tickBox(n===FILES.length,'',n>0&&n<FILES.length)}${n?n+' selected':t}</label>`; // as SelectAll.jsx
    return `<button class="btn" data-fn="${id}" title="${t}" aria-label="${t}"${sw?` aria-pressed="${isOn(f)}"`:''}${off}>${ICON[{upload:'up',rename:'edit'}[id]||id]}${sw||narrow()?'':' '+t}</button>`}
   // the menu items (LAB step 3): text in a row, icon and short name when stacked
   case 'brand':return `<span class="mi"><b>rmfakecloud</b><span class="ver">${esc(BUILD)}</span></span>`;
   case 'account':return `<span class="mi me" data-dd="account">Account ▾</span>`;
   default:{if(isDropdown(id)&&S.menus[id]&&renaming===id)return renameBox(S.menus[id].name);
    if(isDropdown(id)&&S.menus[id])return madeHTML(id)+madeBtns(id);
    const m=MENUICON[id];if(!m)return '';return `<span class="mi${id===(UI.site||'documents')?' on':''}">${m[0]}<span class="nm">${m[1]}</span></span>`}
  }
}
// a checkbox, as the app's: ticked, or with a dash when only some are (set once it is drawn, render)
const tickBox=(on,more,some)=>`<input type="checkbox" class="tick"${on?' checked':''}${some?' data-some':''} ${more}>`;
// can a function work now: the rule is canRun's (functions.js); here, what the mock shows: a
// document open, or the list with what is selected in it (it has no Trash), or another page
const can=f=>{const open=!UI.site&&S.screen==='viewer',list=!UI.site&&!open;return canRun(f,{open,page:open,list,selected:list?UI.sel.length:0,folders:UI.sel.some(i=>!FILES[i].isLeaf),parts:PARTS.filter(p=>findPart(S.tree,p)&&S.groups[p]!=='hidden')})};
// an item made in the lab, as its look says: text like the menu items, or a drawn button. An
// arrow when it opens a list; pressed in while the part it shows is there; grey when the one
// function it runs cannot work now
function madeHTML(id){
  const m=S.menus[id],look=m.look||'text',{face,run:f,opens}=pressOf(m),name=esc(m.name),off=((f?!can(f):face&&!can(face))?' aria-disabled="true"':'')+(f&&f.part?` aria-pressed="${isOn(f)}"`:'');
  if(face){
    // the box cannot sit in a button: beside it, the arrow of the list, or the function's button
    if(face.id==='pagenumber')return `<span class="grp vface" data-dd="${id}">${faceHTML(face)}${f||opens?`<button type="button" class="btn${f?'':' anchor'}" title="${f?esc(f.name):name}" aria-label="${f?esc(f.name):name}"${f?off:''}>${f?esc(f.name):''}</button>`:''}</span>`;
    const cls=face.id==='version'?'vface':'btn'+(f||opens?'':' lbl');
    return f||opens?`<button type="button" class="${cls}${opens?' anchor':''}" data-dd="${id}" title="${name}" aria-label="${name}: ${valueText(face)}"${off}>${faceHTML(face)}</button>`:`<span class="${cls}" data-dd="${id}" title="${name}"${off}>${faceHTML(face)}</span>`;
  }
  if(look==='text'||look==='value')return `<span class="mi dd" data-dd="${id}"${off}>${name}${f?'':' ▾'}</span>`;
  return `<button type="button" class="btn${f?'':' anchor'}" data-dd="${id}" title="${name}" aria-label="${name}"${off}>${ICON[m.icon||'grid']}${look==='both'?`<span>${name}</span>`:''}</button>`;
}
// a value (functions.js) as it is now; "–" while there is nothing to show it of
const PAGES=288;
const pageBox=off=>`<input class="pin" value="${off?'–':UI.page}" aria-label="Page" data-a="page"${off?' disabled':S.edit?' tabindex="-1" readonly':''}>`;
const valueText=f=>!can(f)?'–':{pagecount:PAGES,zoomvalue:zoomPct()+' %',pagenumber:UI.page,version:`rmfakecloud ${esc(BUILD)}`}[f.id];
// on the face of a button, as the original one shows it
function faceHTML(f){
  if(f.id==='pagenumber')return pageBox(!can(f));
  if(f.id==='pagecount')return can(f)?'/ '+PAGES:'–';
  return f.id==='version'?item('brand'):valueText(f);
}
// in a list: its name and the value; the version says what it is by itself
const valueRow=f=>`<div class="fnrow val"${can(f)?'':' aria-disabled="true"'}>${f.id==='version'?valueText(f):`${f.name}<span>${f.id==='pagenumber'?pageBox(!can(f)):valueText(f)}</span>`}</div>`;
// is this function a choice that is on now (ticked in a list)
const isOn=f=>[`fit-${UI.fit}`,`margin-${UI.margin}`,`layout-${UI.layout}`,UI.thumbs&&'thumbs',UI.props&&'props',(!drawerOn()||UI.side)&&'tree',S.lib.view,`sort-${UI.sort.id}`].includes(f.id);
const fnRow=(f,name)=>`<button type="button" class="fnrow" data-fn="${f.id}"${can(f)?'':' aria-disabled="true"'}>${name||f.name}<span>${!isOn(f)?'':SORTS.includes(f.id)?sortArrow():'✓'}</span></button>`;
// the order's direction, as the arrow in the list's headings
const SORTS=Object.keys(SORT_NAMES).map(k=>`sort-${k}`),sortArrow=()=>UI.sort.desc?'↓':'↑';
// what an item calls, in its open list: a set of choices under its heading
const callHTML=f=>f.value?valueRow(f):f.set?`<h6>${f.heading}</h6>${f.set.map(k=>fnOf(callOf(k))).map(c=>fnRow(c,c.choice)).join('')}`:fnRow(f);
const MENUICON={profile:[ICON.info,'Profile'],lab:[ICON.grid,'Appearance lab'],layout:[ICON.lay,'Layout'],logout:[ICON.back,'Log out'],documents:[ICON.docs,'Documents'],integrations:[ICON.plug,'Integrations'],connect:[ICON.link,'Connect'],screenshare:[ICON.screen,'Screen Share'],admin:[ICON.cog,'Admin']};
const JOIN=[['prev','next','page','count'],['zminus','zoom','zplus'],['list','grid']];

let LEAF=[]; // DOM index -> tree node, rebuilt on every render
const alignOf=id=>S.align[id]||'left';
const itHTML=(r,html)=>`<span class="it${drag&&drag.on&&drag.id===r?' drag':''}" data-id="${r}"${S.edit?` tabindex="0" aria-label="${esc(nameOf(r))}: drag, or arrow keys to move"`:''}>${html||item(r)}</span>`;
// an item made in the lab goes for good: the entries it holds go back into its toolbar or menu, or stay
// hidden when it was hidden
function removeMade(id){change(()=>{const b=barOf(id),m=menuOf(id),l=b?b.bar:m?S.menus[m].items:null;if(l)l.splice(l.indexOf(id),1,...S.menus[id].items.filter(i=>!fnOf(i)));delete S.menus[id];delete S.align[id]})}
// a dropdown's list, when open (a click, or an item dragged over it): its items (the account
// menu's own entries are items too)
let openDD=null;
// an item made in the lab, inside a list: a line with its name that runs its function, or its
// name as a heading and what it holds below; holding nothing, it is drawn in Edit only (the app
// leaves it out)
function madeLine(id){
  const m=S.menus[id],f=runsAlone(m.items),below=f?'':m.items.map(inList).join('');
  if(!S.edit&&!f&&!below)return '';
  return `<span class="it line${drag&&drag.on&&drag.id===id?' drag':''}" data-id="${id}"${S.edit?` tabindex="0" aria-label="${esc(m.name)}: drag to move"`:''}><span class="lh">${renaming===id?renameBox(m.name):(f?fnRow(f,esc(m.name)):`<h6>${esc(m.name)}</h6>`)+madeBtns(id)}</span>${below}</span>`;
}
// (a button of the library in a list: a line with its name)
const inList=i=>fnOf(i)?callHTML(fnOf(i)):isDropdown(i)?madeLine(i):LIBBTN.includes(i)?itHTML(i,fnRow(fnOf(callOf(i)),ITEMS[i])):itHTML(i);
function listHTML(id){
  const hover=drag&&drag.on&&drag.at&&drag.at.menu===id;
  if(openDD!==id&&!hover)return '';
  const items=(isDropdown(id)&&S.menus[id]?pressOf(S.menus[id]).rest:(S.menus[id]||{}).items||[]).map(inList).join('');
  return `<span class="ddl" data-menu="${id}">${items||'<span class="note">Drag items here'+(id==='account'?'':', or add functions in the controls')+'</span>'}</span>`;
}
function runsHTML(ids){
  let h='',i=0;
  while(i<ids.length){
    const set=JOIN.find(j=>j.includes(ids[i]));let run=[ids[i]];
    if(set)while(i+run.length<ids.length&&set.includes(ids[i+run.length]))run.push(ids[i+run.length]);
    const inner=run.map(r=>isMenu(r)?`<span class="ddw">${itHTML(r)}${listHTML(r)}</span>`:itHTML(r)).join('');
    h+=run.length>1?`<span class="grp">${inner}</span>`:inner;i+=run.length;
  }
  return h;
}
// a toolbar has three groups, left (or top), centre and right (or bottom); each button says which
// a toolbar's name: what it holds, mostly menu items: the top menu. The anchor (#328) is a
// property, never a name
const barName=n=>n.bar.filter(i=>MENU.includes(i)).length*2>n.bar.length?'Top menu':n.bar.some(i=>LIBBTN.includes(i))&&!n.bar.some(i=>ALLBTN.includes(i))?'Library toolbar':'Toolbar';
function barHTML(n,vertical,cls){
  const ids=shownIn(n.bar);if(!ids.length&&(n.bar.length?S.screen==='library'||isLibraryBar(n):!S.edit))return ''; // only buttons of the other screen, or none
  const k=LEAF.push(n)-1,menu=ids.some(i=>MENU.includes(i))?' topmenu':'';
  const hide=cls&&hidesOn(n,narrow())?' data-hide':''; // over the pages: the block itself folds (reading.js)
  cls=(cls||'')+menu+(n.anchor?' anchored':'');
  const h=Object.keys(ALIGN).map(a=>{const g=ids.filter(i=>alignOf(i)===a);return g.length||(drag&&drag.on)?`<span class="bz bz-${a}" data-g="${a}">${runsHTML(g)}</span>`:''}).join('');
  return `<div class="bar${vertical?' v':''}${cls?' '+cls:''}${picked&&picked.node===n?' picked':''}" data-leaf="${k}" data-name="${esc(blockName(n))}"${hide}>${handle(n,k)}${h||(ids.length||!S.edit?'':'<span class="note">Drag buttons here</span>')}</div>`;
}

/* ---------- parts ---------- */
function pageHTML(n,w,rot){
  const lines=[22,28,34,40,46,52,58,64,70].map((t,k)=>`<i class="ln" style="top:${t}%;right:${12+(k*7)%18}%"></i>`).join('');
  return `<div class="pg" style="width:${w}px${rot&&UI.rot?`;transform:rotate(${UI.rot}deg)`:''}">${n===1?'<i class="tt"></i>':''}${lines}<span class="no">${n}</span></div>`;
}
const drawPages=()=>app.querySelectorAll('.pages').forEach(box=>{box.innerHTML=pagesHTML(box)});
function pagesHTML(box){
  const W=box.clientWidth-16,Hh=box.clientHeight-16,two=UI.layout==='spread',cols=two?2:1,ar=178/254;
  let w;
  if(UI.fit==='width')w=(W*(1-UI.margin/50)-10*(cols-1))/cols;else if(UI.fit==='actual')w=Math.min(500,W);else w=Math.min(Hh*ar,(W-10*(cols-1))/cols);
  w=Math.max(60,Math.floor(w));
  if(UI.layout==='continuous')return [0,1,2].map(k=>UI.page+k).filter(n=>n<=PAGES).map(n=>pageHTML(n,w,1)).join('');
  return two&&UI.page<PAGES?pageHTML(UI.page,w,1)+pageHTML(UI.page+1,w,1):pageHTML(UI.page,w,1);
}

// the pages not about documents, as samples
const table=rows=>`<table>${rows.map((l,i)=>`<tr>${l.map(c=>i?`<td>${c}</td>`:`<th>${c}</th>`).join('')}</tr>`).join('')}</table>`;
const SITE={
  integrations:table([['Name','Provider',''],['Sample folder','Local folder','Edit'],['Sample share','WebDAV','Edit']]),
  connect:'<p>Enter this code on the tablet:</p><p class="code">sample12</p>',
  screenshare:'<div class="shot">The screen of the tablet</div>',
  admin:table([['User','Role','Created'],['sample','Admin','2026-11-02'],['reader','User','2026-12-01']]),
  profile:table([['Setting',''],['Email','sample'],['Password','Change']]),
};
const siteHTML=id=>`<div class="site"><h2>${NAMES[id]}</h2>${SITE[id]}</div>`;
const SHAPES=[[842,595],[210,297],[595,1250]]; // the mock document's page shapes, by page number
function partInner(n,along){
  const p=n.p;
  const lib=S.screen==='library',r=(k,v)=>`<div title="${k}: ${v}"><dt>${k}</dt><dd>${v}</dd></div>`;
  switch(p){
   case 'side':{const f=n=>`<div class="in" data-a="open-lib">${ICON.folder} ${n}</div>`;return `<div data-a="open-lib">${ICON.folder} My Files</div>${f('Folder A')}${f('Folder B')}${f('Sample folder')}${f('Folder C')}<div>${ICON.trash} Trash</div>`}
   case 'crumbs':return `${drawerOn()?`<span class="ic" data-a="side" title="Folders" aria-label="Folders">${ICON.folder}</span>`:''}<span class="ic" data-a="open-lib" title="Back">${ICON.back}</span> My Files <i>›</i> Sample folder${lib?'':' <i>›</i> Sample document'}`;
   // 60 thumbnails in three page shapes (A4, a long page, a wide page), each in the same box
   // with its page fitted inside (LAB step 5k; the box: thumbBox, schema.js). A thumbnail's
   // page is one element, its lines drawn by the stylesheet: the mock is drawn again on every
   // change and while an item is dragged, so 60 of them must stay light
   case 'thumbs':{const b=thumbBox(S.size.thumbs,along);return Array.from({length:60},(_,i)=>{const n=i+1,[w,h]=SHAPES[n%3],f=Math.min(b.width/w,b.height/h);return `<div class="${n===UI.page||(UI.layout==='spread'&&n===UI.page+1)?'cur':''}" data-a="goto:${n}"><span class="tb"><i class="pg" style="width:${Math.floor(w*f)}px;aspect-ratio:${w}/${h}"></i></span>${n}</div>`}).join('')}
   case 'props':return `<header><h3>Properties</h3><button class="x" data-a="props" aria-label="Close properties">✕</button></header>
     <div class="fields"><section><h4>Document</h4><dl>${r('Type','PDF')+r('Size','8.85 MB')+r('Pages','288')+r('Folder','Sample folder')+r('Last page read','101')+r('Orientation','Portrait')}</dl></section>
     <section><h4>PDF file</h4><dl>${r('PDF version','1.4')+r('File size','8.51 MB')+r('Page size','178 × 254 mm')+r('Producer','Sample PDF library')}</dl></section></div>`;
   case 'empty':return `<span class="nb-empty">This block shows: ${showsSelect(n,`data-shows="${LEAF.indexOf(n)}"`)}</span>`;
   case 'pages':return UI.site?siteHTML(UI.site):lib?libraryHTML():`<div class="pages ${UI.layout==='continuous'?'cont':''}"></div>`;
   default:return siteHTML(p);
  }
}
// is the part drawn at all on this screen, now
function live(p){
  if(p==='empty')return S.edit; // it asks what it shows; in Try, nothing to draw
  if(S.screen==='library'&&(p==='thumbs'||p==='props'))return false;
  if(p==='thumbs')return UI.thumbs&&S.groups.thumbs!=='hidden';
  if(p==='props')return UI.props&&S.groups.props!=='hidden';
  return true;
}
// over the pages: chosen for the block, or, on the phone, as the app does there
const ovOf=n=>overOn(n,narrow()); // the phone's rule, shared with the app (schema.js)
let OVL=[]; // blocks drawn over the pages, collected on every render
let FLOATS=[]; // the floating blocks, as listed in the controls
let ROWS=[]; // the blocks, as listed in the controls
let HIDES=[]; // the blocks that can hide while reading, as listed in the controls
const reader=makeReader(h=>{$('app').dataset.viewerBars=h?'hidden':'shown'}); // the rule shared with the app (reading.js)
$('app').dataset.viewerBars='shown';
function ovHTML(n){
  const o=ovOf(n);
  if(n.bar)return barHTML(n,false,'ov ov-float');
  if(n.c)return nodeHTML(n,null,false,false,undefined,0,0,'ov ov-float');
  if(o==='drawer'&&!UI.side)return '';
  if(!live(n.p))return '';
  return leafHTML(n,n.p==='thumbs'&&o==='float'?'strip':'ov',false,false,'ov ov-'+o);
}
const drawerOn=()=>blocksOf(S.tree).some(n=>n.p==='side'&&ovOf(n)==='drawer');
function leafHTML(n,dir,withPages,sized,ovCls,pw=0,ph=0){
  const p=n.p;if(!live(p))return '';
  const k=LEAF.push(n)-1,strip=dir==='strip'||(dir==='col'&&(withPages||narrow())),cls=p==='pages'?'':p;
  // a width only side by side with other blocks (in a row); stacked in a column, blocks
  // share the column's width (the widest block's size, set on the column): cellOf decides
  let style='';
  if(pw)style=`width:${pw}px`; // the part's own width, from the sizing rule (cellOf, schema.js)
  if(ph)style=`height:${ph}px`; // its own height: Thumbnails that run along a row
  if(SIZES[p]&&(['ov ov-card','ov ov-drawer'].includes(ovCls)||ovCls==='ov ov-float'&&!HUG.has(p)))style=`width:${partWidth(p)}px`; // Thumbnails floating: their own size; covering: the room there is
  // Thumbnails: which way they run and how many across (the rule's one answer, shared with
  // the app: hugAt, schema.js), and the rule's numbers for the stylesheet (thumbVars);
  // never larger than the room their box gives them
  let run='',at=null;
  if(HUG.has(p)){at=hugAt(S.tree,n,ovCls?ovOf(n):null,SCTX());run=` data-run="${at.along?'along':'down'}"`;style+=';max-width:100%;max-height:100%;'+Object.entries(thumbVars(S.size,at.across,at.along)).map(([a,v])=>`${a}:${v}`).join(';')}
  return `<div class="leaf ${cls} ${p!=='pages'?(strip?'l-strip':'l-col'):'pagesleaf'}${sized?' sized':''}${ovCls?' '+ovCls:''}${n.anchor?' anchored':''} bd${picked&&picked.node===n?' picked':''}" data-leaf="${k}" data-name="${esc(blockName(n))}" data-part="${p}"${run}${ovCls&&hidesOn(n,narrow())?' data-hide':''} style="${style}">${handle(n,k)}${partInner(n,!!at&&at.along)}</div>`;
}
// the sizing rule is shared with the app (schema.js, LAB step 5f A); the lab's context:
// its sizes, its own "over the pages", the parts shown now, the phone screen
const SCTX=()=>({size:S.size,over:ovOf,shown:live,narrow:narrow(),bar:barWidth()});
const partWidth=p=>partWidthOf(S.size,p,1,barWidth());
// on the phone screen there is no room side by side: rows are stacked as columns
const dirOf=n=>dirOfS(n,SCTX());
// blocks whose size can be dragged: parts other than the path, and
// rows or columns holding such a part (toolbars keep their own size)
// a block takes a resize line unless it keeps its size (FIXED, blocks.js) or floats
const sizable=k=>isSizable(k,ovOf); // the rule shared with the app (schema.js), with the lab's own "over the pages"
const stripRowOf=n=>stripRow(n,SCTX()); // a row of strips only (schema.js)
let BOX=[]; // DOM index -> row or column node, rebuilt on every render
function nodeHTML(n,dir,withPages,sized,framed,pw=0,ph=0,ovCls=''){
  if(!stays(n))return '';
  if(isBlock(n)&&ovOf(n)&&!framed&&!ovCls){OVL.push(n);return ''}
  if(isMade(n)&&!framed){ // a group: its frame and handle
    const k=LEAF.push(n)-1,inner=nodeHTML(n,dir,withPages,sized,true);
    const floats=n.c.every(c=>isBlock(c)&&ovOf(c))?' nb-floats':'';
    const hide=ovCls&&hidesOn(n,narrow())?' data-hide':''; // over the pages: the block itself folds (reading.js)
    return `<div class="nbox nb-${dirOf(n)}${floats}${ovCls?' '+ovCls:''}${n.anchor?' anchored':''}${picked&&picked.node===n?' picked':''}" data-leaf="${k}" data-name="${esc(n.name)}"${hide}>${handle(n,k)}${inner}</div>`;
  }
  if(n.p)return leafHTML(n,dir,withPages,sized,'',pw,ph);
  if(n.bar)return barHTML(n,dir==='row');
  const d=dirOf(n),bi=BOX.push(n)-1;
  // a row of only toolbars and the path sets no height of its own: it stays
  // one strip (nothing turns vertical), and they fill what is left
  const stripRow=stripRowOf(n),cd=stripRow?'strip':d;
  const out=[];
  n.c.forEach((k,i)=>{
    if(hiddenOn(n,k,SCTX()))return; // shared with the app (schema.js)
    const c=cellOf(n,k,i,SCTX()),mine=!!c.share; // the sizing rule (schema.js)
    const inner=nodeHTML(k,cd,has(n,'pages'),mine,undefined,k.p?c.width:0,k.p?c.height:0);if(!inner)return;
    const grow=c.grow,w=k.c?c.width:0; // a part's own width is on the part (leafHTML)
    // in a row of strips: a toolbar never narrower than its buttons, the Path not under 120 px
    // a part as large as its items (Thumbnails) never takes more than half of its box
    const st=(mine?`flex:${c.share} 1 0;`:w?`width:${w}px;`:'')+(c.hug?(d==='row'?'max-width:50%;':'max-height:50%;'):'')+(stripRow&&!narrow()?`min-width:var(--hmin,${k.p?'120px':'max-content'});`:mine&&d==='row'?`min-width:var(--hmin,${minOf(n,k,SCTX())}px);`:'');
    const hide=hidesOn(k,narrow())?' data-hide':''; // hide while reading (schema.js, reading.js)
    out.push({i,k,html:`<div class="${grow?'b-grow':'b-fix'} box b-${k.c?dirOf(k):d}" data-ci="${i}"${hide}${st?` style="${st}"`:''}>${inner}</div>`});
  });
  const name=k=>isBlock(k)?blockName(k):isPagesBox(k)?NAMES.pages:'blocks';
  // which line stands in each gap: a share line, a stepping line beside Thumbnails, or none
  // (linesOf, schema.js; none on the phone)
  const lines=linesOf(n,out.map(o=>o.i),SCTX());
  return out.map((o,j)=>{
    const ln=j?lines[j-1]:null,sep=`data-split data-box="${bi}" role="separator" tabindex="0" aria-orientation="${d==='row'?'vertical':'horizontal'}"`;
    const line=!ln?'':ln.step!==undefined
      ?`<div class="split s-${d} step" ${sep} data-step="${ln.step}" aria-label="${esc(name(n.c[ln.step]))}: more or fewer across" aria-valuenow="${acrossOf(n.c[ln.step])}" aria-valuemin="1" aria-valuemax="${THUMB.most}" aria-valuetext="${acrossOf(n.c[ln.step])} across" title="Drag to show more or fewer"></div>`
      :`<div class="split s-${d}" ${sep} data-a="${ln.a}" data-b="${ln.b}" aria-label="Resize ${esc(name(n.c[ln.a]))} and ${esc(name(n.c[ln.b]))}" title="Drag to resize"></div>`;
    return line+o.html;
  }).join('');
}

/* ---------- library ---------- */
// sample items, in the shape the app's are in: sorted by the app's own code (sort.js)
const MB=2**20,FILES=[[0,'Folder A',3,'2026-11-02'],[0,'Folder B',12,'2026-10-21'],[1,'Sample document',8.85*MB,'2026-03-08'],[1,'Notes, week 12',1.2*MB,'2026-11-30'],[1,'Sample book',3.4*MB,'2026-09-14'],[1,'Meeting notebook',.63*MB,'2026-12-01'],[1,'Reading list',.09*MB,'2026-08-19'],[1,'Sketches',4.1*MB,'2026-07-05']]
  .map(([leaf,name,size,lastModified],i)=>({i,isLeaf:!!leaf,children:leaf?undefined:Array(size),data:{name,size,lastModified}}));
const sizeOf=f=>!f.isLeaf?f.children.length:f.data.size<MB?Math.round(f.data.size/1024)+' KB':+(f.data.size/MB).toFixed(2)+' MB';
// the list or the grid, as the app's (FileList.jsx): a checkbox on every item selects it, a click
// beside it opens it, a click on a heading sorts
function libraryHTML(){
  const files=sortItems(FILES,UI.sort),list=S.lib.view==='list';
  const row=(f,cls,inner)=>{const on=UI.sel.includes(f.i);return `<div class="${cls}${on?' sel':''}" data-a="${f.isLeaf?'open-doc':'noop'}">${tickBox(on,`data-a="pick:${f.i}" aria-label="Select ${f.data.name}"`)}${inner}</div>`};
  const head=Object.entries(SORT_NAMES).map(([k,n])=>`<span class="${k==='lastModified'?'d':''}" data-a="sort:${k}">${n} ${UI.sort.id===k?sortArrow():'⇅'}</span>`).join('');
  return `<div class="lib r">${list?`<div class="lrow lhead bd"><span></span><span></span>${head}</div>`+files.map(f=>row(f,'lrow bd',`${ICON[f.isLeaf?'file':'folder']}<span class="n">${f.data.name}</span><span class="m">${sizeOf(f)}</span><span class="m d">${f.data.lastModified}</span>`)).join('')
   :`<div class="lgrid" style="--card:${S.lib.card}px">${files.map(f=>row(f,'card',`${f.isLeaf?pageHTML(Math.max(1,f.i-1),S.lib.card,0):`<div class="fold">${ICON.folder}</div>`}<span>${f.data.name}</span>`)).join('')}</div>`}</div>`;
}

/* ---------- render ---------- */
const overHost=()=>app.querySelector('.pagesleaf')||app;
function render(){
  const t=S.theme,st=app.style;
  [['--b1',t.b1],['--b2',t.b2],['--f1',t.f1],['--f2',t.f2],['--ac',t.ac],['--cv',t.cv],['--nav',t.nav],['--ring',t.ring+'px'],['--rad',t.rad+'px'],['--h',t.h+'px'],['--fs',t.fs+'px'],['--ln',t.lines?'1px':'0'],['--font',FONTS[t.font]],['--sh',t.shadow?'0 2px 10px rgba(0,0,0,.35)':'none'],['--hov',`color-mix(in srgb,${t.f1} ${t.hov}%,transparent)`]].forEach(([k,v])=>st.setProperty(k,v));
  $('frame').className='frame '+S.vp;
  app.className='app'+(narrow()?' narrow':'')+(t.style!=='outline'?' '+t.style:'')+(S.edit?' edit':'')+(drag&&drag.on?' dragging':'');
  LEAF=[];BOX=[];OVL=[];
  reader.show(); // every change to the mock shows every block again (hide while reading, #251)
  app.innerHTML=`<div class="box b-${dirOf(S.tree)} b-grow" style="height:100%">${nodeHTML(S.tree,null,true)}</div>`;
  // over the first Page viewer; without one, over the whole
  const pl=overHost();
  const tog=!UI.site&&drawerOn()&&!(findPart(S.tree,'crumbs')&&!ovOf(findPart(S.tree,'crumbs')))?`<button class="btn ov-tog" data-a="side" title="Folders" aria-label="Folders">${ICON.folder}</button>`:'';
  pl.classList.toggle('has-tog',!!tog);
  // floating blocks: in one stack per place (later ones above), as wide as what they hold
  // drawn first: a floating block may hold floating ones, which join the list (OVL)
  const html=new Map();for(const n of OVL)html.set(n,ovHTML(n));
  const stacks={};OVL.filter(n=>ovOf(n)==='float').forEach(n=>(stacks[placeOf(n)]=stacks[placeOf(n)]||[]).push(n));
  const fl=Object.entries(stacks).map(([a,ns])=>{const [v,h]=a.split('-');return `<div class="fl v-${v} h-${h}${ns.some(n=>n.p==='thumbs')?' wide':''}" data-at="${a}">${ns.map(n=>html.get(n)).join('')}</div>`}).join('');
  const grid=fdrag&&fdrag.on?`<div class="flgrid">${PLACES.map(a=>`<span class="${a===placeOf(fdrag.node)?'on':''}" data-at="${a}"></span>`).join('')}</div>`:'';
  pl.insertAdjacentHTML('beforeend',tog+OVL.filter(n=>ovOf(n)!=='float').map(n=>html.get(n)).join('')+fl+grid);
  drawPages();
  app.querySelectorAll('[data-some]').forEach(x=>{x.indeterminate=true});
  fitList();
  watchFields();
  controls();
}
// Properties: its columns follow the width of its block, also while a line is dragged (fields.js)
installFieldStyle();
const fieldsRo=new ResizeObserver(es=>es.forEach(e=>layFields(e.target.querySelector('.fields'))));
function watchFields(){
  fieldsRo.disconnect();
  app.querySelectorAll('.props').forEach(el=>{layFields(el.querySelector('.fields'));fieldsRo.observe(el)});
}

// an open list stays inside the preview: above its button when there is more room there, moved
// sideways from an edge, and scrolled when it is longer than the room
function fitList(){
  const l=app.querySelector('.ddl');if(!l)return;
  l.classList.remove('up');l.style.maxHeight=l.style.transform='';
  const a=app.getBoundingClientRect(),b=l.parentElement.getBoundingClientRect(),r=l.getBoundingClientRect();
  const below=a.bottom-b.bottom-10,above=b.top-a.top-10,up=r.height>below&&above>below;
  l.classList.toggle('up',up);l.style.maxHeight=Math.max(80,up?above:below)+'px';
  const over=Math.min(0,a.right-6-r.right),x=r.left+over<a.left+6?a.left+6-r.left:over;
  if(x)l.style.transform=`translateX(${x}px)`;
}

/* ---------- menus in the preview ---------- */
let open=null;
function menuFor(anchor){
  const g=S.groups,sec=[];
  const fit=()=>'<h6>Fit</h6>'+Object.entries(FIT_NAMES).map(([k,v])=>`<button data-a="fit:${k}">${v}<span>${UI.fit===k?'✓':''}</span></button>`).join('');
  const lay=()=>'<h6>Layout</h6>'+Object.entries(LAYOUT_NAMES).map(([k,v])=>`<button data-a="layout:${k}">${v}<span>${UI.layout===k?'✓':''}</span></button>`).join('');
  if(anchor==='export')return '<button>PDF</button><button>PDF pages…</button><button>reMarkable file (.rmdoc)</button>';
  // what it holds: the rules shared with the app (schema.js)
  const one={rotate:'<button data-a="rotate">Rotate</button>',thumbs:`<button data-a="thumbs">Thumbnails<span>${UI.thumbs?'✓':''}</span></button>`,props:`<button data-a="props">Properties<span>${UI.props?'✓':''}</span></button>`};
  const ks=menuSections(g,anchor),extra=ks.filter(k=>one[k]).map(k=>one[k]).join('');
  if(ks.includes('fit'))sec.push(fit());
  if(ks.includes('layout'))sec.push(lay());
  if(extra)sec.push(extra);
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
  const rm=e.target.closest('[data-rm]');if(rm){const n=LEAF[+rm.dataset.rm];change(()=>removeBlock(n));return} // first: the × and the ✎ sit in the handle
  const rb=e.target.closest('[data-rnm]');if(rb){const w=rb.dataset.rnm;return startRename(isDropdown(w)?w:LEAF[+w])}
  const hd=e.target.closest('.hd');if(hd){if(fdragged)return;const n=LEAF[+hd.dataset.hd];if(n&&twice(n)){dropPick();return startRename(n)}pick({node:n});return}
  const rd=e.target.closest('[data-rmdd]');if(rd)return removeMade(rd.dataset.rmdd); 
  const fr=e.target.closest('[data-fn]');if(fr){e.preventDefault();if(!S.edit&&fr.getAttribute('aria-disabled')!=='true'){openDD=null;runFn(fnOf(callOf(fr.dataset.fn)))}return}
  if(!S.edit&&e.target.closest('.pin'))return; // typed in
  const dd=e.target.closest('[data-dd]');if(dd){if(S.edit&&isDropdown(dd.dataset.dd)&&twice(dd.dataset.dd)){openDD=null;return startRename(dd.dataset.dd)}
    const id=dd.dataset.dd,{run:f,opens}=isDropdown(id)?pressOf(S.menus[id]):{opens:true};
    if(S.edit&&isDropdown(id))made=id; // its settings, in the controls
    if(f){openDD=null;if(S.edit)render();else if(can(f))runFn(f);return}
    if(!opens){openDD=null;render();return} // a value alone: nothing to open
    openDD=openDD===dd.dataset.dd?null:dd.dataset.dd;render();return}
  const ln=S.edit&&e.target.closest('.it.line');if(ln&&!e.target.closest('.rename')){const id=ln.dataset.id;if(twice(id))return startRename(id);made=id;render();return}
  if(S.edit&&e.target.closest('.it')&&!e.target.closest('.menu'))return; // moved by dragging, not by a click
  const go=e.target.closest('.it');if(go&&PAGE_ITEMS.includes(go.dataset.id))return runFn(fnOf(callOf(go.dataset.id)));
  const el=e.target.closest('[data-a]');if(!el||el.matches('.pin'))return;
  const a=el.dataset.a;
  if(a.startsWith('menu:')){const was=open&&open.dataset.for===a;closeMenu();if(!was){showMenu(el,a.slice(5));if(open)open.dataset.for=a}return}
  act(a);
});
// a page typed in its box, wherever the box is, as in the app (PageBox, ViewerToolbar.jsx):
// Enter goes to it; Esc, or leaving the box, shows the current page again
app.addEventListener('keydown',e=>{
  if(!e.target.matches('.pin')||S.edit)return;
  if(e.key==='Escape'){e.stopPropagation();e.target.blur();return} // only the box: a list or the full screen stays
  if(e.key!=='Enter')return;
  const n=parseInt(e.target.value.replace(/\D/g,''),10),boxes=()=>[...app.querySelectorAll('.pin')],at=boxes().indexOf(e.target);
  if(n>=1&&n<=PAGES)UI.page=n;
  render();boxes()[at]?.focus(); // the focus stays in the box
});
app.addEventListener('change',e=>{const k=e.target.dataset.shows;if(k!==undefined)setShows(LEAF[+k],e.target.value)});
app.addEventListener('focusout',e=>{if(e.target.matches('.pin:enabled'))e.target.value=UI.page});
// what the mock does, by its action's name
function act(a){
  const [k,v]=a.split(':');
  if(k==='fit')UI.fit=v;else if(k==='margin')UI.margin=+v;else if(k==='layout')UI.layout=v;else if(k==='rotate')UI.rot=(UI.rot+90)%360;
  else if(k==='thumbs')UI.thumbs=!UI.thumbs;else if(k==='props')UI.props=!UI.props;else if(k==='side')UI.side=!UI.side;
  else if(k==='prev')UI.page=Math.max(1,UI.page-(UI.layout==='spread'?2:1));else if(k==='next'){const two=UI.layout==='spread'?1:0;UI.page=Math.max(UI.page,Math.min(PAGES-two,UI.page+1+two))} // two pages: the last pair
 
  // a thumbnail: its page; Thumbnails that cover the pages close, to show it (plan 5l, B). In Edit
  // they stay: there every block stays in reach
  else if(k==='goto'){UI.page=+v;if(!S.edit&&blocksOf(S.tree).some(n=>n.p==='thumbs'&&closesOnPick(ovOf(n))))UI.thumbs=false}else if(k==='zplus'||k==='zminus')UI.fit=k==='zplus'?'width':'page';
  else if(k==='open-lib'){S.screen='library';UI.site=null;UI.side=false;save()}
  else if(k==='pick'){const i=+v;UI.sel=UI.sel.includes(i)?UI.sel.filter(x=>x!==i):[...UI.sel,i]}
  else if(k==='all')UI.sel=UI.sel.length===FILES.length?[]:FILES.map(f=>f.i) // all, or none when all are
  else if(k==='clear')UI.sel=[];else if(k==='sort')UI.sort=nextSort(UI.sort,v);else if(k==='open-doc'){S.screen='viewer';UI.site=null;UI.sel=[];save()}
  else if(k==='lv'){S.lib.view=v;save()}
  closeMenu();render();
}
// a function called from an item made in the lab: the mock does it where it can; for the
// others (open a page, log out, download, …) the lab says which function the app would run
const MOCK={documents:'open-lib',myfiles:'open-lib',back:'open-lib',tree:'side',zoomin:'zplus',zoomout:'zminus',refit:'fit:page',list:'lv:list',grid:'lv:grid',selectall:'all',
  ...Object.fromEntries(['prev','next','rotate','thumbs','props','clear'].map(k=>[k,k])),
  ...Object.fromEntries(FUNCTIONS.filter(f=>f.choice).map(f=>[f.id,f.id.replace('-',':')]))};
const PAGE_ITEMS=['documents',...SITES]; // the menu items that open a page
let sayT=0;
function say(t){
  const el=$('said');el.textContent=t;el.classList.add('on');
  clearTimeout(sayT);sayT=setTimeout(()=>el.classList.remove('on'),2500);
}
const NOVIEWER='No block is the Page viewer: the menu has nowhere to open a page.';
// a page of rmfakecloud opens in the Page viewer; not a second time when a block shows it (#328)
function openSite(id){
  const there=blocksOf(S.tree).some(n=>n.p===id&&stays(n)),viewer=findPart(S.tree,'pages');
  if(!there&&viewer)UI.site=id;
  render();
  if(there)say(NAMES[id]+' is on the screen already.');else if(!viewer)say(NOVIEWER);
}
function runFn(f){
  $('said').classList.remove('on'); // what was said of the press before
  if(SITES.includes(f.id))return openSite(f.id);
  if(MOCK[f.id]&&(f.id!=='tree'||drawerOn()))return act(MOCK[f.id]); // the mock's tree opens and closes only as a drawer
  render();say('In the app: '+f.name);
}
document.addEventListener('click',e=>{if(open&&!e.target.closest('.menu')&&!e.target.closest('[data-a^="menu:"]'))closeMenu()});

/* ---------- moving blocks: drop places on every edge of every block ---------- */
const zones=$('zones');
const zonesOn=()=>zones.classList.contains('on');
function pick(what){
  picked=what;render();
  const fr=$('frame').getBoundingClientRect(),moving=what.node;
  const movingName=esc(blockName(moving));
  let h='';
  // a compass per block, shown on the block under the pointer (or tapped, or focused)
  app.querySelectorAll('[data-leaf]').forEach(el=>{
    const n=LEAF[+el.dataset.leaf],over=!!ovOf(n);if(inside(moving,n))return; // not on itself or what is in it
    // inside: a group takes any block; a toolbar a toolbar's items; an empty block what another shows
    const takes=isMade(n)||n.bar&&moving.bar||n.p==='empty'&&!moving.c;if(over&&!takes)return;
    const r=el.getBoundingClientRect(),x=r.left-fr.left,y=r.top-fr.top,w=r.width,hh=r.height,name=esc(el.dataset.name),k=+el.dataset.leaf; // dataset gives the text back unescaped
    const b=(edge,sym,label)=>`<button type="button" class="zn${edge==='into'?' into':''}" data-e="${edge}" data-to="${k}:${edge}" data-box="${x},${y},${w},${hh}" title="${label}" aria-label="${label}">${sym}</button>`;
    const flat=hh<100||w<100;
    const into=takes?b('into','◎','Inside '+name):'';
    // over the pages: the choices of the block being moved, each with its words
    const ovs=n.p==='pages'?overs(moving):null;
    const ovb=ovs?`<div class="ovs">${Object.entries(ovs).map(([o,l])=>`<button type="button" class="zn ovz" data-e="into" data-to="ov:${o}" data-box="${x},${y},${w},${hh}" title="${l}" aria-label="${l}" aria-pressed="${ovOf(moving)===o}">${l}</button>`).join('')}</div>`:'';
    h+=`<div class="tgt" style="left:${x}px;top:${y}px;width:${w}px;height:${hh}px"><div class="cmp${flat?' flat':''}">${over?into:b('left','←','Left of '+name)+b('top','↑','Above '+name)+into+b('bottom','↓','Below '+name)+b('right','→','Right of '+name)}</div>${ovb}</div>`;
  });
  zones.innerHTML=h+`<div class="shade" id="shade"></div><div class="hint">Moving ${movingName}: point at the block it goes next to and pick an arrow. Esc or a click outside the blocks cancels.</div>`;
  zones.classList.add('on');
  const first=zones.querySelector('.zn');if(first)first.focus({preventScroll:true});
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
function endPick(){picked=null;zones.classList.remove('on');zones.innerHTML='';render()}
function dropOn(to){
  const [k,edge]=to.split(':'),target=LEAF[+k],what=picked;
  lastClick={what:null,t:0}; // the next click on its handle is a first one
  if(k==='ov'&&what&&what.node){picked=null;zones.classList.remove('on');zones.innerHTML='';change(()=>{what.node.o=edge;if(edge==='drawer')UI.side=true;if(what.node.p==='props')UI.props=true;if(what.node.p==='thumbs')UI.thumbs=true});return}
  if(!target||!what)return endPick();
  picked=null;
  change(()=>{
    const node=what.node;
    if(edge==='into'&&target.bar&&node.bar){takeOut(node);target.bar.push(...node.bar);if(node.anchor)setAnchor(S.tree,target);return} // its items join the toolbar; the anchor goes with them
    if(edge==='into'&&target.p==='empty'){ // what it shows, and what goes with that, move there
      takeOut(node);showIn(target,showsOf(node),node.bar);
      if(node.name&&!target.name)target.name=node.name;if(node.across)target.across=node.across;if(node.anchor)setAnchor(S.tree,target);return}
    takeOut(node);delete node.o;delete node.at;
    if(edge==='into'&&target.c){target.c.push(node);return} // at the end of a group
    putAt(target,edge,node);
  });
  picked=null;zones.classList.remove('on');zones.innerHTML='';render();
}
zones.addEventListener('click',e=>{
  // the second click of a double click on a named block's handle (the drop places cover it)
  const pn=picked&&picked.node;
  if(pn){const h=app.querySelector(`.hd[data-hd="${LEAF.indexOf(pn)}"]`),r=h&&h.getBoundingClientRect();
    if(r&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom&&twice(pn)){dropPick();return startRename(pn)}}
  const d=e.target.closest('.zn');if(d)return dropOn(d.dataset.to);
  const t=e.target.closest('.tgt');
  if(t){zones.querySelectorAll('.tgt.show').forEach(x=>x.classList.remove('show'));t.classList.add('show');return} // a tap shows that block's arrows
  endPick();
});
zones.addEventListener('dragover',e=>{
  const t=e.target.closest('.tgt');if(t&&!t.classList.contains('show')){zones.querySelectorAll('.tgt.show').forEach(x=>x.classList.remove('show'));t.classList.add('show')}
  const d=e.target.closest('.zn');if(!d)return;e.preventDefault();zones.querySelectorAll('.over').forEach(x=>x.classList.remove('over'));d.classList.add('over');shadeFor(d);
});
zones.addEventListener('drop',e=>{const d=e.target.closest('.zn');if(!d)return;e.preventDefault();dropOn(d.dataset.to)});
app.addEventListener('dragstart',e=>{
  const hd=e.target.closest('.hd');if(!hd)return;
  if(hd.closest('.fl')){e.preventDefault();return} // a floating block moves over the pages (fdrag)
  e.dataTransfer.setData('text/plain','block');e.dataTransfer.effectAllowed='move';
  const what={node:LEAF[+hd.dataset.hd]};
  setTimeout(()=>pick(what),0);
});

/* ---------- placing a floating block: drag its handle, it snaps to one of nine places ---------- */
let fdrag=null,fdragged=false; // {node, x, y, on, was}
const placeAtPoint=(x,y)=>{const r=overHost().getBoundingClientRect(),t=v=>v<1/3?0:v<2/3?1:2;return PLACES[t((y-r.top)/r.height)*3+t((x-r.left)/r.width)]};
app.addEventListener('pointerdown',e=>{
  if(!S.edit||e.button!==0)return;const hd=e.target.closest('.fl .hd');if(!hd||e.target.closest('.rmb'))return; // (a press on its ✎ or × is theirs)
  fdrag={node:LEAF[+hd.dataset.hd],x:e.clientX,y:e.clientY,on:false};fdrag.was=fdrag.node.at;
});
document.addEventListener('pointermove',e=>{
  if(!fdrag)return;
  if(!fdrag.on){if(Math.hypot(e.clientX-fdrag.x,e.clientY-fdrag.y)<4)return;fdrag.on=true}
  const a=placeAtPoint(e.clientX,e.clientY),now=placeOf(fdrag.node);
  if(a!==now||!app.querySelector('.flgrid')){if(a==='bottom-center')delete fdrag.node.at;else fdrag.node.at=a;render()}
});
document.addEventListener('pointerup',()=>{
  if(!fdrag)return;const d=fdrag;fdrag=null;if(!d.on)return;
  fdragged=true;setTimeout(()=>{fdragged=false},0); // no click on the handle after a drag
  const a=d.node.at;if(d.was===undefined)delete d.node.at;else d.node.at=d.was;
  change(()=>{if(a===undefined)delete d.node.at;else d.node.at=a});
});
document.addEventListener('pointercancel',()=>{if(!fdrag)return;const d=fdrag;fdrag=null;if(d.was===undefined)delete d.node.at;else d.node.at=d.was;render()});
// arrow keys on a floating block's handle: one place over
function stepPlace(node,key){
  const i=PLACES.indexOf(placeOf(node)),r=Math.floor(i/3),c=i%3;
  const [nr,nc]={ArrowUp:[r-1,c],ArrowDown:[r+1,c],ArrowLeft:[r,c-1],ArrowRight:[r,c+1]}[key]||[r,c];
  if(nr<0||nr>2||nc<0||nc>2)return;const a=PLACES[nr*3+nc];
  change(()=>{if(a==='bottom-center')delete node.at;else node.at=a});
}

/* ---------- moving a button or menu item: drag it, the others make room ---------- */
// drag: {id, x, y, on, snap (tree and groups before), at (where it is shown now), ghost}
let drag=null;
// the items' places on screen, by id
function placesOf(){const r={};app.querySelectorAll('.it[data-id]').forEach(e=>{r[e.dataset.id]=e.getBoundingClientRect()});return r}
// draw the preview again; the items glide from where they were. `drawn`: called once the
// preview is drawn and before anything glides, when every place is where it will stay
function slide(f,drawn){
  const was=placesOf();f();render();
  if(drawn)drawn();
  app.querySelectorAll('.it[data-id]').forEach(e=>{
    const a=was[e.dataset.id];if(!a)return;
    const b=e.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(!dx&&!dy)return;
    e.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:150,easing:'ease-out'});
  });
}
// the item into a toolbar: group g, place i among that group's items shown (with the item in it:
// what a toolbar shows depends on what it holds); an item not shown stays after the same item
function placeItem(id,bar,g,i){
  takeItem(id);
  const vis=shownIn([...bar.bar,id]),on=bar.bar.filter(x=>vis.includes(x)),grp=a=>on.filter(x=>alignOf(x)===a);
  const off={'':[]};let last='';for(const x of bar.bar)if(vis.includes(x))off[last=x]=[];else off[last].push(x);
  if(g==='left')delete S.align[id];else S.align[id]=g;
  bar.bar=[...off[''],...Object.keys(ALIGN).flatMap(a=>{const m=grp(a);if(a===g)m.splice(Math.min(i,m.length),0,id);return m}).flatMap(x=>[x,...off[x]||[]])];
}
// Where a dragged item would land is read from the places as they were when the drag began
// (`drag.map`), never from the preview. The preview draws the item at its new place, so the
// blocks move under the pointer: read from it, the landing place changed while the pointer
// stayed still, and an item held on a menu's name ended beside the menu (#237).
// The places: the hidden buttons' tray; every toolbar with its groups and their items, a
// floating one before the others (it is drawn over them); every dropdown's name; every group and
// empty block; a dropdown's list that is open. A list the preview opens (an item held on
// its name) is added as it is first drawn, and kept while the item stays in that menu; the
// few px between the name and that list belong to the menu too.
const rectOf=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}};
// a list's own items, not those below a made item's name in it
const itemsIn=e=>[...e.querySelectorAll(':scope>.it')].map(i=>({id:i.dataset.id,...rectOf(i)}));
function mapPlaces(){
  const bars=allBars(S.tree),blocks=blocksOf(S.tree);
  return {
    tray:rectOf($('tray')),
    lists:[...app.querySelectorAll('.ddl')].map(l=>({menu:l.dataset.menu,...rectOf(l),its:itemsIn(l)})),
    names:[...app.querySelectorAll('.it')].filter(e=>isMenu(e.dataset.id)&&!e.closest('.ddl')).map(e=>({id:e.dataset.id,v:!!e.closest('.bar.v'),...rectOf(e)})),
    bars:[...app.querySelectorAll('.bar[data-leaf]')].map(b=>{const nb=b.closest('.nbox');return {...rectOf(b),n:bars.indexOf(LEAF[+b.dataset.leaf]),v:b.classList.contains('v'),over:b.classList.contains('ov'),
      ...(nb?{inBox:blocks.indexOf(LEAF[+nb.dataset.leaf])}:{}),
      zones:[...b.querySelectorAll('.bz')].map(z=>({g:z.dataset.g,...rectOf(z),its:[...z.querySelectorAll('.it')].filter(i=>!i.closest('.ddl')).map(i=>({id:i.dataset.id,...rectOf(i)}))}))}}),
    boxes:[...app.querySelectorAll('.nbox,.leaf.empty')].map(nb=>({box:blocks.indexOf(LEAF[+nb.dataset.leaf]),...rectOf(nb)})),
  };
}
// the list the preview has just opened for the menu `id`: its place, as drawn now
function noteList(id){
  const l=app.querySelector(`.ddl[data-menu="${id}"]`),m=drag.map;if(!l||!m)return;
  m.lists=m.lists.filter(x=>x.menu!==id).concat({menu:id,...rectOf(l),its:itemsIn(l)});
}
// where the item would go under the pointer: a toolbar, a group, a place; null outside toolbars
function placeAt(x,y){
  const m=drag.map;if(!m)return null;
  const hit=b=>x>=b.l&&x<b.r&&y>=b.t&&y<b.b,other=e=>e.id!==drag.id;
  if(hit(m.tray))return {tray:true};
  // into a dropdown: on its list, at the place under the pointer; on its name, at the end
  // (not the name and version, nor the account menu; an item made in the lab goes into a menu too,
  // but not onto a drawn button that runs one function, nor into its own list; the edges of a menu's
  // name are the places beside it)
  const made=isDropdown(drag.id),contains=(a,b)=>a===b||((S.menus[a]||{}).items||[]).some(i=>isDropdown(i)&&contains(i,b));
  const intoMenu=drag.id!=='brand'&&drag.id!=='account',takes=id=>!made||(!contains(drag.id,id)&&!(isDropdown(id)&&S.menus[id]&&S.menus[id].look&&pressOf(S.menus[id]).run));
  const list=m.lists.find(l=>hit(l)&&takes(l.menu)&&(openDD===l.menu||(drag.at&&drag.at.menu===l.menu))); // a list that is open now
  if(list&&intoMenu){const its=list.its.filter(other);let i=its.findIndex(e=>y<(e.t+e.b)/2);if(i<0)i=its.length;return {menu:list.menu,i}}
  const inside=n=>{const [a,b,q]=n.v?[n.t,n.b,y]:[n.l,n.r,x],e=Math.min(12,(b-a)/4);return q>=a+e&&q<b-e};
  const name=intoMenu&&!list&&m.names.find(n=>hit(n)&&takes(n.id)&&(!made||inside(n)));
  if(name)return {menu:name.id,i:((S.menus[name.id]||{}).items||[]).filter(i=>i!==drag.id).length};
  // between a menu's name and the list the preview opened for it (the list hangs a few px
  // under the name): still that menu, at the same place, so the pointer can go from the
  // name down into the list
  const cur=intoMenu&&drag.at&&drag.at.menu,ol=cur&&m.lists.find(l=>l.menu===cur),on=cur&&m.names.find(n=>n.id===cur);
  if(ol&&on&&x>=Math.min(ol.l,on.l)&&x<Math.max(ol.r,on.r)&&((y>=on.b&&y<ol.t)||(y>=ol.b&&y<on.t)))return drag.at;
  // a toolbar: the one whose list the pointer is on, else the one under the pointer
  const holds=id=>m.bars.find(b=>b.zones.some(z=>z.its.some(e=>e.id===id)));
  const bar=(list&&holds(list.menu))||m.bars.filter(hit).sort((a,b)=>b.over-a.over)[0];
  if(!bar){const nb=m.boxes.filter(hit).pop();return nb?{box:nb.box}:null} // into an empty block or a group (the innermost)
  const mid=r=>bar.v?(r.t+r.b)/2:(r.l+r.r)/2,p=bar.v?y:x;
  let bz=bar.zones.find(hit);
  if(!bz){let best=Infinity;bar.zones.forEach(z=>{const d=Math.abs(p-mid(z));if(d<best){best=d;bz=z}})}
  if(!bz)return null;
  const its=bz.its.filter(other);
  let i=its.findIndex(e=>p<mid(e));if(i<0)i=its.length;
  // the toolbar by its place among all toolbars, as when the drag began: the preview is rebuilt
  // from a copy of that layout on each move. inBox: the group holding it
  return {n:bar.n,g:bz.g,i,...(bar.inBox!==undefined?{inBox:bar.inBox}:{})};
}
const back=()=>{S.tree=clone(drag.snap.tree);S.align=clone(drag.snap.align);S.menus=clone(drag.snap.menus)};
// the dragged item where the pointer says
function dropItem(id,at){
  if(at.tray)return takeItem(id);
  if(at.menu){takeItem(id);const m=S.menus[at.menu]||(S.menus[at.menu]={items:[]});
    // `at.i` counts the entries (what can be dragged), not the functions between them
    const own=m.items.filter(i=>!fnOf(i));m.items.splice(at.i<own.length?m.items.indexOf(own[at.i]):m.items.length,0,id);return}
  if(at.box!==undefined){const nb=blocksOf(S.tree)[at.box];if(!nb)return;let b=nb.c?nb.c.find(k=>k.bar):nb;if(!b){b={bar:[]};nb.c.push(b)}if(!b.bar)showIn(b,'bar');takeItem(id);delete S.align[id];b.bar.push(id);return}
  const bar=allBars(S.tree)[at.n];
  if(bar&&(at.inBox===undefined||inside(blocksOf(S.tree)[at.inBox]||{},bar)))return placeItem(id,bar,at.g,at.i);
  if(at.inBox!==undefined)dropItem(id,{box:at.inBox}); // a toolbar made by the preview: the group holding it
}
function endDrag(keep){
  if(!drag)return;
  const d=drag;drag=null;if(d.ghost)d.ghost.remove();
  if(!d.on)return;
  const out={tree:S.tree,align:S.align,menus:S.menus};
  S.tree=d.snap.tree;S.align=d.snap.align;S.menus=d.snap.menus;
  if(keep&&d.at)change(()=>{S.tree=out.tree;S.align=out.align;S.menus=out.menus});else render();
  const it=app.querySelector(`.it[data-id="${d.id}"]`);if(it)it.focus({preventScroll:true});
}
document.addEventListener('pointerdown',e=>{
  if(!S.edit||e.button!==0||zonesOn())return;
  if(e.target.closest('.rename'))return; // typing a name
  const it=e.target.closest('#app .it,#tray .it,#items .it');if(!it||e.target.closest('.menu'))return;
  e.preventDefault();it.focus({preventScroll:true});
  drag={id:it.dataset.id,x:e.clientX,y:e.clientY,on:false,el:it};
});
document.addEventListener('pointermove',e=>{
  if(!drag)return;
  if(!drag.on){
    if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
    const it=drag.el.isConnected?drag.el:document.querySelector(`#app .it[data-id="${drag.id}"]`);if(!it){drag=null;return}
    const r=it.getBoundingClientRect();
    drag.on=true;drag.snap={tree:clone(S.tree),align:clone(S.align),menus:clone(S.menus)};drag.dx=drag.x-r.left;drag.dy=drag.y-r.top;
    drag.ghost=document.createElement('div');drag.ghost.className='dragcopy';drag.ghost.setAttribute('style',app.getAttribute('style')||'');drag.ghost.innerHTML=it.outerHTML;document.body.appendChild(drag.ghost);
    // the places are recorded now, from the layout as it is (drawn with every group shown)
    slide(()=>{},()=>{drag.map=mapPlaces()});drag.at=placeAt(drag.x,drag.y);
  }
  Object.assign(drag.ghost.style,{position:'fixed',left:e.clientX-drag.dx+'px',top:e.clientY-drag.dy+'px'});
  // the page scrolled or changed size under the drag: the places are recorded again, from
  // the layout as it was when the drag began
  if(drag.stale){drag.stale=false;slide(back,()=>{drag.map=mapPlaces()});drag.at=undefined}
  const at=placeAt(e.clientX,e.clientY),same=(a,b)=>a===b||(a&&b&&JSON.stringify(a)===JSON.stringify(b));
  if(same(at,drag.at))return;
  const opens=at&&at.menu&&!(drag.at&&drag.at.menu===at.menu)&&openDD!==at.menu; // the preview opens that menu's list
  drag.at=at;
  slide(()=>{back();if(at)dropItem(drag.id,at)},()=>{if(opens)noteList(at.menu)});
  $('tray').classList.toggle('over',!!(at&&at.tray));
});
['scroll','resize'].forEach(t=>window.addEventListener(t,()=>{if(drag&&drag.on)drag.stale=true},true));
document.addEventListener('pointerup',()=>endDrag(true));
document.addEventListener('pointercancel',()=>endDrag(false));
// the keyboard way: arrow keys move the focused item one place, across its toolbar's groups;
// Delete hides an item (Hidden buttons); Enter on a hidden button shows it again
document.addEventListener('keydown',e=>{
  const li=e.target.closest&&e.target.closest('#items .it');if(li&&(e.key==='Enter'||e.key===' ')){e.preventDefault();flash(li.dataset.id);return}
  const t=e.target.closest&&e.target.closest('#tray .it');
  if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();const id=t.dataset.id;change(()=>showButton(id));return}
  if(!S.edit||drag||(e.target.closest&&e.target.closest('.rename')))return;const it=e.target.closest&&e.target.closest('#app .it');if(!it)return;
  if(e.key==='Delete'){e.preventDefault();const id=it.dataset.id;change(()=>takeItem(id));return}
  const d={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.key];if(!d)return;
  e.preventDefault();
  const id=it.dataset.id,bar=barOf(id);if(!bar)return;
  const gs=Object.keys(ALIGN),g=alignOf(id),mine=bar.bar.filter(x=>shown(x)&&alignOf(x)===g),i=mine.indexOf(id)+d;
  let to=null;
  if(i>=0&&i<mine.length)to=[g,i];
  else{const j=gs.indexOf(g)+d;if(j>=0&&j<gs.length)to=[gs[j],d>0?0:bar.bar.filter(x=>x!==id&&shown(x)&&alignOf(x)===gs[j]).length]}
  if(!to)return;
  slide(()=>change(()=>placeItem(id,bar,to[0],to[1])));
  const now=app.querySelector(`.it[data-id="${id}"]`);if(now)now.focus({preventScroll:true});
});
document.addEventListener('dragend',()=>{if(zonesOn()&&!zones.querySelector('.over'))return});
app.addEventListener('keydown',e=>{const hd=e.target.closest('.hd');if(!hd||e.target.closest('.rmb'))return; // its ✎ and × are buttons of their own
  if(e.key==='Enter'||e.key===' '){e.preventDefault();hd.click();return}
  if(hd.closest('.fl')&&e.key.startsWith('Arrow')&&!zonesOn()){e.preventDefault();const node=LEAF[+hd.dataset.hd];stepPlace(node,e.key);const k=LEAF.indexOf(node),h=app.querySelector(`.hd[data-hd="${k}"]`);if(h)h.focus()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag){if(drag.on)back();endDrag(false);return}if(e.key==='Escape'){closeMenu();if(zonesOn())endPick();else if(UI.side&&drawerOn()){UI.side=false;render()}else if(document.body.classList.contains('full')){document.body.classList.remove('full');render()}}});

/* ---------- the controls column ---------- */
const opt=(o,v)=>Object.entries(o).map(([k,l])=>`<option value="${k}"${String(v)===k?' selected':''}>${l}</option>`).join('');
// the theme presets: a card each, its name and colours, dark ones then light ones; the one
// in use is marked
function presetsHTML(){
  const same=k=>Object.keys(PRESET[k]).every(x=>S.theme[x]===PRESET[k][x]);
  const card=k=>{const t=PRESET[k];return `<button type="button" data-p="${k}" aria-pressed="${same(k)}" title="${PRESET_NAMES[k][0]}"><span class="sw">${[t.b1,t.b2,t.f1,t.ac,t.nav].map(c=>`<i style="background:${c}"></i>`).join('')}</span>${PRESET_NAMES[k][0]}${same(k)?' ✓':''}</button>`};
  return ['dark','light'].map(kind=>`<h3>${kind==='dark'?'Dark':'Light'}</h3><div class="grid">${Object.keys(PRESET_NAMES).filter(k=>PRESET_NAMES[k][1]===kind).map(card).join('')}</div>`).join('');
}
// the side a hug part's size sets in the view shown: its height when its items run along a row
const sizeSide=p=>{const n=findPart(S.tree,p);return n&&hugAt(S.tree,n,ovOf(n),SCTX()).along?'height':'width'};
// the control that has the keyboard focus, by its id: drawn again, the controls give the
// focus back to it, so a key pressed on a control is followed by the next one
const focusKey=()=>{const a=document.activeElement;return a&&a.id&&ctl.contains(a)?a.id:null};
function controls(){
  const had=focusKey();
  $('presets').innerHTML=presetsHTML();
  document.querySelectorAll('#screen button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===S.screen));
  document.querySelectorAll('#vp button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===S.vp));
  $('editmode').checked=S.edit;
  document.querySelectorAll('#mode button').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.m==='edit')===S.edit));
  $('full').textContent=document.body.classList.contains('full')?'Leave full screen':'Full screen';
  // not while a size slider moves: drawn again, the slider would lose the pointer
  // the parts' sizes: a width, typed; Thumbnails: a slider, named for the side it sets where
  // they are now (their width down a column, their height along a row: hugAt, schema.js)
  if(!sliding)$('sizes').innerHTML=Object.keys(SIZES).map(p=>HUG.has(p)
      ?`<div class="row"><label for="s-${p}">${NAMES[p]}: ${sizeSide(p)}, px</label><span class="rng"><input type="range" id="s-${p}" data-sz="${p}" min="${SIZES[p][0]}" max="${SIZES[p][1]}" step="1" value="${S.size[p]}"><output for="s-${p}">${S.size[p]}</output></span></div>`
      :`<div class="row"><label for="s-${p}">${NAMES[p]}: width, px</label><input type="number" id="s-${p}" data-sz="${p}" min="${SIZES[p][0]}" max="${SIZES[p][1]}" step="10" value="${S.size[p]}"></div>`).join('');
  $('groups').innerHTML=Object.entries(GROUPS).map(([g,n])=>{
    const o=Object.fromEntries(Object.entries(WHERE).filter(([w])=>!((w==='zoom'||w==='count')&&!['fit','layout'].includes(g))&&!(w==='hidden'&&['fit','layout'].includes(g))));
    return `<div class="row"><label for="g-${g}">${n}</label><select id="g-${g}" data-g="${g}">${opt(o,S.groups[g])}</select></div>`}).join('');
  // hide while reading: every part but the pages, every toolbar (the property: schema.js hidesOn)
  // (not a part this screen does not draw, or opens on demand over the pages: hiddenOn, overOn)
  const held=n=>' ('+n.bar.slice(0,3).map(i=>esc(nameOf(i))).join(', ')+(n.bar.length>3?'…':'')+')';
  const label=n=>esc(blockName(n))+(n.bar&&n.bar.length?held(n):'');
  const hs=[];const each=(n,box)=>{const ov=ovOf(n);if((n.p&&n.p!=='empty'||isMade(n)||n.bar&&!isLibraryBar(n))&&!has(n,'pages')&&(!ov||ov==='float')&&!(box&&hiddenOn(box,n,SCTX())))hs.push(n);(n.c||[]).forEach(k=>each(k,n))};each(S.tree);HIDES=hs;
  $('hides').innerHTML=hs.map((n,i)=>`<div class="row"><label for="hw${i}">${label(n)}</label><input type="checkbox" id="hw${i}" data-hw="${i}"${hidesOn(n,narrow())?' checked':''}></div>`).join('');
  // the blocks (#328): what each shows, and the one that is the anchor (a radio button each)
  ROWS=blocksOf(S.tree);
  $('blocks').innerHTML='<div class="blk head"><span>Block</span><span>Shows</span><span>Anchor</span></div>'+ROWS.map((n,i)=>`<div class="blk" data-row="${i}"><span>${esc(blockName(n))}</span>${n.c?'<span class="note">a group</span>':showsSelect(n,`id="sh${i}" data-shows="${i}"`)}<input type="radio" name="anchor" id="an${i}" data-an="${i}"${n.anchor?' checked':''} aria-label="Anchor: ${esc(blockName(n))}"></div>`).join('');
  $('blockwarn').textContent=[anchorOf(S.tree)?'':'No block is the Anchor: pick one.',has(S.tree,'pages')?'':NOVIEWER].filter(Boolean).join(' ');
  // the blocks over the pages: how and where; "In the layout" docks one again
  FLOATS=ROWS.filter(n=>n.o);
  $('floats').innerHTML=FLOATS.map((n,i)=>{const {float,...ways}=overs(n)||{};
    return `<div class="row"><label for="fl${i}">${label(n)}</label><select id="fl${i}" data-fl="${i}">${opt({dock:'In the layout',...ways},n.o)}<optgroup label="${float}">${opt(Object.fromEntries(PLACES.map(a=>[a,PLACE_NAME(a)[0].toUpperCase()+PLACE_NAME(a).slice(1)])),n.o==='float'?placeOf(n):'')}</optgroup></select></div>`}).join('')||'<p class="note">No block over the pages. Click the handle of a block, then “Float over the pages” under the arrows of the Page viewer.</p>';
  $('tray').innerHTML=[...hiddenOf(S),...ALLBTN.filter(id=>!barOf(id)&&!menuOf(id))].map(id=>`<span class="it" data-id="${id}" tabindex="0" aria-label="${esc(nameOf(id))}: hidden, drag into a toolbar to show">${esc(nameOf(id))}</span>`).join('')||'<span class="note">No hidden buttons.</span>';
  // each item: where it is, dragged from here into the preview, its name shows it there
  $('items').innerHTML=[...madeIds(),...ALLIDS].map(id=>
    `<li class="${shown(id)&&barOf(topOf(id))?'':'off'}"><span class="it" data-id="${id}" role="button" tabindex="0" title="Show it in the preview; in Edit, drag it there">${esc(nameOf(id))}<small class="loc">${esc(locOf(id))}</small></span>${placeSelect(id)}</li>`).join('');
  if(!naming)$('made').innerHTML=madeSettings();
  $('noway').textContent=noWayText();
  $('lib').innerHTML=`<div class="row"><label for="l-view">View</label><select id="l-view" data-l="view">${opt({list:'List',grid:'Grid'},S.lib.view)}</select></div>
   <div class="row"><label for="l-card">Grid card width, px</label><input type="number" id="l-card" data-l="card" min="90" max="220" step="10" value="${S.lib.card}"></div>`;
  const t=S.theme,num=(k,l,min,max)=>`<div class="row"><label for="t-${k}">${l}</label><input type="number" id="t-${k}" data-t="${k}" min="${min}" max="${max}" value="${t[k]}"></div>`;
  const col=(k,l)=>`<div class="row"><label for="t-${k}">${l}</label><input type="color" id="t-${k}" data-t="${k}" value="${t[k]}"></div>`;
  const sel=(k,l,o)=>`<div class="row"><label for="t-${k}">${l}</label><select id="t-${k}" data-t="${k}">${opt(o,t[k])}</select></div>`;
  $('theme').innerHTML='<h3>Colours</h3>'+col('b1','Background')+col('nav','Anchor')+col('cv','Behind the pages')+col('b2','Background, deep')+col('f1','Text')+col('f2','Text, quiet; borders')+col('ac','Accent (hover, focus, on)')+
   '<h3>Shape and type</h3>'+sel('font','Font',{system:'System',inter:'Inter',serif:'Serif',mono:'Monospace'})+num('fs','Text size, px',12,18)+num('h','Button height, px',24,48)+num('rad','Corner radius, px',0,18)+
   sel('style','Buttons',{outline:'Outlined',filled:'Filled',ghost:'No border'})+sel('lines','Dividing lines',{1:'Shown',0:'None'})+sel('shadow','Page shadow',{0:'None',1:'Soft'})+num('hov','Hover fill, %',0,40)+num('ring','Focus ring, px',1,5);
  $('out').textContent=output();
  $('undo').disabled=!hist.length;$('redo').disabled=!fut.length;
  if(had&&focusKey()!==had){const el=document.getElementById(had);if(el&&ctl.contains(el))el.focus({preventScroll:true})}
}
// where an item is: its menu, a group of its toolbar, or Hidden
function placeSelect(id,attrs=''){
  const m=menuOf(id),where=m?{in:'In '+esc(nameOf(m))+' ▾'}:{};
  return `<select data-b="${id}" ${attrs||`aria-label="${esc(nameOf(id))}"`}>${opt({...where,left:'Toolbar, left',center:'Toolbar, centre',right:'Toolbar, right',off:'Hidden'},m?'in':barOf(id)?alignOf(id):'off')}</select>`;
}
/* the settings of an item made in the lab (#256): its name, look, icon and functions */
let made=null; // the item whose settings are shown
let naming=false; // its name is being kept: the settings are not drawn again, so a click on them is not lost
const madeIds=()=>Object.keys(S.menus).filter(isDropdown);
function madeSettings(){
  const ids=madeIds();if(!ids.length)return '';
  if(!ids.includes(made))made=ids[ids.length-1];
  const m=S.menus[made],look=m.look||'text',calls=m.items.filter(fnOf),groups=[...new Set(FUNCTIONS.map(f=>f.group))];
  const {face,run:f,opens}=pressOf(m),shows=face?`It shows: ${face.name}.`:look==='value'?'Add a function that shows a value: until then, its name shows.':'';
  return `<div class="row"><label for="mk-id">Settings of</label><select id="mk-id">${opt(Object.fromEntries(ids.map(i=>[i,esc(S.menus[i].name)])),made)}</select></div>
   <div class="row"><label for="mk-name">Name</label><input type="text" id="mk-name" maxlength="40" value="${esc(m.name)}"></div>
   <div class="row"><label for="mk-look">Look</label><select id="mk-look">${opt(LOOKS,look)}</select></div>
   ${look==='text'||look==='value'?'':`<div class="icons" role="group" aria-label="Icon">${Object.entries(ICONS).map(([k,n])=>`<button type="button" id="mk-i-${k}" data-mi="${k}" title="${n}" aria-label="${n}" aria-pressed="${k===(m.icon||'grid')}">${ICON[k]}</button>`).join('')}</div>`}
   <h3>Functions</h3>${calls.length?`<ul class="calls">${calls.map((c,i)=>{const n=esc(fnOf(c).name);return `<li><span>${n}</span><button type="button" id="mk-u-${i}" data-mu="${i}" aria-label="Move ${n} up"${i?'':' disabled'}>↑</button><button type="button" id="mk-d-${i}" data-md="${i}" aria-label="Move ${n} down"${i<calls.length-1?'':' disabled'}>↓</button><button type="button" data-mx="${i}" aria-label="Take out ${n}">×</button></li>`}).join('')}</ul>`:''}
   <select id="mk-add" aria-label="Add a function"><option value="">+ Add function</option>${groups.map(g=>`<optgroup label="${g}">${FUNCTIONS.filter(x=>x.group===g).map(x=>`<option value="${x.id}"${m.items.includes(callOf(x.id))?' disabled':''}>${x.name}${x.admin?' (admin accounts)':''}</option>`).join('')}</optgroup>`).join('')}</select>
   <p class="note" id="mk-does">${[shows,!m.items.length?(shows?'':'No function yet.'):f?`Pressed, it runs: ${f.name}.`:opens?'Pressed, it opens a list.':'Pressing does nothing.'].filter(Boolean).join(' ')}</p>
   <div class="row"><label for="mk-at">Place</label>${placeSelect(made,'id="mk-at"')}</div>
   <button type="button" class="sb" id="mk-rm">Remove this item</button>`;
}
// the entry `id` at another place among the functions of the item (its dragged entries stay)
function moveCall(i,d){const m=S.menus[made],at=m.items.map((x,k)=>fnOf(x)?k:-1).filter(k=>k>=0),a=at[i],b=at[i+d];if(b!==undefined)[m.items[a],m.items[b]]=[m.items[b],m.items[a]]}
// after a move: the focus on the same function's button, in its new row (the other one at an end)
function focusCall(c,d){const i=S.menus[made].items.filter(fnOf).indexOf(c),bs=(d<0?['u','d']:['d','u']).map(k=>$(`mk-${k}-${i}`));(bs.find(b=>b&&!b.disabled)||$('mk-add')).focus()}
// what no button leads to, in each view made (a view never made follows the Desktop)
function noWayText(){
  const v=Object.entries(settings().views).map(([k,l])=>[k,noWayOut(l)]),lost=v.filter(([,w])=>w.length);if(!lost.length)return '';
  const all=v.length===1?`No button for ${lost[0][1].join(', ')} in this design.`:'No button for: '+lost.map(([k,w])=>`${w.join(', ')} (${k[0].toUpperCase()+k.slice(1)} view)`).join('; ')+'.';
  return all+' The lab stays at /ui-lab.html; Reset all brings the default back.';
}
const PLACE_NAME=a=>{const [v,h]=a.split('-');return (v==='middle'?'middle':v)+' '+(h==='center'?'centre':h)};
function treeText(n){const o=(n.name&&!n.c?' "'+n.name+'"':'')+(n.o?' ('+overs(n)[n.o].toLowerCase()+(n.at?', '+PLACE_NAME(n.at):'')+')':'')+(n.anchor?' (anchor)':'');if(n.p)return NAMES[n.p]+o;
  const it=i=>isMenu(i)&&S.menus[i]?`${nameOf(i)} ▾[${S.menus[i].items.map(it).join(', ')}]`:nameOf(i);
  if(n.bar)return barName(n)+'('+n.bar.map(it).join(', ')+')'+o;if(n.name)return n.name+'{ '+n.c.map(treeText).join(', ')+' }'+o;return (n.d==='row'?'row[ ':'column[ ')+n.c.map(treeText).join(', ')+' ]'}
function output(){
  const t=S.theme;
  return `Layout: ${treeText(S.tree)}
Toolbar groups: centre ${[...ALLBTN,...LIBBTN].filter(i=>alignOf(i)==='center').map(i=>ITEMS[i]).join(', ')||'—'}; right ${[...ALLBTN,...LIBBTN].filter(i=>alignOf(i)==='right').map(i=>ITEMS[i]).join(', ')||'—'}
Sizes: folder tree ${S.size.side}px, thumbnails ${S.size.thumbs}px, properties ${S.size.props}px
Menus: ${Object.entries(S.groups).map(([g,w])=>GROUPS[g]+' → '+WHERE[w]).join('; ')}
Library: ${S.lib.view}, card ${S.lib.card}px

// ui/src/theme.scss
$background1: ${t.b1};
$background2: ${t.b2};
$foreground1: ${t.f1};
$foreground2: ${t.f2};
$action: ${t.ac};
$app-hover-fill: rgba(255, 255, 255, ${(t.hov/100).toFixed(2)});
$app-focus-ring-width: ${t.ring}px;
// new: anchor ${t.nav}, behind the pages ${t.cv}, radius ${t.rad}px, control ${t.h}px, text ${t.fs}px,
// font ${t.font}, buttons ${t.style}, lines ${t.lines?'on':'off'}, page shadow ${t.shadow?'on':'off'}

${JSON.stringify({tree:S.tree,size:S.size,groups:S.groups,lib:S.lib,align:S.align,theme:S.theme})}`;
}
// a new block asks what it shows; a button dropped in it makes it show buttons
function newBlock(){const n={p:'empty'};change(()=>addBlock(n));app.querySelector(`[data-shows="${LEAF.indexOf(n)}"]`)?.focus()}
// an item in the anchor's toolbar (else the first one), at the end of its left group: a menu
// starts as text, a button as an icon; the same item, with the same settings (#256)
function newItem(name,look){
  let k=1;while(S.menus['dd'+k])k++;if(k>MOST_MADE)return;
  const id='dd'+k;
  change(()=>{S.menus[id]={name,items:[],...look};const b=anchorBar(S.tree)||allBars(S.tree)[0];if(b)b.bar.push(id);else addBlock({bar:[id]})});
  made=id;startRename(id);
}
const newMenu=()=>newItem('Menu',{}),newButton=()=>newItem('Button',{look:'icon',icon:'grid'});
function showButton(id){const b=allBars(S.tree)[0];if(b)b.bar.push(id);else addBlock({bar:[id]})}
document.querySelector('.stagebar').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m)return editMode(b.dataset.m==='edit');
  if(b.id==='undo')return undo();
  if(b.id==='redo')return redo();
  if(b.id==='full'){document.body.classList.toggle('full');render()}
});
// Ctrl or Cmd with Z: Undo, with Shift Z or Y: Redo; a box being typed in keeps its own
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||drag||fdrag||e.target.matches('input:not([type=checkbox],[type=radio],[type=range]):enabled,textarea'))return;
  const k=e.key.toLowerCase();if(k!=='z'&&k!=='y')return;
  e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo();
});
/* ---------- resizing: the line between two blocks ---------- */
// sizes of a row's or column's blocks, in pixels as drawn now (sizable blocks only)
function measure(split){
  const box=BOX[+split.dataset.box],axis=split.classList.contains('s-row')?'width':'height';
  const seen=box.c.map(()=>0);
  [...split.parentElement.children].forEach(el=>{if(el.dataset.ci!==undefined)seen[+el.dataset.ci]=Math.max(1,Math.round(el.getBoundingClientRect()[axis]))});
  const sz=weightsOf(box,seen,SCTX()); // blocks not drawn now keep a weight (schema.js)
  return {box,axis,sz,a:+split.dataset.a,b:+split.dataset.b}; // the two blocks it shares between (linesOf)
}
// shared with the app (schema.js): no block made narrower than its parts' lowest width
const moveSplit=(m,delta)=>moveShare(m.sz,m.a,m.b,delta,[minOf(m.box,m.box.c[m.a],SCTX()),minOf(m.box,m.box.c[m.b],SCTX())]);
// the line beside Thumbnails steps whole thumbnails (moveSteps, schema.js): the block it
// steps, which way, the box's room that way, and the side the line is on
function stepOf(split){
  const box=BOX[+split.dataset.box],i=split.dataset.step,k=box.c[+i],along=split.classList.contains('s-col');
  const cell=[...split.parentElement.children].find(el=>el.dataset.ci===i);
  return {k,along,cell,room:split.parentElement.getBoundingClientRect()[along?'height':'width'],sign:split.previousElementSibling===cell?1:-1};
}
const stepSize=(n,along)=>hugSize(S.size,n,along,barWidth());
const setAcross=(k,n)=>{if(n>1)k.across=n;else delete k.across};
function applyLive(split,m,sz){[...split.parentElement.children].forEach(el=>{if(el.dataset.ci!==undefined&&sz[+el.dataset.ci])el.style.flex=`${sz[+el.dataset.ci]} 1 0`})}
app.addEventListener('pointerdown',e=>{
  const split=e.target.closest('.split');if(!split||zonesOn())return;
  e.preventDefault();split.setPointerCapture(e.pointerId);split.classList.add('drag');
  if(split.dataset.step!==undefined){ // beside Thumbnails: whole thumbnails, shown as the line moves
    const s=stepOf(split),at=ev=>s.along?ev.clientY:ev.clientX,from=at(e),leaf=s.cell.querySelector('.leaf');let n=acrossOf(s.k);
    const mv=ev=>{n=moveSteps(s.k,s.sign*(at(ev)-from),S.size,s.along,s.room,barWidth());leaf.style[s.along?'height':'width']=stepSize(n,s.along)+'px';leaf.style.setProperty('--t-n',n)};
    const up=()=>{split.removeEventListener('pointermove',mv);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);if(n!==acrossOf(s.k))change(()=>setAcross(s.k,n));else render()};
    split.addEventListener('pointermove',mv);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
    return;
  }
  const m=measure(split),start=m.axis==='width'?e.clientX:e.clientY;let sz=m.sz,moved=false;
  applyLive(split,m,sz);
  const mv=ev=>{moved=true;sz=moveSplit(m,(m.axis==='width'?ev.clientX:ev.clientY)-start);applyLive(split,m,sz)};
  const up=()=>{split.removeEventListener('pointermove',mv);split.removeEventListener('pointerup',up);split.removeEventListener('pointercancel',up);if(moved)change(()=>{m.box.sz=sz});else render()};
  split.addEventListener('pointermove',mv);split.addEventListener('pointerup',up);split.addEventListener('pointercancel',up);
});
app.addEventListener('keydown',e=>{
  const split=e.target.closest('.split');if(!split||zonesOn())return;
  const k={ArrowLeft:-16,ArrowUp:-16,ArrowRight:16,ArrowDown:16}[e.key];if(!k||e.altKey||e.ctrlKey||e.metaKey)return; // browser keys keep working
  if(split.dataset.step!==undefined){ // beside Thumbnails: one thumbnail more or fewer
    e.preventDefault();const s=stepOf(split),bi=split.dataset.box,n=moveSteps(s.k,s.sign*Math.sign(k)*(stepSize(2,s.along)-stepSize(1,s.along)),S.size,s.along,s.room,barWidth());
    if(n!==acrossOf(s.k))change(()=>setAcross(s.k,n));
    const again=app.querySelector(`.split.step[data-box="${bi}"]`);if(again)again.focus();
    return;
  }
  e.preventDefault();const m=measure(split),bi=split.dataset.box;
  change(()=>{m.box.sz=moveSplit(m,k)});
  const again=app.querySelector(`.split[data-box="${bi}"][data-a="${m.a}"][data-b="${m.b}"]`);if(again)again.focus();
});

const ctl=document.querySelector('.ctl');
// The Thumbnails size slider is live: the mock follows while it moves. The controls are not
// drawn again meanwhile (`sliding`), so the slider keeps the pointer. The slide ends when the
// pointer lets go or is taken away, when a key has moved it, or when it loses the focus:
// the change is then kept as one step (one Undo), or nothing is kept when the slider is back
// where it started. `sliding`: the part and its size before the slider moved.
let sliding=null;
const clampNum=el=>Math.min(+el.max,Math.max(+el.min,+el.value||+el.min));
ctl.addEventListener('input',e=>{const el=e.target,p=el.dataset.sz;if(!p||el.type!=='range')return;
  if(!sliding)sliding={p,was:S.size[p]};
  S.size[p]=clampNum(el);if(el.nextElementSibling)el.nextElementSibling.textContent=el.value;render()});
function slideEnd(){
  if(!sliding)return;
  const {p,was}=sliding,now=S.size[p];sliding=null;
  if(now===was)return render();
  S.size[p]=was;change(()=>{S.size[p]=now});
}
['pointerup','pointercancel','focusout'].forEach(t=>ctl.addEventListener(t,slideEnd));
ctl.addEventListener('change',e=>{
  const el=e.target,d=el.dataset;
  if(el.id==='editmode')return editMode(el.checked);
  if(d.shows!==undefined)return setShows(ROWS[+d.shows],el.value);
  if(d.hw!==undefined){const n=HIDES[+d.hw];return change(()=>setHide(n,el.checked,narrow()))}
  if(d.an!==undefined){const n=ROWS[+d.an];return change(()=>setAnchor(S.tree,n))}
  if(d.fl!==undefined){const n=FLOATS[+d.fl],a=el.value;return change(()=>{
    delete n.at;
    if(a==='dock')delete n.o;
    else if(PLACES.includes(a)){n.o='float';if(a!=='bottom-center')n.at=a}
    else{n.o=a;if(a==='drawer')UI.side=true}
    if(n.p==='props'||n.p==='thumbs')UI[n.p]=true})}
  if(el.id==='mk-id'){made=el.value;return render()}
  if(el.id==='mk-name'){const v=cleanName(el.value)||S.menus[made].name;el.value=v;
    naming=true;change(()=>{S.menus[made].name=v});naming=false;$('mk-id').selectedOptions[0].textContent=v;return}
  if(el.id==='mk-look')return change(()=>{const m=S.menus[made];if(el.value==='text')delete m.look;else m.look=el.value});
  if(el.id==='mk-add')return el.value&&change(()=>{const m=S.menus[made],c=callOf(el.value);
    if(m.look&&!m.items.length&&fnOf(c).value)m.look='value'; // an empty button given a value shows it
    m.items.push(c)});
  if(d.b&&el.value==='in')return; // already in its dropdown
  if(d.b)return change(()=>{const b=barOf(d.b);if(el.value==='off'){takeItem(d.b);return}if(!b){takeItem(d.b);showButton(d.b)}if(el.value==='left')delete S.align[d.b];else if(ALIGN[el.value])S.align[d.b]=el.value});
  // a width set here wins over dragged sizes: the row where that part's width is shared goes
  // back to widths: the nearest row above it, also when the part sits in a column of that row
  // (the column's own shares are heights and are kept). Not for Thumbnails: they hold no
  // share, the others keep theirs
  if(el.type==='range'&&d.sz)return slideEnd(); // a slider: its slide ends here (a key moved it)
  if(d.sz){return change(()=>{S.size[d.sz]=clampNum(el);const f=findPart(S.tree,d.sz);if(f&&!HUG.has(d.sz)){let k=f,pf;while((pf=parentOf(S.tree,k))){if(pf[0].d==='row'){delete pf[0].sz;break}k=pf[0]}}});}
  if(d.g)return change(()=>S.groups[d.g]=el.value);
  if(d.l)return change(()=>S.lib[d.l]=el.type==='number'?clampNum(el):el.value);
  if(d.t){const k=d.t;return change(()=>S.theme[k]=el.type==='number'?clampNum(el):(k==='lines'||k==='shadow')?+el.value:el.value)}
});
ctl.addEventListener('input',e=>{const el=e.target;if(el.type==='color'&&HEX.test(el.value)){S.theme[el.dataset.t]=el.value;save();app.style.setProperty('--'+el.dataset.t,el.value);$('out').textContent=output()}});
ctl.addEventListener('click',e=>{
  const li=e.target.closest('#items .it');if(li){const id=li.dataset.id;if(isDropdown(id)){made=id;render()}flash(id);return}
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.s)return look(()=>{S.screen=b.dataset.s;UI.site=null});
  if(b.dataset.v)return look(()=>{showView(b.dataset.v);S.auto=false});
  if(b.dataset.p){const p=b.dataset.p;change(()=>S.theme={...PRESET[p]});const c=$('presets').querySelector(`[data-p="${p}"]`);if(c)c.focus();return} // the cards are drawn again: focus back on the one picked
  if(b.id==='reset')return change(()=>{const vp=S.vp,sc=S.screen;S=clean(null);S.vp=vp;S.screen=sc;picked=null});
  if(b.id==='newblock')return newBlock();
  if(b.id==='newmenu')return newMenu();
  if(b.id==='newbutton')return newButton();
  if(b.dataset.mi)return change(()=>{S.menus[made].icon=b.dataset.mi});
  if(b.dataset.mu||b.dataset.md){const d=b.dataset.mu?-1:1,i=+(b.dataset.mu||b.dataset.md),c=S.menus[made].items.filter(fnOf)[i];change(()=>moveCall(i,d));return focusCall(c,d)}
  if(b.id==='mk-rm'){removeMade(made);return $('newbutton').focus()}
  if(b.dataset.mx){change(()=>{const m=S.menus[made],c=m.items.filter(fnOf)[+b.dataset.mx];m.items=m.items.filter(i=>i!==c)});$('mk-add').focus();return}
  if(b.id==='copy')navigator.clipboard.writeText(output()).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy settings',1400)},()=>{b.textContent='Select the text below';setTimeout(()=>b.textContent='Copy settings',2000)});
});

// a row of the list points at its block in the preview
const point=e=>{const row=e.type==='pointerleave'?null:e.target.closest('[data-row]'),k=row?LEAF.indexOf(ROWS[+row.dataset.row]):-1;
  app.querySelectorAll('.pointed').forEach(x=>x.classList.remove('pointed'));if(k>=0)app.querySelector(`[data-leaf="${k}"]`)?.classList.add('pointed')};
['pointerover','pointerleave','focusin'].forEach(t=>$('blocks').addEventListener(t,point));

/* ---------- presets as files ---------- */
const pmsg=t=>{$('pmsg').textContent=t};
$('savep').addEventListener('click',()=>{
  const name=$('pname').value.trim().replace(/[^A-Za-z0-9 ._-]/g,'')||'preset';
  const url=URL.createObjectURL(new Blob([JSON.stringify(presetOf(settings()),null,2)],{type:'application/json'}));
  const a=Object.assign(document.createElement('a'),{href:url,download:name+'.json'});
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  pmsg('Saved as '+name+'.json');
});
$('loadp').addEventListener('click',()=>$('presetfile').click());
// the user's account uses this layout (#165 step 3, 5g): kept here, sent by the app; the account menu switches back
$('useapp').addEventListener('click',()=>{
  pmsg(useInApp(settings())?'Your account now uses this layout: open or reload the app in this browser to send it to your other devices. Account menu → Layout switches back to the default.':'Could not save in this browser (storage refused).');
});
$('presetfile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  let p;try{p=JSON.parse(await f.text())}catch(err){return pmsg('Not a preset: the file is not JSON.')}
  // only known keys with allowed values are taken (schema.js); anything else keeps its default
  const r=fromPreset(p);
  if(!r)return pmsg('Not a preset of this lab ('+PRESET_FORMAT+').');
  change(()=>{S={...S,...layoutFor(r.settings,S.vp),views:r.settings.views}});
  pmsg('Loaded '+f.name+(r.v1?' (an older preset: its theme and menus; the layout is the default)':'')+(p.format!==PRESET_FORMAT?'. One layout: it is now the Desktop view; Tablet and Phone show it until edited (Undo brings back the views before).':''));
});

/* ---------- hide while reading (#251): in Try, scrolling the pages folds the blocks ---------- */
installHideStyle();
app.addEventListener('scroll',e=>{
  if(e.target.classList&&e.target.classList.contains('pages'))reader.scroll(e.target.scrollTop,!S.edit);
},true);
// a tap on the pages brings them back
app.addEventListener('click',e=>{if(e.target.closest('.pages'))reader.show()});
const ro=new ResizeObserver(()=>{drawPages();fitList()});
// on a phone the controls open over the preview (LAB step 5e, #239)
const ctlOpen=on=>{document.body.classList.toggle('ctlopen',on);$('ctltoggle').setAttribute('aria-expanded',on)};
$('ctltoggle').addEventListener('click',()=>{ctlOpen(true);$('ctlclose').focus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('ctlopen')){ctlOpen(false);$('ctltoggle').focus()}});
$('ctlclose').addEventListener('click',()=>ctlOpen(false));
$('labbuild').textContent=BUILD;
ro.observe($('frame'));
sortBars(S.tree,S.align);render();
