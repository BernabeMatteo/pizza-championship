// Only these display names are editable. Identifiers used for scoring stay stable.
export const labelGroups = {
  'Intestazione e sezioni': {
    institution:'Gran Cancelleria del Forno', kicker:'The Not-So-Italian', event:'Frozen Pizza', subtitle:'Championship',
    motto:'In Pizza We Trust. In Probability We Surrender.', adminLink:'Area del Visir', purchasesNav:'Acquisti',
    ranksNav:'Classifiche', rulesNav:'Regolamento', purchaseKicker:'Approvvigionamenti', registry:'Registro acquisti',
    newPurchase:'Registra la tua pizza', products:'Pizze già registrate', resultsKicker:'Albo dei risultati',
    rulesKicker:'Regolamento ufficiale', rulesTitle:'Costituzione della crosta', privateKicker:'Cancelleria riservata',
    loginTitle:'Accesso organizzatore'
  },
  'Campionati, scenari e premio': {
    championship:'Campionato', scenario:'Scenario', pizzas:'Pizze', estimators:'Stime del prezzo', spending:'Spesa',
    official:'Ufficiale', noMalus:'Senza malus', noBonus:'Senza bonus positivi', neither:'Senza bonus e malus',
    award:'Premio Spada', pos:'Pos.', place:'posto', points:'Punti', unranked:'N.C.'
  },
  'Acquisti, schede e poteri': {
    yourName:'Il tuo nome', buyer:'Acquirente', brand:'Marca', product:'Nome e formato', paid:'Prezzo pagato (€)',
    store:'Negozio', price:'Prezzo', pizza:'Pizza', player:'Partecipante', quality:'Qualità', quantity:'Quantità',
    estimate:'Stima', vote:'Voto', abstention:'Astensione', bonusType:'Bonus', malusType:'Malus',
    proponent:'Proponente', ally:'Alleato', target:'Bersaglio'
  }
};
export const labelDefaults=Object.assign({},...Object.values(labelGroups));
export const scenarioKeys=['official','noMalus','noBonus','neither'];
export function siteLabels(overrides) {
  return Object.fromEntries(Object.entries(labelDefaults).map(([id,fallback])=>{
    const value=overrides?.[id];
    return [id,typeof value==='string' && value.trim() ? value.trim() : fallback];
  }));
}
