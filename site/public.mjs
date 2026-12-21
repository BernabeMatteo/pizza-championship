import {rpc} from './api.mjs';
import {cents, euros, ranked, scenarios,defaultNames} from './scoring.mjs';
import {setupAdmin} from './visir.mjs';
import {siteLabels,scenarioKeys} from './labels.mjs';
const $ = id => document.getElementById(id);
let data, version=0, wording=siteLabels(), naming={...defaultNames};
function section() {
  const hash = location.hash.slice(1);
  const page = hash==='configurazione' ? 'visir' : ['acquisti','regolamento','classifiche','visir'].includes(hash) ? hash : data?.phase === 'finale' ? 'classifiche' : 'acquisti';
  for (const id of ['acquisti','regolamento','classifiche','visir']) $(id).hidden = id !== page;
  for (const a of document.querySelectorAll('nav a,.mast a')) {
    if (a.hash === '#'+page) a.setAttribute('aria-current','page'); else a.removeAttribute('aria-current');
  }
  if (page === 'regolamento' && !$('reader').hasAttribute('data')) {
    // New address on every visit: otherwise browsers keep showing an old rulebook for up to 10 minutes.
    const fresh='?v='+Date.now();
    $('reader').data='./Official_Rulebook.pdf'+fresh;
    for (const a of document.querySelectorAll('#regolamento a[href^="./"]')) a.href+=fresh;
  }
}
function element(tag,text) {
  const el=document.createElement(tag); el.textContent=text; return el;
}
function renderRankings() {
  const r=data?.results, partial=data?.phase==='assaggi';
  let champ=$('champ').value;
  const spendingOption=$('champ').querySelector('option[value="spending"]');
  spendingOption.hidden=partial;
  if(partial&&champ==='spending') {champ='pizzas';$('champ').value=champ;}
  const s=Number($('scenario').value || 0);
  $('ranking-body').hidden=!r;
  const host=data?.names?.vizier||defaultNames.vizier;
  $('ranking-status').textContent=r ? partial?(r.closed?'Classifica parziale dopo '+r.closed+' di '+r.total+' pizze, aggiornata da '+host+'.':'La classifica parziale apparirà alla chiusura del primo turno.'):'Risultati proclamati da '+host+'.' :
    data ? 'Le classifiche saranno visibili qui dopo la proclamazione di '+host+'.' : 'In attesa dei risultati ufficiali.';
  if (!r) return;
  const pizzas=champ==='pizzas', spending=champ==='spending';
  $('champ-title').hidden=!spending;
  $('champ-title').textContent=spending?naming.spendingAward:'';
  $('scenario-label').hidden=spending;
  const rows=ranked(r[champ].map(row=>({...row,score:spending?row.total:row.scores[s]})),spending);
  const heads=[wording.pos,pizzas?wording.pizza:wording.player,spending?wording.spending:wording.points];
  if (pizzas&&!partial) heads.push(wording.store,wording.price,wording.buyer);
  const tr=document.createElement('tr'); for (const h of heads) tr.append(element('th',h)); $('rank-head').replaceChildren(tr);
  $('rank-rows').replaceChildren(); $('podium').replaceChildren();
  for (const row of rows) {
    const score=row.score===null?'—':spending?euros(row.score):String(row.score);
    const title=pizzas?(partial?row.code:row.code+' · '+row.brand+' '+row.name):row.name;
    const cells=[row.rank??wording.unranked,title,score];
    if (pizzas&&!partial) cells.push(row.store,euros(row.price),row.buyer);
    const line=document.createElement('tr'); for (const cell of cells) line.append(element('td',cell)); $('rank-rows').append(line);
    if (row.rank!==null && row.rank<=3) {
      const card=document.createElement('div'); card.className='medal';card.dataset.rank=row.rank;card.style.setProperty('--delay',Math.min(row.rank,3)*70+'ms');
      card.append(element('small',row.rank+'° '+wording.place),element('b',title),element('span',score+(spending?'':' '+wording.points.toLocaleLowerCase('it')))); $('podium').append(card);
    }
  }
  $('spada-award').hidden=partial;
  $('winner').textContent=data.spada?.winner ?? 'In attesa del sorteggio';
}
function renderPublic() {
  wording=siteLabels(data?.labels);
  for(const el of document.querySelectorAll('[data-label]')) el.textContent=wording[el.dataset.label];
  document.title=wording.event+' '+wording.subtitle+' · '+wording.institution;
  naming={...defaultNames,...Object.fromEntries(Object.entries(data?.names??{}).filter(([,v])=>v))};
  $('host-name').textContent=naming.vizier+' · '+naming.title;
  $('admin-title').textContent=naming.title+' · Area privata';
  $('rule-names').textContent=wording.bonusType+': '+naming.bonus+' · '+wording.malusType+': '+naming.malus+' · Premio spesa: '+naming.spendingAward;
  $('rules-intro').textContent="Il trattato del campionato, dai poteri di "+naming.vizier+" all'estrazione del premio «"+wording.award+'».';
  $('rule-names').hidden=!data;
  const open=data?.phase==='acquisti';
  $('purchase').querySelector('fieldset').disabled=!open;
  $('purchase-note').textContent=open?'Controlla prima i prodotti già registrati.':data?naming.vizier+' ha chiuso gli acquisti.':'Collegamento al registro in corso.';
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
    const next=await rpc('pizza_site');
    if(current!==version) return;
    data=next; $('connection').hidden=true;
  } catch(e) {
    if(current!==version) return;
    data=null; $('connection').textContent=e.message; $('connection').hidden=false;
  }
  renderPublic();
}
scenarios.forEach((name,i)=>{const option=new Option(name,i);option.dataset.label=scenarioKeys[i];$('scenario').add(option);});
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
