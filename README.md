# The Not-So-Italian Frozen Pizza Championship

Il registro acquisti e le classifiche sono pubblici. L’area del Visir richiede l’account configurato nel database.

## Durante la gara

1. Condividi il sito. In **Acquisti** ciascuno controlla le pizze già registrate e inserisce nome, marca, formato, prezzo e negozio. Il pubblico vede l’elenco dei prodotti disponibili per il confronto.
2. In **Area del Visir → Configurazione** imposta nome e titolo dell’organizzatore, nomi dei poteri, giocatori e riferimenti per gli assaggi. Puoi registrare anche chi partecipa senza comprare. Le modifiche ai nomi conservano schede e punteggi. Due persone con lo stesso nome devono usare soprannomi diversi fin dal primo acquisto.
3. In **Gestione gara** correggi gli acquisti, poi chiudi il registro. Il sistema assegna i codici in ordine casuale e nasconde l’elenco dei prodotti. Per ogni turno registra una scheda o un’astensione per ogni giocatore, registra i poteri e chiudi il turno.
4. **Pubblica le classifiche** svela le pizze e i risultati. Tutti possono consultare i tre campionati e confrontare il risultato ufficiale con i tre scenari alternativi. Il sorteggio del Premio Spada viene registrato una sola volta. Per correggere i risultati ritirali, modifica le schede e proclamali di nuovo.

## Configurazione e reset

La [configurazione privata](https://bernabematteo.github.io/pizza-championship/#configurazione) permette al Visir di cambiare i nomi del sito, dei campionati, degli scenari, dei giocatori, dei poteri e dei riferimenti pizza. **Reset della gara** richiede la parola `RESET`. Rimuove dati di gioco, risultati, sorteggio e personalizzazioni, riaprendo gli acquisti. L’account del Visir e il regolamento restano disponibili.

## Regolamento

Il testo modificabile è [Official_Rulebook.tex](regolamento/Official_Rulebook.tex). Il pulsante **Modifica su GitHub** apre l’editor. Ogni salvataggio su `main` avvia la compilazione. Il sito mostra il PDF di quella stessa versione. I nomi impostati nella gara si applicano al sito. Le modifiche al testo del trattato si fanno nel sorgente.

## Collegamento a Supabase e GitHub Pages

In un progetto Supabase dedicato, esegui [event.sql](database/event.sql) una volta e poi [site-settings.sql](database/site-settings.sql). Crea e verifica il solo utente dell’organizzatore in **Authentication → Users** e disattiva le registrazioni pubbliche. Assegna il suo UUID esatto con il SQL Editor:

```sql
update pizza_private.event set owner_id = 'UUID-DELL-ORGANIZZATORE'::uuid where singleton;
```

In GitHub imposta le variabili Actions `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (chiave pubblicabile con prefisso `sb_publishable_`). Attiva **Pages → GitHub Actions** e avvia il workflow **Pubblica il campionato**. Il database conserva gli acquisti, le schede, le configurazioni e il verbale del sorteggio. Su GitHub vanno soltanto i sorgenti pubblici.

Per attivare l’accesso tramite invito, imposta l’indirizzo completo di Pages come **Site URL** in Supabase e invita il Visir da **Authentication → Users**. Assegna il suo UUID prima di aprire l’email. Il link personale consente di scegliere la password direttamente sul sito.

Per ritirare il sito a fine serata, disattiva Pages e metti in pausa il progetto Supabase. Chiudere gli acquisti dal pannello impedisce immediatamente ulteriori inserimenti anche tramite l’API.
