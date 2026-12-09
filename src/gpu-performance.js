const DAY_MS = 86400000;
export const MAX_BASELINE_LAG_DAYS = 35;
export const PERIODS = [
 {label:'MoM',months:1},
 {label:'QoQ',months:3},
 {label:'YoY',months:12},
];

export function monthsBefore(date, months) {
 const d = new Date(`${date}T00:00:00Z`);
 if (!Number.isFinite(d.getTime())) return null;
 const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth()-months, 1));
 const endOfMonth = new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0));
 target.setUTCDate(Math.min(d.getUTCDate(),endOfMonth.getUTCDate()));
 return target.toISOString().slice(0,10);
}

export function historyForOffer(data, offer) {
 if (offer.provider?.id !== 'lambda' || offer.pricing_type !== 'on-demand') return [];
 const id = data?.aliases?.[offer.id] || offer.id;
 return data?.series?.find(s=>s.id===id)?.points || [];
}

export function priceChanges(points, currentDate, currentPrice) {
 const date = currentDate?.slice(0,10);
 const anchor = points.find(p=>p.kind==='captured' && p.date===date && p.price===currentPrice);
 return PERIODS.map(({label,months})=>{
  if (!anchor || !Number.isFinite(currentPrice) || currentPrice<=0) return {label,reason:'No verified current observation for this configuration.'};
  const target = monthsBefore(date,months);
  const cutoff = Date.parse(target);
  let baseline;
  for (const p of points) {
   const lag = (cutoff-Date.parse(p.date))/DAY_MS;
   if (!Number.isFinite(lag) || lag<0 || lag>MAX_BASELINE_LAG_DAYS ||
       !Number.isFinite(p.price) || p.price<=0 || (baseline && p.date<=baseline.date)) continue;
   if (!['archived','captured'].includes(p.kind)) continue;
   baseline=p;
  }
  if (!baseline) return {label,target,reason:`No verified price within 35 days on or before ${target}.`};
  return {label,target,baseline,change:100*(currentPrice/baseline.price-1)};
 });
}
