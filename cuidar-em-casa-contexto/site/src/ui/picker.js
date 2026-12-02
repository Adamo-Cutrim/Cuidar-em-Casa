/* Listas de escolha no padrão do app (mesmo painel do calendário), no lugar das listas que o navegador desenha.
   A <select> original continua no formulário, escondida: guarda o valor, entra no envio e recebe o evento change.
   Também cuida das sugestões de texto (Profissão), no lugar do <datalist>. */
import {esc,norm} from '../core/text.js';
import {calClose} from './fields.js';
import {$,ic} from './dom.js';
import {placeFloat} from './float.js';

let seq=0;
const btnOf=sel=>sel&&sel.id?document.getElementById(sel.id+'-pk'):null;

/* Campo que deve receber o foco: o botão, quando a <select> foi trocada pelo painel. */
export function focusTarget(el){
  if(el&&el.tagName==='SELECT'&&el.dataset.pk) return btnOf(el)||el;
  return el;
}
export function pkSync(sel){
  const b=btnOf(sel);if(!b) return;
  const o=sel.options[sel.selectedIndex];
  $('.pk-val',b).textContent=o?o.textContent:'';
}
/* Troca cada <select> de root pelo botão + painel. Pode ser chamada de novo: ignora as já trocadas. */
export function enhanceSelects(root){
  Array.prototype.forEach.call((root||document).querySelectorAll('select:not([data-pk])'),function(sel){
    if(!sel.id) sel.id='pk'+(++seq);
    sel.dataset.pk='1';sel.classList.add('pk-native');sel.tabIndex=-1;sel.setAttribute('aria-hidden','true');
    const lbl=document.querySelector('label[for="'+sel.id+'"]');
    if(lbl){if(!lbl.id) lbl.id=sel.id+'-lbl';lbl.htmlFor=sel.id+'-pk';}
    const w=document.createElement('div');w.className='pk';
    sel.parentNode.insertBefore(w,sel);w.appendChild(sel);
    w.insertAdjacentHTML('beforeend',
      '<button type="button" class="pk-btn" id="'+sel.id+'-pk" data-action="pk-open" aria-haspopup="listbox" aria-expanded="false" aria-controls="'+sel.id+'-pl"'+(lbl?' aria-labelledby="'+lbl.id+' '+sel.id+'-pv"':'')+'>'+
      '<span class="pk-val" id="'+sel.id+'-pv"></span>'+ic('down')+'</button>'+
      '<div class="cal pk-list" id="'+sel.id+'-pl" role="listbox"'+(lbl?' aria-labelledby="'+lbl.id+'"':'')+' hidden></div>');
    pkSync(sel);
  });
}
function pkClose(w,focusBtn){
  const l=$('.pk-list',w),b=$('.pk-btn',w);
  if(!l||l.hidden) return;
  l.hidden=true;b.setAttribute('aria-expanded','false');
  if(focusBtn) b.focus();
}
export function pkCloseAll(except){
  document.querySelectorAll('.pk').forEach(function(w){if(w!==except) pkClose(w,false);});
}
function closeCalendars(){
  document.querySelectorAll('.datef').forEach(function(o){const c=$('.cal',o);if(c&&!c.hidden) calClose(o,false);});
}
export function pkOpen(w){
  pkCloseAll(w);closeCalendars();sugCloseAll();
  const sel=$('select',w),l=$('.pk-list',w),b=$('.pk-btn',w);
  l.innerHTML=Array.prototype.map.call(sel.options,function(o){
    const on=o.selected,novo=o.value==='__novo';
    return '<button type="button" class="pk-opt'+(novo?' pk-new':'')+'" role="option" data-action="pk-pick" data-v="'+esc(o.value)+'" aria-selected="'+on+'">'+
      '<span>'+esc(o.textContent)+'</span>'+(on?ic('check'):'')+'</button>';
  }).join('');
  l.hidden=false;b.setAttribute('aria-expanded','true');
  placeFloat(b,l);
  const f=$('.pk-opt[aria-selected="true"]',l)||$('.pk-opt',l);
  if(f){f.focus({preventScroll:true});l.scrollTop=Math.max(0,f.offsetTop-l.clientHeight/2+f.offsetHeight/2);}
  l.scrollIntoView({block:'nearest'});
}
export function pkToggle(btn){
  const w=btn.closest('.pk');
  if($('.pk-list',w).hidden) pkOpen(w);else pkClose(w,false);
}
export function pkPick(opt){
  const w=opt.closest('.pk'),sel=$('select',w);
  const mudou=sel.value!==opt.dataset.v;
  sel.value=opt.dataset.v;pkSync(sel);pkClose(w,true);
  if(mudou) sel.dispatchEvent(new Event('change',{bubbles:true}));
}

/* ---------- sugestões de texto (no lugar do datalist) ---------- */
export function sugField(id,name,value,list,attrs){
  return '<div class="sug"><input id="'+id+'" name="'+name+'" data-kind="sug" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="'+id+'-sl" '+(attrs||'')+' value="'+esc(value||'')+'">'+
    '<div class="cal pk-list" id="'+id+'-sl" role="listbox" data-sug="'+esc(JSON.stringify(list))+'" hidden></div></div>';
}
function sugClose(w){
  const l=$('.pk-list',w);if(!l||l.hidden) return;
  l.hidden=true;$('input',w).setAttribute('aria-expanded','false');
}
function sugCloseAll(except){document.querySelectorAll('.sug').forEach(function(w){if(w!==except) sugClose(w);});}
export function sugShow(inp){
  const w=inp.closest('.sug'),l=$('.pk-list',w);
  const q=norm(inp.value.trim());
  const list=JSON.parse(l.dataset.sug||'[]').filter(function(x){const n=norm(x);return !q||(n.indexOf(q)>-1&&n!==q);});
  if(!list.length){sugClose(w);return;}
  pkCloseAll();closeCalendars();sugCloseAll(w);
  l.innerHTML=list.map(x=>'<button type="button" class="pk-opt" role="option" tabindex="-1" data-action="sug-pick" data-v="'+esc(x)+'" aria-selected="false"><span>'+esc(x)+'</span></button>').join('');
  l.hidden=false;inp.setAttribute('aria-expanded','true');
  placeFloat(inp,l);
}
export function sugPick(opt){
  const w=opt.closest('.sug'),inp=$('input',w);
  inp.value=opt.dataset.v;sugClose(w);inp.focus();
}

/* ---------- teclado e clique fora ---------- */
function move(list,cur,step){
  const items=Array.prototype.slice.call(list.querySelectorAll('.pk-opt'));
  if(!items.length) return;
  let i=items.indexOf(cur);
  if(step==='first') i=0;else if(step==='last') i=items.length-1;else i=Math.max(0,Math.min(items.length-1,i+step));
  items[i].focus();
}
/* Escape: fecha o painel aberto. Devolve true se fechou algum (aí a folha não fecha). */
export function pkEscape(){
  const w=Array.prototype.find.call(document.querySelectorAll('.pk'),x=>!$('.pk-list',x).hidden);
  if(w){pkClose(w,true);return true;}
  const s=Array.prototype.find.call(document.querySelectorAll('.sug'),x=>!$('.pk-list',x).hidden);
  if(s){sugClose(s);$('input',s).focus();return true;}
  return false;
}
document.addEventListener('keydown',function(e){
  const t=e.target;if(!t||!t.classList) return;
  if(t.classList.contains('pk-btn')&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();pkOpen(t.closest('.pk'));return;}
  if(t.classList.contains('pk-opt')){
    const st={ArrowDown:1,ArrowUp:-1,Home:'first',End:'last'}[e.key];
    if(st!=null){e.preventDefault();move(t.closest('.pk-list'),t,st);return;}
    if(e.key==='Tab'){const w=t.closest('.pk');if(w) pkClose(w,false);else sugClose(t.closest('.sug'));}
    return;
  }
  if(t.dataset&&t.dataset.kind==='sug'){
    const w=t.closest('.sug'),l=$('.pk-list',w);
    if(e.key==='ArrowDown'){e.preventDefault();if(l.hidden) sugShow(t);const f=$('.pk-opt',l);if(f) f.focus();}
    else if(e.key==='Tab') sugClose(w);
  }
});
document.addEventListener('input',function(e){const t=e.target;if(t&&t.dataset&&t.dataset.kind==='sug') sugShow(t);});
document.addEventListener('focusin',function(e){const t=e.target;if(t&&t.dataset&&t.dataset.kind==='sug') sugShow(t);});
document.addEventListener('change',function(e){const t=e.target;if(t&&t.tagName==='SELECT'&&t.dataset.pk) pkSync(t);});
document.addEventListener('click',function(e){
  const t=e.target;
  document.querySelectorAll('.pk').forEach(function(w){if(!w.contains(t)) pkClose(w,false);});
  document.querySelectorAll('.sug').forEach(function(w){if(!w.contains(t)) sugClose(w);});
  /* O calendário e a hora agora flutuam sobre os campos: tocar fora também fecha. */
  document.querySelectorAll('.datef').forEach(function(w){const c=$('.cal',w);if(c&&!c.hidden&&!w.contains(t)) calClose(w,false);});
},true);
