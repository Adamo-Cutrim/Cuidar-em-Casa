/* Painéis que flutuam sobre o formulário (listas, sugestões, calendário, hora): abrem para baixo do campo
   e, se não couberem ali, para cima. Mede o espaço visível da folha (ou da janela, fora dela). */
export function placeFloat(anchor,panel){
  panel.classList.remove('up');
  const sc=anchor.closest('.sheet-body');
  const r=sc?sc.getBoundingClientRect():{top:0,bottom:window.innerHeight};
  const a=anchor.getBoundingClientRect(),h=panel.offsetHeight;
  const below=r.bottom-a.bottom-10,above=a.top-r.top-10;
  if(h>below&&above>below) panel.classList.add('up');
}
