import {rpc} from './api.mjs';
import {cents, euros, ranked, scenarios,defaultNames} from './scoring.mjs';
import {setupAdmin} from './visir.mjs';
const $ = id => document.getElementById(id);
let data, version=0;
function section() {
  const hash = location.hash.slice(1);
  const page = ['acquisti','regolamento','classifiche','visir'].includes(hash) ? hash : data?.phase === 'finale' ? 'classifiche' : 'acquisti';
  for (const id of ['acquisti','regolamento','classifiche','visir']) $(id).hidden = id !== page;
  for (const a of document.querySelectorAll('nav a,.mast a')) {
    if (a.hash === '#'+page) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  if (page === 'regolamento' && !$('reader').hasAttribute('data')) $('reader').data='./Official_Rulebook.pdf';
}
function element(tag,text) {
  const el=document.createElement(tag); el.textContent=text; return el;
}
function renderRankings() {
  const r=data?.results, champ=$('champ').value, s=Number($('scenario').value || 0);
  $('ranking-body').hidden=!r;
  $('ranking-status').textContent=r ? 'Risultati proclamati dal Gran Visir del Forno.' :
    data ? 'Le classifiche saranno visibili qui dopo la proclamazione del Gran Visir.' : 'In attesa dei risultati ufficiali.';
  if (!r) return;
  const pizzas=champ==='pizzas', spending=champ==='spending';
  $('scenario-label').hidden=spending;
  const rows=ranked(r[champ].map(row=>({...row,score:spending?row.total:row.scores[s]})));
  const heads=['Pos.',pizzas?'Pizza':'Partecipante',spending?'Spesa':'Punti'];
  if (pizzas) heads.push('Negozio','Prezzo','Acquirente');
  const tr=document.createElement('tr'); for (const h of heads) tr.append(element('th',h)); $('rank-head').replaceChildren(tr);
  $('rank-rows').replaceChildren(); $('podium').replaceChildren();
  for (const row of rows) {
    const score=row.score===null?'—':spending?euros(row.score):String(row.score);
    const title=pizzas?row.code+' · '+row.brand+' '+row.name:row.name;
    const cells=[row.rank??'N.C.',title,score];
    if (pizzas) cells.push(row.store,euros(row.price),row.buyer);
    const line=document.createElement('tr'); for (const cell of cells) line.append(element('td',cell)); $('rank-rows').append(line);
    if (row.rank!==null && row.rank<=3) {
      const card=document.createElement('div'); card.className='medal';
      card.append(element('small',row.rank+'° posto'),element('b',title),element('span',score+(spending?'':' punti'))); $('podium').append(card);
    }
  }
  $('winner').textContent=data.spada?.winner ?? 'In attesa del sorteggio';
}
function renderPublic() {
  const labels={...defaultNames,...Object.fromEntries(Object.entries(data?.names??{}).filter(([,v])=>v))};
  $('host-name').textContent=labels.vizier+' · '+labels.title;
  $('admin-title').textContent=labels.title+' · Area privata';
  $('rule-names').textContent='Bonus: '+labels.bonus+' · Malus: '+labels.malus;
  $('rule-names').hidden=!data;
  const open=data?.phase==='acquisti';
  $('purchase').querySelector('fieldset').disabled=!open;
  $('purchase-note').textContent=open?'Controlla prima i prodotti già registrati.':data?'Il Gran Visir ha chiuso gli acquisti.':'Collegamento al registro in corso.';
  $('product-count').textContent=open?(data.products.length ? data.products.length+' prodotti nel registro.' : 'Il registro è vuoto. La prima pizza può essere la tua.') :
    data?'Il registro resta riservato durante la degustazione.':'';
  $('products').replaceChildren();
  for (const p of data?.products ?? []) {
    const li=document.createElement('li'); li.append(element('strong',p.product),element('span',p.brand)); $('products').append(li);
  }
  renderRankings(); section();
}
async function refresh() {
  const current=++version;
  try {
    const next=await rpc('pizza_public');
    if(current!==version) return;
    data=next; $('connection').hidden=true;
  } catch(e) {
    if(current!==version) return;
    data=null; $('connection').textContent=e.message; $('connection').hidden=false;
  }
  renderPublic();
}
for(const name of scenarios) $('scenario').add(new Option(name,$('scenario').length));
$('champ').addEventListener('change',renderRankings); $('scenario').addEventListener('change',renderRankings);
$('purchase').addEventListener('submit',async e=>{
  e.preventDefault();
  const form=e.currentTarget, button=form.querySelector('button'); if (button.disabled) return;
  button.disabled=true;
  try {
    const value=Object.fromEntries(new FormData(form)); value.price=cents(value.price);
    await rpc('pizza_submit',value); form.reset();
    $('purchase-status').textContent='Acquisto registrato.'; await refresh();
  } catch(err) { $('purchase-status').textContent=err.message; }
  finally {button.disabled=false;}
});
window.addEventListener('hashchange',section);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
setInterval(()=>{if(!document.hidden) refresh();},30000);
setupAdmin(refresh); section(); refresh();
