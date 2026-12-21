export const scenarios = ['Ufficiale', 'Senza malus', 'Senza bonus positivi', 'Senza bonus e malus'];
export const clean = value => String(value ?? '').trim().replace(/\s+/gu, ' ');
export const key = value => clean(value).normalize('NFC').toLocaleLowerCase('it');
export const euros = cents => (cents / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
export function cents(value) {
  const text = String(value).trim().replace(',', '.');
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(text)) throw Error('Inserisci un prezzo da 0 a 999999,99 € con al massimo due decimali.');
  const [whole, fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export function code(index) {
  let label = '';
  for (let i = index + 1; i > 0; i = Math.floor((i - 1) / 26)) label = String.fromCharCode(65 + (i - 1) % 26) + label;
  return label;
}
export function roster(draft) {
  const people = new Map();
  for (const name of [...draft.guests, ...draft.purchases.map(p => p.buyer)]) {
    if (!people.has(key(name))) people.set(key(name), clean(name));
  }
  return [...people.values()].sort((a,b) => a.localeCompare(b, 'it'));
}
export const defaultNames = {vizier:'Matteo Bernabè',title:'Gran Visir del Forno',bonus:'Ne prendo due, così una la mangio',malus:'The Chaos Veto',spendingAward:'Sultano della Spesa'};
export function names(draft) { return {...defaultNames,...draft.config?.names}; }
export function displayName(draft,name) {
  return draft.config?.aliases?.find(a=>a.id===key(name))?.name ?? roster(draft).find(n=>key(n)===key(name)) ?? name;
}
export function registeredName(draft,name) {
  return roster(draft).find(n=>[key(n),key(displayName(draft,n))].includes(key(name))) ?? clean(name);
}
export function roundLabel(draft,i) { return draft.config?.codes?.[i] || code(i); }
export function validateConfig(draft) {
  const people=roster(draft), seen=new Map();
  for (const n of people) for (const alias of [n,displayName(draft,n)]) {
    if (!clean(alias) || clean(alias).length>80) throw Error('Ogni giocatore deve avere un nome da 1 a 80 caratteri.');
    if (seen.has(key(alias)) && seen.get(key(alias))!==key(n)) throw Error('Due giocatori non possono condividere il nome.');
    seen.set(key(alias),key(n));
  }
  const count=Math.max(draft.config?.codes?.length??0,draft.purchases.length);
  const codes=Array.from({length:count},(_,i)=>key(roundLabel(draft,i)));
  if(codes.some(c=>c.length>30)||new Set(codes).size!==codes.length) throw Error('Usa riferimenti pizza diversi, fino a 30 caratteri ciascuno.');
  if(Object.values(names(draft)).some(n=>!clean(n)||clean(n).length>100)) throw Error('I nomi configurabili devono avere da 1 a 100 caratteri.');
}
export function validatePowers(draft) {
  const people = new Set(roster(draft).map(key));
  const ids = new Set(draft.rounds.map(r => r.id));
  const bonus = new Set(), veto = new Set();
  for (const p of draft.powers) {
    if (!ids.has(p.round) || !people.has(p.person)) throw Error('Pizza o partecipante sconosciuto.');
    if (p.type === 'bonus') {
      if (bonus.has(p.person)) throw Error('Questo partecipante ha già usato il bonus.');
      bonus.add(p.person);
    } else {
      if (p.type !== 'veto' || !people.has(p.ally) || p.person === p.ally) throw Error('Il veto richiede un altro partecipante come alleato.');
      if (!p.accepted) continue;
      if (!people.has(p.target) || [p.person,p.ally].includes(p.target)) throw Error('Il bersaglio deve essere un terzo partecipante.');
      if ([p.person,p.ally].some(person => veto.has(person))) throw Error('Il proponente o il suo alleato ha già consumato il veto.');
      veto.add(p.person); veto.add(p.ally);
    }
  }
}
export function validateRound(draft, round) {
  const people = roster(draft).map(key);
  const ballots = draft.ballots.filter(b => b.round === round.id);
  if (ballots.length !== people.length || new Set(ballots.map(b => b.person)).size !== people.length)
    throw Error('Registra un voto o un’astensione per ogni partecipante.');
  for (const b of ballots) {
    if (!people.includes(b.person)) throw Error('Scheda di un partecipante sconosciuto.');
    if (b.abstain) continue;
    if (![b.quality,b.quantity].every(v => Number.isInteger(v) && v >= 0 && v <= 10) ||
        !Number.isSafeInteger(b.estimate) || b.estimate < 0 || b.estimate > 99999999)
      throw Error('Verifica qualità, quantità e prezzo stimato.');
  }
}
export function results(draft) {
  validatePowers(draft);
  if (!draft.rounds.length || draft.rounds.length !== draft.purchases.length ||
      new Set(draft.rounds.map(r => r.id)).size !== draft.rounds.length) throw Error('Verifica l’ordine degli assaggi.');
  const people = roster(draft);
  const estimators = people.map(name => ({person:key(name),name:displayName(draft,name), scores:[0,0,0,0]}));
  const spending = people.map(name => {
    const bought = draft.purchases.filter(p => key(p.buyer) === key(name));
    return {name:displayName(draft,name), total:bought.length ? bought.reduce((sum,p) => sum+p.price,0) : null};
  });
  const pizzas = draft.rounds.map((round,i) => {
    if (!round.closed) throw Error('Chiudi tutti i turni prima della proclamazione.');
    validateRound(draft,round);
    const pizza = draft.purchases.find(p => p.id === round.id);
    if (!pizza) throw Error('Manca una pizza nel registro.');
    const votes = draft.ballots.filter(b => b.round === round.id && !b.abstain);
    const powers = draft.powers.filter(p => p.round === round.id);
    const doubled = new Set(powers.filter(p => p.type === 'bonus').map(p => p.person));
    const excluded = new Set(powers.filter(p => p.type === 'veto' && p.accepted).map(p => p.target));
    const scores = scenarios.map((_,s) => {
      const eligible = votes.filter(b => s % 2 === 1 || !excluded.has(b.person));
      if (!eligible.length) return null;
      const minimum = Math.min(...eligible.map(b => Math.abs(b.estimate - pizza.price)));
      for (const b of eligible.filter(b => Math.abs(b.estimate - pizza.price) === minimum))
        estimators.find(row => row.person === b.person).scores[s]++;
      return eligible.reduce((sum,b) => sum + b.quality + b.quantity * (s < 2 && doubled.has(b.person) ? 2 : 1),0);
    });
    return {code:roundLabel(draft,i),name:pizza.product,brand:pizza.brand,store:pizza.store,buyer:displayName(draft,pizza.buyer),price:pizza.price,scores};
  });
  return {pizzas,estimators:estimators.map(({name,scores})=>({name,scores})),spending};
}
export function partialResults(draft) {
  const closed=draft.rounds.filter(round=>round.closed), ids=new Set(closed.map(round=>round.id));
  if(!closed.length) return {pizzas:[],estimators:roster(draft).map(name=>({name:displayName(draft,name),scores:[0,0,0,0]})),spending:[],partial:true,closed:0,total:draft.rounds.length};
  const partial={...draft,guests:roster(draft),purchases:draft.purchases.filter(p=>ids.has(p.id)),rounds:closed,
    ballots:draft.ballots.filter(b=>ids.has(b.round)),powers:draft.powers.filter(p=>ids.has(p.round))};
  const calculated=results(partial);
  return {...calculated,pizzas:calculated.pizzas.map(({code,scores})=>({code,scores})),spending:[],partial:true,closed:closed.length,total:draft.rounds.length};
}
// Missing scores (null) always come last and get no rank.
export function ranked(entries, lowestWins = false) {
  const sign = lowestWins ? 1 : -1, value = row => row.score ?? sign * Infinity;
  const sorted = [...entries].sort((a,b) => sign * (value(a) - value(b)) || a.name.localeCompare(b.name,'it'));
  let previous, rank;
  return sorted.map((row,i) => {
    if (row.score !== previous) rank = i + 1;
    previous = row.score;
    return {...row, rank:row.score === null ? null : rank};
  });
}
export function shuffled(items) {
  const copy = [...items], buffer = new Uint32Array(1);
  for (let n = copy.length; n > 1; n--) {
    const limit = 2 ** 32 - (2 ** 32 % n);
    do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
    const j = buffer[0] % n;
    [copy[n-1],copy[j]] = [copy[j],copy[n-1]];
  }
  return copy;
}
