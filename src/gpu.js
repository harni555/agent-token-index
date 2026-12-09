import { PERIODS, historyForOffer, priceChanges } from "./gpu-performance.js";
import { bindGpuHistory } from "./gpu-history.js";
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = n => Number.isFinite(n) ? `$${n.toFixed(2)}` : '—';
const dateFormatter = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const periodNames = ['1 month','3 months','1 year'];
const renderChange = ({baseline,change,reason}) => {
 if (!baseline) return `<td class="gpu-change is-missing" title="${esc(reason)}"><span aria-label="${esc(reason)}">—</span></td>`;
 const magnitude = Math.abs(change).toFixed(1);
 const sign = Number(magnitude) ? Math.sign(change) : 0;
 return `<td class="gpu-change ${sign>0?'is-up':sign<0?'is-down':'is-flat'}">${sign>0?'+':sign<0?'−':''}${magnitude}%</td>`;
};
const renderBaseline = ({baseline,reason,target}, i) => {
 if (!baseline) return `<div><dt>${periodNames[i]}</dt><dd>${esc(reason)}</dd></div>`;
 const date = dateFormatter.format(new Date(baseline.date));
 const href = /^https:\/\//.test(baseline.url||'') ? esc(baseline.url) : '';
 return `<div><dt>${periodNames[i]}</dt><dd title="Comparison target: ${esc(target)} UTC">${usd(baseline.price)} · ${href?`<a href="${href}" target="_blank" rel="noreferrer">${esc(date)}</a>`:esc(date)}</dd></div>`;
};
const renderOffer = (o, id) => {
 const changes = priceChanges(historyForOffer(history,o),o.provider.observed_at,o.price_usd_per_gpu_hour);
 const specs = [`${o.gpu_count}×`,o.memory_gb?`${o.memory_gb} GB`:'Memory not listed'].join(' · ');
 return `<tr class="gpu-offer">
  <th scope="row"><button class="gpu-model-toggle" type="button" aria-expanded="false" aria-controls="${id}">
   <span class="gpu-row-chevron" aria-hidden="true"></span><span><strong>${esc(o.gpu)}</strong><small>${esc(specs)}</small></span></button></th>
  <td class="gpu-rate">${usd(o.price_usd_per_gpu_hour)}</td>${changes.map(renderChange).join('')}
 </tr>
 <tr class="gpu-offer-details" id="${id}" hidden><td colspan="5"><dl>
  <div><dt>Instance price</dt><dd>${usd(o.price_usd_per_instance_hour)}/hr</dd></div>
  ${changes.map(renderBaseline).join('')}
  ${o.region?`<div><dt>Region</dt><dd>${esc(o.region)}</dd></div>`:''}
 </dl></td></tr>`;
};
const isCurrent = p => ['current','ok','fresh'].includes(p.status);
const renderProvider = (provider, offers, group) => {
 if (!offers.length) return '';
 const old = provider.observed_at&&(Date.now()-Date.parse(provider.observed_at)>8*864e5);
 const warning = !isCurrent(provider)||old;
 const observed = provider.observed_at?dateFormatter.format(new Date(provider.observed_at))+' UTC':'Not observed';
 const rentalTypes = [...new Set(offers.map(o=>o.pricing_type).filter(Boolean))];
 const title = `gpu-source-${group}`;
 return `<div class="gpu-table-group"><div class="gpu-table-meta">
  <p id="${title}"><a href="${esc(provider.url)}" target="_blank" rel="noreferrer">${esc(provider.name)}</a>
   ${rentalTypes.length===1?`<span>${esc(rentalTypes[0]==='on-demand'?'On demand':rentalTypes[0])}</span>`:''}
   <time datetime="${esc(provider.observed_at)}" title="${esc(stamp(provider.observed_at))}">Captured ${esc(observed)}</time>
   ${warning?`<span class="gpu-status warning">${isCurrent(provider)?'Stale observation':'Last available rates'}</span>`:''}
  </p><span class="gpu-table-count">${offers.length} configuration${offers.length===1?'':'s'}</span>
 </div><table class="gpu-model-table" aria-labelledby="${title}"><colgroup><col class="gpu-model-col"><col class="gpu-rate-col"><col span="3" class="gpu-period-col"></colgroup>
  <thead><tr><th scope="col">Model</th><th scope="col" class="gpu-number">Rate<small>$/GPU-hr</small></th>
  ${PERIODS.map((_,i)=>`<th scope="col" class="gpu-number" title="Price change vs. ${periodNames[i]} earlier">${periodNames[i]}</th>`).join('')}</tr></thead>
  <tbody>${offers.map((o,i)=>renderOffer(o,`gpu-baseline-${group}-${i}`)).join('')}</tbody>
 </table></div>`;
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

 root.innerHTML=`<div id="gpu-history"></div>
 <div class="gpu-toolbar"><div><h3>GPU models</h3><p>Posted rate and price change</p></div>
 <label>Filter <select id="gpu-filter" aria-label="Filter GPU models"><option value="all">All models</option>${gpus.map(g=>`<option ${choice===g?'selected':''}>${esc(g)}</option>`).join('')}</select></label></div>
 <div class="gpu-model-tables"></div>
 <details class="gpu-method"><summary>Sources, comparability & refresh policy</summary><p>Price changes compare the displayed capture with the same on-demand configuration 1, 3 and 12 calendar months earlier, in USD per GPU-hour. Expand any model to see its baseline dates, rate-card links and hourly instance price. The last verified price on or before the target is used only if it is within 35 days; otherwise the table shows —. No price is interpolated or borrowed from another configuration.</p><p>Instance-hour price = GPU-hour price × GPU count. Multi-GPU bundles are not single-GPU offers. This is a bounded provider sample, not a market-wide rental index. Serverless, spot, reserved and negotiated prices are not mixed into on-demand rates. Storage, network, tax and other charges may differ; consult each source before renting. Price does not establish utilization, demand or profitability.</p>${providers.map(p=>`<h4>${esc(p.name)}</h4>${(p.disclosures||[]).map(d=>`<p>${esc(d)}</p>`).join('')}${p.error?`<p>${esc(p.error)}</p>`:''}${p.last_attempt_at?`<p>Last collection attempt: ${esc(stamp(p.last_attempt_at))}</p>`:''}`).join('')}<p>Collection runs with the existing Monday 12:00 UTC refresh. Source failures retain the original observation date and label last-good rows; there is no invented history or interpolation. The price history separately labels older archived rate cards and our captures. Publication remains subject to the existing validated token-refresh workflow; check <a href="https://github.com/harni555/agent-token-index/actions">run history</a>. A collection timestamp is not a provider effective date.</p><a href="./data/gpu-prices.json" download>Download observed snapshot ↗</a></details>`;
 bindGpuHistory(history);
 const filter=root.querySelector('#gpu-filter');
 const tables = root.querySelector('.gpu-model-tables');
 const updateTables = () => {
  const visible=offers.filter(o=>choice==='all'||o.gpu===choice).sort((a,b)=>a.gpu.localeCompare(b.gpu)||a.gpu_count-b.gpu_count||a.memory_gb-b.memory_gb);
  tables.innerHTML=providers.map((p,i)=>renderProvider(p,visible.filter(o=>o.provider===p),i)).join('')||'<p class="gpu-notice">No validated public rates available.</p>';
 };
 filter.onchange=e=>{choice=e.target.value;updateTables();};
 tables.addEventListener('click',event=>{
  const button = event.target.closest('.gpu-model-toggle');
  if (!button) return;
  const row = document.getElementById(button.getAttribute('aria-controls'));
  const open = button.getAttribute('aria-expanded')==='true';
  row.hidden = open;
  button.setAttribute('aria-expanded',String(!open));
 });
 updateTables();
}
