/* Carrossel dos filtros de empresa (aba Pacientes): sem barra de rolagem, desliza com o dedo,
   arrasta com o mouse, setas nas pontas em telas com mouse e bordas esmaecidas quando há mais para o lado. */
import {ic} from './dom.js';

const reduz=()=>window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function carouselHtml(inner,label){
  return '<div class="fcar"><div class="filters" role="group" aria-label="'+label+'">'+inner+'</div>'+
    '<button type="button" class="fcar-btn prev" data-action="fcar" data-dir="-1" tabindex="-1" aria-hidden="true">'+ic('left')+'</button>'+
    '<button type="button" class="fcar-btn next" data-action="fcar" data-dir="1" tabindex="-1" aria-hidden="true">'+ic('right')+'</button></div>';
}
/* Marca se há mais filtros à esquerda e à direita (mostra as setas e o esmaecido). */
export function fcarUpdate(car){
  const f=car&&car.querySelector('.filters');if(!f) return;
  const max=f.scrollWidth-f.clientWidth;
  car.classList.toggle('more-l',f.scrollLeft>2);
  car.classList.toggle('more-r',f.scrollLeft<max-2);
}
/* Depois de redesenhar: volta à posição anterior e garante que o filtro escolhido fique à vista. */
export function fcarRestore(car,prevLeft){
  const f=car&&car.querySelector('.filters');if(!f) return;
  if(prevLeft!=null) f.scrollLeft=prevLeft;
  const s=f.querySelector('.fchip.sel');
  if(s){
    const a=s.offsetLeft-f.offsetLeft,z=a+s.offsetWidth,pad=24;
    if(a<f.scrollLeft) f.scrollLeft=Math.max(0,a-pad);
    else if(z>f.scrollLeft+f.clientWidth) f.scrollLeft=z-f.clientWidth+pad;
  }
  fcarUpdate(car);
}
export function fcarStep(btn){
  const f=btn.closest('.fcar').querySelector('.filters');
  f.scrollBy({left:Number(btn.dataset.dir)*Math.round(f.clientWidth*0.7),behavior:reduz()?'auto':'smooth'});
}

document.addEventListener('scroll',function(e){
  const t=e.target;
  if(t&&t.classList&&t.classList.contains('filters')) fcarUpdate(t.closest('.fcar'));
},true);
window.addEventListener('resize',function(){document.querySelectorAll('.fcar').forEach(fcarUpdate);});

/* Arrastar com o mouse (no toque o navegador já desliza sozinho). Um arrasto não conta como clique no filtro. */
let drag=null,blockClick=false;
document.addEventListener('pointerdown',function(e){
  if(e.pointerType!=='mouse'||e.button!==0) return;
  const f=e.target.closest&&e.target.closest('.filters');if(!f) return;
  drag={f:f,x:e.clientX,left:f.scrollLeft,moved:false};
});
document.addEventListener('pointermove',function(e){
  if(!drag) return;
  const dx=e.clientX-drag.x;
  if(!drag.moved&&Math.abs(dx)<6) return;
  if(!drag.moved){drag.moved=true;drag.f.classList.add('dragging');}
  drag.f.scrollLeft=drag.left-dx;
});
document.addEventListener('pointerup',function(){
  if(!drag) return;
  if(drag.moved){blockClick=true;drag.f.classList.remove('dragging');setTimeout(function(){blockClick=false;},0);}
  drag=null;
});
document.addEventListener('click',function(e){
  if(blockClick&&e.target.closest&&e.target.closest('.filters')){e.preventDefault();e.stopPropagation();blockClick=false;}
},true);
