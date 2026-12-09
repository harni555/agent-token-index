import { PERIODS, historyForOffer, priceChanges } from "./gpu-performance.js";
import { bindGpuHistory } from "./gpu-history.js";
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = n => Number.isFinite(n) ? `$${n.toFixed(2)}` : '—';
const dateFormatter = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const renderChange = ({baseline,change,reason,target}) => {
 if (!baseline) return `<td class="gpu-change is-missing" title="${esc(reason)}"><span aria-label="${esc(reason)}">—</span></td>`;
 const magnitude = Math.abs(change).toFixed(1);
 const sign = Number(magnitude) ? Math.sign(change) : 0;
 const label = `${sign>0?'+':sign<0?'−':''}${magnitude}%`;
 const date = dateFormatter.format(new Date(baseline.date));
 const guide = `Baseline ${date}: ${usd(baseline.price)}/GPU-hour. Comparison target: ${target} UTC.`;
 const href = /^https:\/\//.test(baseline.url||'') ? esc(baseline.url) : '';
 return `<td class="gpu-change ${sign>0?'is-up':sign<0?'is-down':'is-flat'}" title="${esc(guide)}">
  <span>${label}</span><small>${href?`<a href="${href}" target="_blank" rel="noreferrer" aria-label="${esc(guide)}">${esc(date)}</a>`:esc(date)}</small></td>`;
};
const stamp = s => s ? `${s.replace('T',' ').replace(/\.\d+Z$/,'Z').replace('Z',' UTC')}` : 'Not observed';
let payload, history, choice = 'all';
export async function loadGpu(base) {
 history = await fetch(`${base}data/gpu-history.json`,{cache:'no-store'})
  .then(r=>r.ok?r.json():null)
  .then(d=>d?.schema_version===1?d:null)
  .catch(()=>null);
 try { const r=await fetch(`${base}data/gpu-prices.json`,{cache:'no-store'}); if(!r.ok)throw Error(); const d=await r.json();if(d.schema_version!==1||!Array.isArray(d.providers))throw Error();payload=d; } catch {payload=null;}
}
export function gpuPanel() {
 return `<section id="gpu" class="panel gpu-panel"><div class="panel-heading"><div><p class="eyebrow">THE COST OF COMPUTE / PUBLIC RATE CARDS</p><h2>GPU rental prices</h2></div><span class="pill">USD / GPU-hour</span></div><p class="gpu-intro">A supply-side companion to token activity. Posted rental rates are <strong>not transaction prices, available capacity, or cost per token</strong>. Hardware, configuration and rental terms matter.</p><div id="gpu-content"></div></section>`;
}
export function bindGpu() {
 const root=document.querySelector('#gpu-content'); if(!root)return;
 if(!payload){root.innerHTML='<p class="gpu-notice">GPU price snapshot unavailable. Token research remains unaffected.</p>';return;}
 const providers=payload.providers;
 const offers=providers.flatMap(p=>(p.offers||[]).map(o=>({...o,provider:p})));
 const gpus=[...new Set(offers.map(o=>o.gpu))].sort();
 if(!gpus.includes(choice))choice='all';
 const visible=offers.filter(o=>choice==='all'||o.gpu===choice).sort((a,b)=>a.gpu.localeCompare(b.gpu)||a.gpu_count-b.gpu_count);
 root.innerHTML=`<div id="gpu-history"></div><div class="gpu-providers">${providers.map(p=>{const old=p.observed_at&&(Date.now()-Date.parse(p.observed_at)>8*864e5);const label=p.status==='current'||p.status==='ok'||p.status==='fresh'?'Observed rate card':p.status==='stale'?'Last good · refresh failed':p.status==='license_required'?'License required':'Unavailable';return `<article><div><h3>${esc(p.name)}</h3><span class="gpu-status ${old||!['current','ok','fresh'].includes(p.status)?'warning':''}">${old?'Stale observation':label}</span></div><p>${p.offers?.length||0} configurations · <a href="${esc(p.url)}" target="_blank" rel="noreferrer">Official source ↗</a></p><small>Observed: ${esc(stamp(p.observed_at))}<br>Last attempt: ${esc(stamp(p.last_attempt_at))}</small>${p.error?`<p class="gpu-error">${esc(p.error)}</p>`:''}</article>`}).join('')}</div><div class="gpu-toolbar"><label>GPU model <select id="gpu-filter"><option value="all">All models</option>${gpus.map(g=>`<option ${choice===g?'selected':''}>${esc(g)}</option>`).join('')}</select></label><p>${visible.length} posted configurations · changes vs. 1, 3 and 12 months ago</p></div><div class="gpu-table-wrap"><table class="gpu-table"><thead><tr><th>Provider / GPU</th><th>Memory / GPU</th><th>GPUs / instance</th><th>USD / GPU-hour</th><th>USD / instance-hour</th>${PERIODS.map(p=>`<th scope="col" title="Change versus ${p.months} month${p.months===1?'':'s'} earlier">${p.label}</th>`).join('')}<th>Rental basis</th></tr></thead><tbody>${visible.map(o=>`<tr><td><strong>${esc(o.gpu)}</strong><small>${esc(o.provider.name)}</small></td><td>${o.memory_gb?esc(o.memory_gb)+' GB':'Not specified'}</td><td>${esc(o.gpu_count)}</td><td class="gpu-rate">${usd(o.price_usd_per_gpu_hour)}</td><td>${usd(o.price_usd_per_instance_hour)}</td>${priceChanges(historyForOffer(history,o),o.provider.observed_at,o.price_usd_per_gpu_hour).map(renderChange).join('')}<td>${esc(o.pricing_type)}<small>${esc(o.region||'Region not specified')}</small></td></tr>`).join('')||'<tr><td colspan="9">No validated public rates available.</td></tr>'}</tbody></table></div><details class="gpu-method"><summary>Sources, comparability & refresh policy</summary><p>MoM, QoQ and YoY compare the displayed capture with the same on-demand configuration 1, 3 and 12 calendar months earlier, in USD per GPU-hour. Each cell links to the actual baseline date. The last verified price on or before the target is used only if it is within 35 days; otherwise the cell is blank. No price is interpolated or borrowed from another configuration.</p><p>Instance-hour price = GPU-hour price × GPU count. Multi-GPU bundles are not single-GPU offers. This is a bounded provider sample, not a market-wide rental index. Serverless, spot, reserved and negotiated prices are not mixed into on-demand rates. Storage, network, tax and other charges may differ; consult each source before renting. Price does not establish utilization, demand or profitability.</p>${providers.map(p=>`<h4>${esc(p.name)}</h4>${(p.disclosures||[]).map(d=>`<p>${esc(d)}</p>`).join('')}`).join('')}<p>Collection runs with the existing Monday 12:00 UTC refresh. Source failures retain the original observation date and label last-good rows; there is no invented history or interpolation. The price history separately labels older archived rate cards and our captures. Publication remains subject to the existing validated token-refresh workflow; check <a href="https://github.com/harni555/agent-token-index/actions">run history</a>. A collection timestamp is not a provider effective date.</p><a href="./data/gpu-prices.json" download>Download observed snapshot ↗</a></details>`;
 bindGpuHistory(history);
 document.querySelector('#gpu-filter').onchange=e=>{choice=e.target.value;bindGpu();};
}
