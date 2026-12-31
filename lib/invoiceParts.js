const cents = (n) => Math.max(0, Math.round((Number.isFinite(n) ? n : 0) * 100 + 1e-9));
const money = (c) => Math.max(0, c) / 100;
const roundRatio = (x) => Math.max(0, Math.round(x + 1e-9));
const numeric = (v) => typeof v === 'number' && Number.isFinite(v);
const quantityOf = (it) => numeric(it?.alteredQty) ? Math.max(0, it.alteredQty) : numeric(it?.quantity) && it.quantity !== 0 ? Math.max(0, it.quantity) : 1;
const priceOf = (it) => numeric(it?.pricePerUnit) && it.pricePerUnit >= 0 ? it.pricePerUnit : 0;
const taxOf = (it) => numeric(it?.taxPercent) && it.taxPercent >= 0 ? it.taxPercent : 0;
const text = (v) => typeof v === 'string' ? v : '';
const itemsOf = (o) => Array.isArray(o?.items) ? o.items : [];
const invoicesOf = (xs) => Array.isArray(xs) ? xs : [];
const partsOf = (inv) => Array.isArray(inv?.parts) ? inv.parts.filter(x => x && typeof x === 'object') : [];
const sameRate = (part, line) => part.pricePerUnit === line.pricePerUnit && part.taxPercent === line.taxPercent;

export function shareOut(total, weights) {
  const ws = Array.isArray(weights) ? weights.map(w => numeric(w) && w > 0 ? w : 0) : [];
  const out = ws.map(() => 0);
  const sum = ws.reduce((a, b) => a + b, 0);
  const t = numeric(total) && total > 0 ? Math.floor(total) : 0;
  if (!sum || !t) return out;
  const rem = [];
  let used = 0;
  ws.forEach((w, i) => { if (!w) return; const exact = t * w / sum; out[i] = Math.floor(exact); used += out[i]; rem.push([exact - out[i], i]); });
  rem.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; i < t - used; i++) out[rem[i][1]]++;
  return out;
}

function baseLines(order) {
  const seen = new Set();
  return itemsOf(order).flatMap((it, at) => {
    if (!it || typeof it !== 'object' || Array.isArray(it)) return [];
    let id = typeof it.id === 'string' ? it.id : '';
    if (!id || seen.has(id)) id = `#${at + 1}`;
    seen.add(id);
    const qty = quantityOf(it), pricePerUnit = priceOf(it), taxPercent = taxOf(it);
    return [{ at, lineId: id, description: text(it.description), unit: text(it.unit), qty, pricePerUnit, taxPercent,
      rawNet: qty * pricePerUnit, rawTax: qty * pricePerUnit * taxPercent / 100 }];
  });
}
function figures(order) {
  const lines = baseLines(order);
  const netC = cents(lines.reduce((s, l) => s + l.rawNet, 0));
  const grossC = cents(lines.reduce((s, l) => s + l.rawNet + l.rawTax, 0));
  const vatC = Math.max(0, grossC - netC);
  const lineNet = shareOut(netC, lines.map(l => l.rawNet));
  const lineVat = shareOut(vatC, lines.map(l => l.rawTax));
  const whtC = cents(lines.reduce((s, l) => s + cents(l.rawNet) / 10000, 0));
  const lineWht = shareOut(whtC, lines.map(l => l.rawNet));
  lines.forEach((l, i) => Object.assign(l, { netC: lineNet[i], vatC: lineVat[i], whtC: lineWht[i] }));
  return { currency: order?.currency || 'L.E.', netC, vatC, grossC: netC + vatC, whtC, lines };
}
export function orderFigures(order) {
  const f = figures(order);
  return { currency: f.currency, net: money(f.netC), vat: money(f.vatC), gross: money(f.grossC), wht: money(f.whtC),
    lines: f.lines.map(l => ({ at: l.at, lineId: l.lineId, description: l.description, unit: l.unit, qty: l.qty, pricePerUnit: l.pricePerUnit, taxPercent: l.taxPercent, net: money(l.netC), vat: money(l.vatC), wht: money(l.whtC) })) };
}
function aggregate(lines, invoices) {
  const by = new Map(lines.map(l => [l.lineId, { qty: 0, net: 0, vat: 0, wht: 0, matchingQty: 0, matchingNet: 0, matchingVat: 0, matchingWht: 0 }]));
  for (const inv of invoicesOf(invoices)) for (const p of partsOf(inv)) {
    const a = by.get(p.lineId); if (!a) continue;
    const q = numeric(p.qty) && p.qty > 0 ? p.qty : 0;
    a.qty += q;
    a.net += cents(numeric(p.net) ? p.net : q * (numeric(p.pricePerUnit) ? p.pricePerUnit : 0));
    a.vat += cents(numeric(p.vat) ? p.vat : q * (numeric(p.pricePerUnit) ? p.pricePerUnit : 0) * (numeric(p.taxPercent) ? p.taxPercent : 0) / 100);
    a.wht += cents(numeric(p.wht) ? p.wht : q * (numeric(p.pricePerUnit) ? p.pricePerUnit : 0) / 100);
    const l = lines.find(x => x.lineId === p.lineId);
    if (l && sameRate(p, l)) {
      a.matchingQty += q;
      a.matchingNet += cents(numeric(p.net) ? p.net : q * l.pricePerUnit);
      a.matchingVat += cents(numeric(p.vat) ? p.vat : q * l.pricePerUnit * l.taxPercent / 100);
      a.matchingWht += cents(numeric(p.wht) ? p.wht : q * l.pricePerUnit / 100);
    }
  }
  return by;
}
export function lineState(order, invoices) {
  const f = figures(order), sums = aggregate(f.lines, invoices);
  return { currency: f.currency, net: money(f.netC), vat: money(f.vatC), gross: money(f.grossC), wht: money(f.whtC),
    lines: f.lines.map(l => { const a = sums.get(l.lineId); const invoiced = a.qty; return { at:l.at,lineId:l.lineId,description:l.description,unit:l.unit,qty:l.qty,pricePerUnit:l.pricePerUnit,taxPercent:l.taxPercent,net:money(l.netC),vat:money(l.vatC),wht:money(l.whtC),invoiced,open:Math.max(0,l.qty-invoiced) }; }) };
}
function targetCents(lines, sums, field, weight) {
  const total = lines.reduce((s,l)=>s+l[field],0), off=[];
  for (const l of lines) {
    const a=sums.get(l.lineId); if (l.qty > 0 && a.qty === a.matchingQty && a.matchingQty >= l.qty) {
      const diff=a[field==='netC'?'matchingNet':field==='vatC'?'matchingVat':'matchingWht']-l[field];
      if (Math.abs(diff) <= lines.length + 1) off.push(diff);
    }
  }
  const adjustment=off.reduce((s,x)=>s+x,0);
  const open=lines.map((l,i)=>({l,i,a:sums.get(l.lineId)})).filter(x=>x.l.qty>x.a.qty && (weight(x.l)>0));
  open.sort((x,y)=>weight(y.l)-weight(x.l)||x.i-y.i);
  const aims=new Map(); let remaining=adjustment;
  for(const x of open){ const target=Math.max(x.a[field==='netC'?'matchingNet':field==='vatC'?'matchingVat':'matchingWht'], x.l[field]-remaining); aims.set(x.l.lineId,target); remaining-=x.l[field]-target; }
  for(const l of lines) if(!aims.has(l.lineId)) aims.set(l.lineId,l[field]);
  return aims;
}
export function quote(order, invoices, ask) {
  const f=figures(order), sums=aggregate(f.lines,invoices);
  const requested = ask == null || (Array.isArray(ask)&&ask.length===0) ? f.lines.filter(l=>l.qty-sums.get(l.lineId).qty>0).map(l=>({lineId:l.lineId,qty:l.qty-sums.get(l.lineId).qty})) : ask;
  if(!Array.isArray(requested)) return {ok:false,code:'not-a-list'};
  const wanted=new Map();
  for(const x of requested){
    if(!x||typeof x!=='object'||Array.isArray(x)||!f.lines.some(l=>l.lineId===x.lineId)) return {ok:false,code:'unknown-line',lineId:x?.lineId};
    if(wanted.has(x.lineId)) return {ok:false,code:'twice',lineId:x.lineId};
    if(!(typeof x.qty==='number'&&Number.isFinite(x.qty)&&x.qty>=0) && !(typeof x.qty==='string'&&/^\d+(?:\.\d+)?$/.test(x.qty))) return {ok:false,code:'not-a-quantity',lineId:x.lineId};
    const q=Number(x.qty), line=f.lines.find(l=>l.lineId===x.lineId), open=Math.max(0,line.qty-sums.get(line.lineId).qty);
    if(q>open+1e-9) return {ok:false,code:'too-many',lineId:x.lineId,asked:q,open};
    if(!Number.isInteger(q)&&Math.abs(q-open)>1e-9) return {ok:false,code:'not-whole',lineId:x.lineId};
    wanted.set(x.lineId,q);
  }
  const aims={ netC:targetCents(f.lines,sums,'netC',l=>l.rawNet), vatC:targetCents(f.lines,sums,'vatC',l=>l.rawTax), whtC:targetCents(f.lines,sums,'whtC',l=>l.rawNet) };
  const parts=[];
  for(const l of f.lines){ const q=wanted.get(l.lineId)||0; if(!q)continue; const a=sums.get(l.lineId), finishing=q>=l.qty-a.qty-1e-9;
    const calc={netC:cents(q*l.pricePerUnit),vatC:cents(q*l.pricePerUnit*l.taxPercent/100),whtC:cents(q*l.pricePerUnit/100)};
    const out={};
    const mismatched = a.qty > a.matchingQty;
    for(const k of ['netC','vatC','whtC']) { const prior=a.matchingQty===a.qty?a[k==='netC'?'matchingNet':k==='vatC'?'matchingVat':'matchingWht']:0; const target=aims[k].get(l.lineId); out[k]=mismatched ? calc[k] : Math.max(0,Math.min(target-prior,finishing?target-prior:calc[k])); }
    parts.push({lineId:l.lineId,description:l.description,unit:l.unit,qty:q,pricePerUnit:l.pricePerUnit,taxPercent:l.taxPercent,net:money(out.netC),vat:money(out.vatC),wht:money(out.whtC)});
  }
  const netC=parts.reduce((s,p)=>s+cents(p.net),0),vatC=parts.reduce((s,p)=>s+cents(p.vat),0),whtC=parts.reduce((s,p)=>s+cents(p.wht),0);
  if(!netC&&!vatC&&!whtC)return {ok:false,code:'nothing'};
  return {ok:true,parts,net:money(netC),vat:money(vatC),amount:money(netC+vatC),wht:money(whtC)};
}
export function allInvoiced(order,invoices){ const f=figures(order),s=aggregate(f.lines,invoices);return invoicesOf(invoices).some(inv=>partsOf(inv).length>0)&&f.lines.every(l=>l.pricePerUnit===0||s.get(l.lineId).qty>=l.qty); }
