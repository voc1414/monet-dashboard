import { createRemoteJWKSet, jwtVerify } from 'jose';
const issuer = 'https://cloud.google.com/iap';
const defaultKeys = createRemoteJWKSet(new URL('https://www.gstatic.com/iap/verify/public_key-jwk'));
const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const common = {'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; base-uri 'none'; frame-ancestors 'none'",'referrer-policy':'no-referrer'};
const plain = (msg, status) => new Response(msg,{status,headers:{...common,'content-type':'text/plain; charset=utf-8'}});
const storeKey = /^[a-z][a-z0-9-]{0,23}$/;
export const buildReview = ({audience, roles, read, keys = defaultKeys}) => {
  if (!/^\/projects\/\d+\/locations\/[a-z0-9-]+\/services\/[a-z0-9-]+$/.test(audience)) throw new Error('invalid audience');
  const configured = new Map(roles);
  return async (req) => {
    const path = new URL(req.url).pathname;
    if (path !== '/review/nps' || req.method !== 'GET') return plain('Not found',404);
    const raw = req.headers.get('x-goog-iap-jwt-assertion');
    if (!raw || raw.length>8192) return plain('Authentication required',401);
    let subject;
    try {
      const {payload} = await jwtVerify(raw,keys,{issuer,audience,algorithms:['ES256'],requiredClaims:['sub','iat','exp'],maxTokenAge:'11m',clockTolerance:30});
      if (payload.exp<=payload.iat || payload.exp-payload.iat>660) return plain('Authentication required',401);
      subject=payload.sub;
    } catch {return plain('Authentication required',401);}
    const role = configured.get(subject);
    if (!role || (role!=='admin' && !(role.startsWith('store:') && storeKey.test(role.slice(6))))) return plain('Forbidden',403);
    try {
      const rows = await read();
      if (!Array.isArray(rows) || rows.length>50 || rows.length!==new Set(rows.map(r=>r.code)).size ||
          rows.some(r=>!storeKey.test(r.code) || typeof r.label!=='string' || r.label.length>60 || !Number.isSafeInteger(r.responses) || r.responses<1 || r.responses>50000 || !Number.isSafeInteger(r.balance) || Math.abs(r.balance)>r.responses)) return plain('Source unavailable',503);
      const visible = role==='admin'?rows:rows.filter(r=>r.code===role.slice(6));
      const count = visible.reduce((n,r)=>n+r.responses,0), sums=visible.reduce((n,r)=>n+r.balance,0);
      const body = visible.map(r=>'<tr><th scope="row">'+escapeHtml(r.label)+'</th><td>'+r.responses+'</td><td>'+Math.round(100*r.balance/r.responses)+'</td></tr>').join('');
      return new Response('<!doctype html><html lang="ja"><meta charset="utf-8"><title>NPS 非公開検証</title><main><h1>NPS 非公開検証</h1><p data-count="'+count+'">回答 '+count+'件</p><p data-nps="'+(count?Math.round(100*sums/count):'')+'">NPS '+(count?Math.round(100*sums/count):'未取得')+'</p><table><thead><tr><th>店舗</th><th>回答</th><th>NPS</th></tr></thead><tbody>'+body+'</tbody></table></main></html>',{headers:{...common,'content-type':'text/html; charset=utf-8'}});
    } catch {return plain('Source unavailable',503);}
  };
};
