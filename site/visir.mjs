import {login,logout,rpc,openSession,restoreSession,setPassword,requestMagicLink,requestPasswordReset} from './api.mjs';
import {labelGroups,labelDefaults,siteLabels} from './labels.mjs';
import {cents,clean,key,euros,roster,shuffled,validatePowers,validateRound,results,
  names,displayName,registeredName,roundLabel,validateConfig,partialResults} from './scoring.mjs';

const $ = id => document.getElementById(id);
function node(tag,text) {
  const el=document.createElement(tag); if (text!==undefined) el.textContent=text; return el;
}
function button(text,run,alt=false) {
  const b=node('button',text); b.type='button'; if (alt) b.className='alt'; b.addEventListener('click',run);return b;
}
function field(parent,title,name,options) {
  const label=node('label',title), input=node(options?'select':'input'); input.name=name;
  if (options) for (const [value,text] of options) input.add(new Option(text,value));
  input.required=true;label.append(input);parent.append(label);return input;
}
function form(parent,title,saveLabel,run) {
  const f=node('form'), grid=node('div'), submit=node('button',saveLabel); f.className='mini-form';grid.className='fields';
  if(title) f.append(node('h3',title)); f.append(grid,submit);
  f.addEventListener('submit',e=>{ e.preventDefault(); run(Object.fromEntries(new FormData(f))); });parent.append(f);return grid;
}
function detail(parent,title,open=false) {
  const el=node('details');el.open=open;el.append(node('summary',title));parent.append(el);return el;
}
function row(parent,text,...actions) {
  const el=node('div');el.className='admin-entry';el.append(node('span',text),...actions);parent.append(el);
}
export function setupAdmin(refreshPublic) {
  let state, selected, editing, working=false;
  const panel=$('admin-panel'), loginForm=$('login'), message=$('admin-status');
  const notice=(text,bad=false)=>{message.className=bad?'feedback error':'feedback';message.textContent=text;};
  async function load() {state=await rpc('pizza_admin_read',{},true);render();}
  async function action(run,success) {
    if(working) return;
    working=true;panel.inert=true;
    try {await run(); if(success) notice(success);}
    catch(e) {
      if(e.code==='40001') {try {await load();} catch {}}
      notice(e.message,true);
    } finally {working=false;panel.inert=false;}
  }
  async function commit(change,phase=state.phase) {
    const draft=structuredClone(state.draft);
    change(draft);
    if(phase!=='acquisti') validateConfig(draft);
    const standings=phase==='finale'?results(draft):phase==='assaggi'?partialResults(draft):null;
    await rpc('pizza_admin_save',{expected:state.revision,next_phase:phase,changes:draft,standings},true);
    editing=null; await load(); await refreshPublic();
  }
  function perform(change,msg,phase) {return action(()=>commit(change,phase),msg);}
  loginForm.addEventListener('submit',async e=>{
    e.preventDefault();const inputs=new FormData(loginForm);
    if(!inputs.get('password')) {notice('Inserisci la password oppure usa il link via email.',true);return;}
    await action(async()=>{state=await login(inputs.get('email'),inputs.get('password'));loginForm.reset();render();},'Accesso effettuato.');
  });
  $('magic-link').addEventListener('click',()=>{
    const email=clean(new FormData(loginForm).get('email'));
    if(!email) {notice('Inserisci prima la tua email.',true);return;}
    action(()=>requestMagicLink(email),'Link inviato. Apri l’email più recente sullo stesso dispositivo.');
  });
  $('password-reset').addEventListener('click',()=>{
    const email=clean(new FormData(loginForm).get('email'));
    if(!email) {notice('Inserisci prima la tua email.',true);return;}
    action(()=>requestPasswordReset(email),'Email di recupero inviata. Apri il link e scegli una nuova password.');
  });
  const activation=$('activate'), invite=new URLSearchParams(location.hash.slice(1));
  window.addEventListener('hashchange',()=>{
    if(state && activation.hidden && ['#visir','#configurazione'].includes(location.hash)) render();
  });
  if(invite.has('access_token')) {
    history.replaceState(null,'',location.pathname+location.search+'#visir');
    const type=invite.get('type');
    action(async()=>{
      if(!['invite','recovery','signup','magiclink'].includes(type)) throw Error('Link di accesso non riconosciuto.');
      state=await openSession({access_token:invite.get('access_token'),refresh_token:invite.get('refresh_token'),expires_in:Number(invite.get('expires_in')||3600)});
      if(type==='invite'||type==='recovery') {loginForm.hidden=true;activation.hidden=false;} else render();
    });
  } else action(async()=>{state=await restoreSession();if(state) render();});
  activation.addEventListener('submit',e=>{
    e.preventDefault();
    action(async()=>{await setPassword(new FormData(activation).get('password'));activation.reset();activation.hidden=true;render();},'Accesso personale attivato.');
  });
  function purchases(parent,d) {
    const w=siteLabels(d.config?.labels);
    const edit=state.phase==='acquisti';
    const list=detail(parent,'Registro privato degli acquisti · '+d.purchases.length,edit);
    for (const p of d.purchases) {
      const buttons=[button('Correggi',()=>{editing=p.id;render();$('edit-purchase').scrollIntoView({block:'center'});},true)];
      if (edit) buttons.push(button('Rimuovi',()=>{
        if(confirm('Rimuovere questo acquisto dal registro?')) perform(x=>{x.purchases=x.purchases.filter(a=>a.id!==p.id);},'Acquisto rimosso.');
      },true));
      row(list,p.brand+' · '+p.product+' · '+displayName(d,p.buyer)+' · '+euros(p.price)+' · '+p.store,...buttons);
    }
    if(!edit && !editing) return;
    if(editing) list.open=true;
    const current=d.purchases.find(p=>p.id===editing);
    const grid=form(list,current?'Correggi acquisto':'Inserimento del Visir','Salva acquisto',v=>{
      perform(x=>{
        const p={id:current?.id??crypto.randomUUID(),brand:clean(v.brand),product:clean(v.product),store:clean(v.store),
          buyer:edit?registeredName(x,v.buyer):current.buyer,price:cents(v.price)};
        if(!p.brand||!p.product||!p.store||!p.buyer) throw Error('Compila tutti i campi.');
        if(x.purchases.some(a=>a.id!==p.id && key(a.brand)===key(p.brand) && key(a.product)===key(p.product))) throw Error('Prodotto già registrato.');
        x.purchases=current?x.purchases.map(a=>a.id===p.id?p:a):[...x.purchases,p];
      },'Acquisto salvato.');
    });
    grid.id='edit-purchase';
    for(const [name,title,max] of [['buyer',w.buyer,80],['brand',w.brand,100],['product',w.product,160],['store',w.store,140],['price',w.price+' (€)',9]]) {
      const f=field(grid,title,name);f.maxLength=max;
      if(name==='price') f.inputMode='decimal';
      if(current) f.value=name==='price'?(current.price/100).toFixed(2):name==='buyer'?displayName(d,current.buyer):current[name];
      if(name==='buyer'&&!edit) f.readOnly=true;
    }
    if(current) list.append(button('Annulla modifica',()=>{editing=null;render();},true));
  }
  function guests(parent,d) {
    const people=roster(d);
    const list=detail(parent,'Partecipanti · '+people.length);
    for (const name of people) {
      const purchased=d.purchases.some(p=>key(p.buyer)===key(name));
      const buttons=[];
      if(state.phase==='acquisti'&&!purchased) buttons.push(button('Rimuovi',()=>perform(x=>{
        x.guests=x.guests.filter(n=>key(n)!==key(name));
      },'Partecipante rimosso.'),true));
      row(list,displayName(d,name)+(purchased?'':' · multa 5,00 €'),...buttons);
    }
    if(state.phase!=='acquisti') return;
    const grid=form(list,'Partecipante senza acquisti','Aggiungi',v=>perform(x=>{
      const name=clean(v.name);
      if(!name||roster(x).some(n=>key(n)===key(registeredName(x,name)))) throw Error('Inserisci un nome nuovo.');
      x.guests.push(name);
    },'Partecipante aggiunto.'));
    field(grid,'Nome','name').maxLength=80;
  }
  function tasting(parent,d) {
    const w=siteLabels(d.config?.labels);
    const opt=roster(d).map(n=>[key(n),displayName(d,n)]);
    const section=detail(parent,'Schede e poteri riservati',true);
    if(!d.rounds.some(r=>r.id===selected)) selected=d.rounds.find(r=>!r.closed)?.id??d.rounds[0]?.id;
    const choices=d.rounds.map((r,i)=>{
      const p=d.purchases.find(item=>item.id===r.id);
      return [r.id,w.pizza+' '+roundLabel(d,i)+' · '+p.brand+' '+p.product+(r.closed?' · chiuso':'')];
    });
    const pick=field(section,'Turno di assaggio','round',choices);pick.value=selected;
    pick.onchange=()=>{selected=pick.value;render();};
    const round=d.rounds.find(r=>r.id===selected);if(!round) return;
    const ballots=d.ballots.filter(b=>b.round===selected);
    section.append(node('p','Schede registrate: '+ballots.length+' su '+opt.length+'.'));
    if(round.closed) {
      section.append(button('Riapri questo turno',()=>perform(x=>{x.rounds.find(r=>r.id===selected).closed=false;},'Turno riaperto.'),true));return;
    }
    const grid=form(section,'Scheda individuale','Salva scheda',v=>perform(x=>{
      const b={round:selected,person:v.person,abstain:v.mode==='skip'};
      if(!b.abstain) {
        if(![v.q,v.u].every(n=>/^(?:[0-9]|10)$/.test(n))) throw Error('Qualità e quantità devono essere interi da 0 a 10.');
        Object.assign(b,{quality:Number(v.q),quantity:Number(v.u),estimate:cents(v.price)});
      }
      x.ballots=x.ballots.filter(old=>old.round!==selected||old.person!==b.person);x.ballots.push(b);
    },'Scheda salvata.'));
    const person=field(grid,w.player,'person',opt),mode=field(grid,'Scheda','mode',[['vote',w.vote],['skip',w.abstention]]);
    const q=field(grid,w.quality+' (0–10)','q'),u=field(grid,w.quantity+' (0–10)','u'),estimate=field(grid,w.estimate+' (€)','price');
    for(const f of [q,u]) {f.type='number';f.min=0;f.max=10;f.step=1;}estimate.inputMode='decimal';
    const applyMode=()=>{for(const f of [q,u,estimate]) f.disabled=mode.value==='skip';};
    const prefill=()=>{
      const b=ballots.find(b=>b.person===person.value);
      mode.value=b?.abstain?'skip':'vote';q.value=b?.quality??'';u.value=b?.quantity??'';
      estimate.value=b?.estimate!=null?(b.estimate/100).toFixed(2):'';applyMode();
    };
    person.value=opt.find(([id])=>!ballots.some(b=>b.person===id))?.[0]??opt[0][0];
    person.onchange=prefill;mode.onchange=applyMode;prefill();
    const powers=form(section,'Dichiarazione di potere','Registra potere',v=>perform(x=>{
      const p={id:crypto.randomUUID(),round:selected,person:v.owner,type:v.type};
      if(v.type==='veto') Object.assign(p,{ally:v.ally,accepted:v.accept==='yes',target:v.target??''});
      x.powers.push(p);validatePowers(x);
    },'Potere registrato.'));
    const labels=names(d);
    const type=field(powers,'Potere','type',[['bonus',w.bonusType+' · '+labels.bonus],['veto',w.malusType+' · '+labels.malus]]);field(powers,w.proponent,'owner',opt);
    const ally=field(powers,w.ally,'ally',opt),accept=field(powers,'Accettazione','accept',[['yes','Accettato'],['no','Rifiutato']]),target=field(powers,w.target,'target',opt);
    function powerFields() {
      for(const f of [ally,accept,target]) {f.disabled=type.value!=='veto'||(f===target&&accept.value==='no');f.parentElement.hidden=f.disabled;}
    }
    type.onchange=powerFields;accept.onchange=powerFields;powerFields();
    for(const p of d.powers.filter(p=>p.round===selected)) {
      const name=id=>opt.find(([value])=>id===value)?.[1]??id;
      const description=p.type==='bonus'?labels.bonus+' · '+name(p.person):labels.malus+' · '+name(p.person)+' + '+name(p.ally)+(p.accepted?' → '+name(p.target):' · rifiutato');
      row(section,description,button('Revoca',()=>perform(x=>{x.powers=x.powers.filter(a=>a.id!==p.id);},'Dichiarazione revocata.'),true));
    }
    section.append(button('Chiudi il turno',()=>perform(x=>{validatePowers(x);validateRound(x,round);x.rounds.find(r=>r.id===selected).closed=true;},'Turno chiuso.')));
  }
  function configuration(parent,d) {
    const box=node('article');box.className='card';box.append(node('h3','Configurazione'));parent.append(box);
    const defaults=names(d), people=roster(d);
    const grid=form(box,'','Salva configurazione',v=>perform(x=>{
      const aliases=people.flatMap((n,i)=>{const label=clean(v['player'+i]);return label===n?[]:[{id:key(n),name:label}];});
      const codes=v.codes.split(/\r?\n/).map(clean);while(codes.length&&!codes.at(-1)) codes.pop();
      const labels=Object.fromEntries(Object.keys(defaults).map(k=>[k,clean(v[k])]));
      const custom={};
      for(const [id,fallback] of Object.entries(labelDefaults)) {
        const value=clean(v['label_'+id]);
        if(value && value!==fallback) custom[id]=value;
      }
      x.config={...x.config,names:labels,aliases,codes,labels:custom};validateConfig(x);
    },'Configurazione salvata.'));
    for (const [k,title] of [['vizier',"Nome dell'organizzatore"],['title','Titolo del Gran Visir'],['bonus','Nome del bonus quantità'],['malus','Nome del malus veto'],['spendingAward','Nome del premio per chi spende meno']]) {
      const f=field(grid,title,k); f.value=defaults[k];f.maxLength=100;
    }
    const label=node('label','Riferimenti pizza, uno per riga in ordine di assaggio'),codes=node('textarea');
    label.className='wide';codes.name='codes';codes.rows=5;codes.placeholder='A\nB\nC';
    const count=Math.max(3,d.purchases.length,d.config?.codes?.length??0);
    codes.value=Array.from({length:count},(_,i)=>roundLabel(d,i)).join('\n');
    label.append(codes,node('small','Una riga vuota usa la lettera automatica. Il legame tra riferimento e prodotto resta privato fino al finale.'));grid.append(label);
    if(people.length) {const h=node('h3','Nomi dei giocatori');h.className='wide';grid.append(h);}
    for (const [i,n] of people.entries()) {
      const f=field(grid,'Giocatore · '+n,'player'+i);f.value=displayName(d,n);f.maxLength=80;
    }
    for(const [group,entries] of Object.entries(labelGroups)) {
      const block=detail(grid,group);block.className='wide label-group';
      const fields=node('div');fields.className='fields';block.append(fields);
      for(const [id,fallback] of Object.entries(entries)) {
        const input=field(fields,fallback,'label_'+id);input.required=false;input.maxLength=100;
        input.value=d.config?.labels?.[id]??'';input.placeholder=fallback;
      }
    }
    if(state.phase==='acquisti') guests(box,d);
    const password=detail(parent,'Cambia password del Gran Visir');
    password.append(node('p',"La nuova password deve avere almeno 12 caratteri. Verrà usata soltanto per accedere all'area privata del sito."));
    const passwordForm=form(password,'','Aggiorna password',v=>action(async()=>{
      if(v.password.length<12) throw Error('Usa almeno 12 caratteri.');
      if(v.password!==v.passwordConfirmation) throw Error('Le due password non coincidono.');
      await setPassword(v.password);
    },'Password del Gran Visir aggiornata.'));
    const newPassword=field(passwordForm,'Nuova password','password');
    newPassword.type='password';newPassword.minLength=12;newPassword.autocomplete='new-password';
    const passwordConfirmation=field(passwordForm,'Ripeti la nuova password','passwordConfirmation');
    passwordConfirmation.type='password';passwordConfirmation.minLength=12;passwordConfirmation.autocomplete='new-password';
    const reset=detail(parent,'Reset della gara');
    reset.append(node('p','Tornerai agli acquisti aperti. Il reset cancella acquisti, giocatori, voti, poteri, classifiche e sorteggio. Nomi, etichette e riferimenti pizza configurati restano invariati.'));
    const resetForm=form(reset,'','Azzera e ricomincia',v=>action(async()=>{
      if(v.confirmation!=='RESET') throw Error('Scrivi RESET in maiuscolo per ricominciare.');
      await rpc('pizza_admin_reset',{expected:state.revision,confirmation:v.confirmation},true);
      editing=null;selected=null;await load();await refreshPublic();
    },'Gara azzerata. Gli acquisti sono di nuovo aperti.'));
    const confirmInput=field(resetForm,'Scrivi RESET per confermare','confirmation');
    confirmInput.pattern='RESET';confirmInput.autocomplete='off';confirmInput.spellcheck=false;
  }
  function render() {
    loginForm.hidden=Boolean(state);panel.hidden=!state;panel.replaceChildren();if(!state) return;
    const d=state.draft,toolbar=node('div');toolbar.className='toolbar';
    toolbar.append(node('strong',{acquisti:'Acquisti aperti',assaggi:'Degustazione alla cieca',finale:'Classifiche pubblicate'}[state.phase]),
      button('Aggiorna',()=>action(load,'Registro aggiornato.'),true),button('Esci',()=>action(async()=>{await logout();state=null;editing=null;selected=null;render();},'Sessione chiusa.'),true));
    const configPage=location.hash==='#configurazione';
    toolbar.prepend(button('Gestione gara',()=>{location.hash='visir';},configPage),
      button('Configurazione',()=>{location.hash='configurazione';},!configPage));
    panel.append(toolbar);
    if(configPage) {configuration(panel,d);return;}
    if(state.phase==='finale') {
      panel.append(node('p','Il pubblico ora vede le classifiche e i quattro scenari.'));
      const award=siteLabels(d.config?.labels).award;
      if(state.spada) panel.append(node('h3',award+' · '+displayName(d,state.spada.winner)),node('p',state.spada.count+' partecipanti · '+new Date(state.spada.recordedAt).toLocaleString('it-IT')));
      else panel.append(button('Estrai il '+award,()=>{
        if(confirm('Effettuare ora il sorteggio definitivo?')) action(async()=>{await rpc('pizza_draw',{expected:state.revision},true);await load();await refreshPublic();},'Sorteggio verbalizzato.');
      }));
      panel.append(button('Ritira le classifiche per correggerle',()=>{
        if(confirm('Ritirare le classifiche pubbliche fino alla nuova proclamazione?')) perform(()=>{},'Classifiche ritirate. Puoi riaprire i turni.','assaggi');
      },true)); return;
    }
    purchases(panel,d);guests(panel,d);
    if(state.phase==='acquisti') {
      panel.append(button('Chiudi gli acquisti e assegna i codici',()=>{
        if(!confirm('Chiudere gli acquisti, fissare i partecipanti e mescolare in segreto l’ordine degli assaggi?')) return;
        perform(x=>{if(!x.purchases.length) throw Error('Registra almeno una pizza.');x.rounds=shuffled(x.purchases.map(p=>({id:p.id,closed:false})));},'Acquisti chiusi. I codici sono nell’elenco dei turni.','assaggi');
      })); return;
    }
    tasting(panel,d);
    panel.append(button('Pubblica le classifiche',()=>{
      if(confirm('Proclamare i risultati e svelare identità e prezzi delle pizze?')) perform(()=>{},'Classifiche pubblicate.','finale');
    }));
  }
}
