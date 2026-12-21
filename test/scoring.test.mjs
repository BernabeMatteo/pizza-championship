import test from 'node:test';
import assert from 'node:assert/strict';
import {results,partialResults,validatePowers,validateConfig,roundLabel,registeredName,ranked,cents,code} from '../site/scoring.mjs';
function event(){
  return {guests:['Spada','Ada','Lia'],purchases:[{id:'p',buyer:'Ada',product:'Margherita',brand:'Forno',store:'Market',price:300}],
    rounds:[{id:'p',closed:true}],ballots:[
      {round:'p',person:'spada',quantity:6,quality:7,estimate:300},
      {round:'p',person:'ada',quantity:2,quality:3,estimate:299},
      {round:'p',person:'lia',quantity:1,quality:1,estimate:301}],
    powers:[{type:'bonus',round:'p',person:'spada'},{type:'veto',round:'p',person:'ada',ally:'lia',target:'spada',accepted:true}]};
}
test('quattro scenari, bonus su scheda annullata e pari merito sulle stime',()=>{
  const r=results(event());assert.deepEqual(r.pizzas[0].scores,[7,26,7,20]);
  assert.deepEqual(r.estimators.map(row=>row.scores),[[1,0,1,0],[1,0,1,0],[0,1,0,1]]);
  assert.deepEqual(r.spending.map(row=>row.total),[300,null,null]);
});
test('zero valido, astensione e nessuna scheda valida',()=>{
  const d=event();d.powers=[];d.ballots.forEach(b=>b.abstain=true);
  assert.deepEqual(results(d).pizzas[0].scores,[null,null,null,null]);
  Object.assign(d.ballots[0],{abstain:false,quality:0,quantity:0,estimate:0});
  assert.deepEqual(results(d).pizzas[0].scores,[0,0,0,0]);
});
test('la classifica parziale usa solo turni chiusi e non rivela i prodotti',()=>{
  const d=event(), partial=partialResults(d);
  assert.equal(partial.partial,true);assert.equal(partial.closed,1);assert.equal(partial.total,1);
  assert.deepEqual(partial.pizzas,[{code:'A',scores:[7,26,7,20]}]);
  assert.equal(partial.spending.length,0);assert.equal(partial.estimators.length,3);
  d.rounds[0].closed=false;assert.equal(partialResults(d).closed,0);
});
test('veto doppio, rifiuto e schede mancanti',()=>{
  const d=event();d.powers.push({...d.powers[1],accepted:false});validatePowers(d);
  d.powers.at(-1).accepted=true;assert.throws(()=>validatePowers(d));d.powers.pop();d.ballots.pop();
  assert.throws(()=>results(d));d.rounds[0].closed=false;assert.throws(()=>results(d));
});
test('rinominare giocatori, poteri, premio spesa e codici conserva punteggi e voti',()=>{
  const d=event();d.config={names:{malus:'Congelamento',spendingAward:'Crosta d Oro'},aliases:[{id:'spada',name:'Il Presidente'}],codes:['Vesuvio']};
  validateConfig(d);const r=results(d);assert.equal(r.pizzas[0].code,'Vesuvio');
  assert.equal(registeredName(d,'il presidente'),'Spada');assert.deepEqual(r.estimators.find(p=>p.name==='Il Presidente').scores,[0,1,0,1]);
  assert.deepEqual(r.pizzas[0].scores,[7,26,7,20]);assert.equal(roundLabel(d,1),'B');
  d.config.codes.push('vesuvio');assert.throws(()=>validateConfig(d));d.config.codes.pop();
  d.config.aliases[0].name='Ada';assert.throws(()=>validateConfig(d));
});
test('per la spesa vince il totale più basso e chi non compra resta fuori classifica',()=>{
  const order=totals=>ranked(totals.map((score,i)=>({name:String(i),score})),true).map(r=>[r.name,r.rank]);
  assert.deepEqual(order([400,null,250,900,250]),[['2',1],['4',1],['0',3],['3',4],['1',null]]);
  assert.deepEqual(order([300,0]),[['1',1],['0',2]]);
  const spending=results(event()).spending.map(row=>({...row,score:row.total}));
  assert.deepEqual(ranked(spending,true).map(r=>[r.name,r.rank]),[['Ada',1],['Lia',null],['Spada',null]]);
});
test('classifica competitiva, euro in centesimi e riferimenti dopo Z',()=>{
  assert.deepEqual(ranked([4,8,null,8].map((score,i)=>({name:String(i),score}))).map(r=>r.rank),[1,1,3,null]);
  assert.equal(cents('4,09'),409);assert.equal(cents('0'),0);assert.throws(()=>cents('0.009'));assert.equal(code(26),'AA');
});
