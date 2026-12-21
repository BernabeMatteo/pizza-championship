let config, session;
const sessionKey='pizza_admin_session_v1';
function rememberSession() {
  if (session?.refresh_token) localStorage.setItem(sessionKey,JSON.stringify(session));
}
function forgetSession() { localStorage.removeItem(sessionKey); }
async function settings() {
  if (config) return config;
  const res = await fetch('./config.json', {cache:'no-store'});
  const data = res.ok ? await res.json() : {};
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(data.url) || !/^sb_publishable_[\w-]+$/.test(data.key))
    throw Error('Il database condiviso deve ancora essere collegato.');
  config = data;
  return config;
}
async function call(path, body, token, method='POST') {
  const {url,key} = await settings();
  const headers = {apikey:key,'Content-Type':'application/json'};
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(url+path,{method,headers,body:JSON.stringify(body),cache:'no-store'});
  const raw = await res.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  if (!res.ok) {
    const error = Error(data?.msg || data?.message || data?.error_description || 'Servizio non disponibile. Riprova.');
    error.code = data?.code;
    throw error;
  }
  return data;
}
export async function login(email,password) {
  return openSession(await call('/auth/v1/token?grant_type=password',{email,password}));
}
export async function requestMagicLink(email) {
  const redirect = location.origin + location.pathname;
  await call('/auth/v1/otp?redirect_to='+encodeURIComponent(redirect),{email,create_user:false});
}
export async function requestPasswordReset(email) {
  const redirect = location.origin + location.pathname;
  await call('/auth/v1/recover?redirect_to='+encodeURIComponent(redirect),{email});
}
export async function openSession(credentials) {
  session = credentials;
  session.until = Date.now() + session.expires_in*1000;
  try {
    const state=await rpc('pizza_admin_read',{},true);
    rememberSession();
    return state;
  } catch (e) { await logout(); throw e; }
}
export async function restoreSession() {
  try {
    const saved=JSON.parse(localStorage.getItem(sessionKey));
    if(!saved?.refresh_token) return null;
    session=saved;
    return await rpc('pizza_admin_read',{},true);
  } catch {
    session=null;forgetSession();return null;
  }
}
export async function setPassword(password) {
  if (!session) throw Error('Apri l’invito personale ricevuto via email.');
  await call('/auth/v1/user',{password},session.access_token,'PUT');
}
export async function logout() {
  const token = session?.access_token;
  session = null;forgetSession();
  if (token) await call('/auth/v1/logout?scope=local',{},token).catch(() => {});
}
export async function rpc(name,body={},admin=false) {
  if (admin) {
    if (!session) throw Error('Accedi come organizzatore.');
    if (Date.now() > session.until - 60000) {
      session = await call('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token});
      session.until = Date.now()+session.expires_in*1000;
      rememberSession();
    }
  }
  return call('/rest/v1/rpc/'+name,body,admin ? session.access_token : null);
}
