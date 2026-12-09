const W = 800, H = 263, left = 65, right = 778, top = 22, bottom = 224;
const day = 86400000;
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateLabel = d => new Date(d).toLocaleDateString('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const money = value => '$' + value.toFixed(2);
const source = url => /^https:\/\//.test(url || '') ? esc(url) : '#gpu';
let family = 'H100', range = 'all', bundle = false;
const ALL = 'all';
const comparisonColors = [
 '#7eb3ff','#f8bc73','#6ce4bb','#ff879a','#c5a7ff','#d6e97a',
 '#ffabdd','#71d9ef','#ff8f67','#b9c9dd','#edce6b',
 '#a2b4ff','#6bf4df','#ffa7ae','#b7ddfa','#ddaa77',
 '#d1f195','#f9a2f4','#91bc8d','#fbd4b6','#e2d9ff','#b6af73',
];

export function selectGpuSeries(series, family, includeBundles) {
 const withData = series.filter(s=>s.points.length);
 if (family !== ALL) {
  const matches = withData.filter(s=>s.family===family);
  const minSize = Math.min(...matches.map(s=>s.gpu_count));
  return matches.filter(s=>includeBundles || s.gpu_count===minSize);
 }
 const minSizes = new Map();
 for (const s of withData) minSizes.set(s.family, Math.min(minSizes.get(s.family)??Infinity,s.gpu_count));
 const selected = withData.filter(s=>includeBundles || s.gpu_count===minSizes.get(s.family));
 return selected.map((s,i)=>({...s, label:`${s.family} · ${s.label}`, color:comparisonColors[i%comparisonColors.length]}));
}

const marker = (p, x, y, color) => `<circle cx="${x}" cy="${y}" r="${p.kind==='archived'?4:4.4}" fill="${p.kind==='archived'?'#101b27':color}" stroke="${color}" stroke-width="1.8"><title>${esc(dateLabel(p.date))} · ${money(p.price)} · ${p.kind==='archived'?'Archive':'Our capture'}</title></circle>`;

export function bindGpuHistory(data) {
 const root = document.querySelector('#gpu-history');
 if (!root || !data?.series?.length) return;
 const families = [...new Set(data.series.filter(s=>s.points.length).map(s=>s.family))];
 if (!families.length) return;
 if (family!==ALL && !families.includes(family)) family = families[0];
 const allMode = family===ALL;
 const visible = selectGpuSeries(data.series, family, bundle);
 const hasBundles = selectGpuSeries(data.series,family,true).length>selectGpuSeries(data.series,family,false).length;
 const end = Math.max(...visible.flatMap(s=>s.points.map(p=>Date.parse(p.date))));
 const cutoff = end - 365*day;
 const lines = visible.map(s=>({...s, points:s.points.filter(p=>range==='all'||Date.parse(p.date)>=cutoff)})).filter(s=>s.points.length);
 if (!lines.length) { root.innerHTML = '<p>Not enough verified price observations.</p>'; return; }
 const start = range==='1y' ? cutoff : Math.min(...lines.flatMap(s=>s.points.map(p=>Date.parse(p.date))));
 const x = d => left + (Date.parse(d)-start)/Math.max(end-start,day)*(right-left);
 const ymax = Math.max(2,Math.ceil(Math.max(...lines.flatMap(s=>s.points.map(p=>p.price)))/2)*2);
 const y = v => bottom-(bottom-top)*v/ymax;
 const years = [0,1,2,3,4].map(i=>new Date(start+(end-start)*i/4).toISOString().slice(0,10));
 const effective = data.event.effective;
 const stroke = (s,a,b) => {
  const dash = a.kind==='archived'||b.kind==='archived'?' stroke-dasharray="4 4"':'';
  const route = b.date===effective && a.price!==b.price
    ? `M ${x(a.date)} ${y(a.price)} H ${x(effective)} V ${y(b.price)}`
    : `M ${x(a.date)} ${y(a.price)} L ${x(b.date)} ${y(b.price)}`;
  return `<path d="${route}" fill="none" stroke="${s.color}" stroke-width="2"${dash}/>`;
 };
 const chart = `<svg class="gpu-history-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Lambda ${allMode?'all GPUs':esc(family)} posted US dollar price per GPU-hour over time">
  ${[0,1,2,3,4].map(i=>{const v=ymax*i/4;return `<line x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}" stroke="#293748"/><text x="${left-10}" y="${y(v)+5}" text-anchor="end">${'$'+Number(v.toFixed(2))}</text>`;}).join('')}
  ${years.map((d,i)=>`<text x="${x(d)}" y="249" text-anchor="${i===0?'start':i===4?'end':'middle'}">${new Date(d).toLocaleDateString('en-US',{month:'short',year:'2-digit',timeZone:'UTC'})}</text>`).join('')}
  ${Date.parse(effective)>=start&&Date.parse(effective)<=end?`<line x1="${x(effective)}" x2="${x(effective)}" y1="${top}" y2="${bottom}" stroke="#f8bc73" stroke-dasharray="4 5"><title>Nov 16, 2026: new rates took effect</title></line>`:''}
  ${lines.map(s=>s.points.map((p,i,ps)=>i>0&&(Date.parse(p.date)-Date.parse(ps[i-1].date))<=49*day?
   stroke(s,ps[i-1],p):'').join('')).join('')}
  ${lines.map(s=>s.points.map(p=>marker(p,x(p.date),y(p.price),s.color)).join('')).join('')}</svg>`;
 root.innerHTML = `<div class="gpu-history-head"><div><p class="eyebrow">LAMBDA · ON DEMAND</p><h3>Price history</h3></div><div class="gpu-history-controls">
 <label for="gpu-family">GPU <select id="gpu-family"><option value="all" ${allMode?'selected':''}>All GPUs</option>${families.map(g=>`<option ${g===family?'selected':''}>${esc(g)}</option>`).join('')}</select></label>
 ${hasBundles?`<label class="gpu-history-bundle"><input id="gpu-bundle" type="checkbox" ${bundle?'checked':''}/> ${allMode?'Show every configuration':'Compare bundles'}</label>`:''}
 <div class="gpu-history-range" aria-label="Time range">${[['1y','1Y'],['all','All']].map(([v,t])=>`<button type="button" data-range="${v}" aria-pressed="${v===range}">${t}</button>`).join('')}</div></div></div>
 ${allMode?`<p class="gpu-history-comparison">${lines.length} configurations · ${bundle?'all captured instance sizes':'smallest tracked instance for each GPU'}</p>`:''}
 <div class="gpu-history-legend">${lines.map(s=>`<span><i style="--series:${s.color}"></i>${esc(s.label)} <strong>${money(s.points.at(-1).price)}</strong></span>`).join('')}</div>
 ${chart}
 <div class="gpu-history-foot"><span>○ Archived rate &nbsp; ● Our captures</span><a href="${source(data.event.url)}" target="_blank" rel="noreferrer">Nov. 2026: posted Nov. 9 · effective Nov. 16 UTC ↗</a></div>
 <details class="gpu-history-sources"><summary>Observations &amp; sources</summary><p>Some models have a longer archive than others. Older points use dated Lambda rate cards and launch announcements; newer points come from the weekly capture. Points are observations of posted prices, not booked rentals. Long gaps are left blank. The Nov. 9 capture was an advance notice and is not counted as an in-force price.</p><div class="gpu-table-wrap"><table class="gpu-table"><thead><tr><th>Date (UTC)</th><th>Configuration</th><th>USD / GPU-hour</th><th>Source</th></tr></thead><tbody>
 ${lines.flatMap(s=>s.points.map(p=>({...p,label:s.label}))).sort((a,b)=>b.date.localeCompare(a.date)).map(p=>`<tr><td>${esc(dateLabel(p.date))}</td><td>${esc(p.label)}</td><td>${money(p.price)}</td><td><a href="${source(p.url)}" target="_blank" rel="noreferrer">${p.kind==='archived'?'Archive':'Our capture'} ↗</a></td></tr>`).join('')}</tbody></table></div></details>`;
 const redraw = id=>{bindGpuHistory(data);root.querySelector(id)?.focus();};
 root.querySelector('#gpu-family').onchange=e=>{family=e.target.value;redraw('#gpu-family');};
 root.querySelector('#gpu-bundle')?.addEventListener('change',e=>{bundle=e.target.checked;redraw('#gpu-bundle');});
 root.querySelectorAll('[data-range]').forEach(b=>{b.onclick=()=>{range=b.dataset.range;redraw(`[data-range="${range}"]`);};});
}
