import test from 'node:test';
import assert from 'node:assert/strict';
import { historyForOffer, monthsBefore, priceChanges } from '../src/gpu-performance.js';
const at = (date,price,kind='captured') => ({date,price,kind,url:'https://example.org/'});
test('subtracting calendar months clamps end-of-month and leap-day dates',()=>{
 assert.equal(monthsBefore('2026-03-31',1),'2026-02-28');
 assert.equal(monthsBefore('2024-02-29',12),'2023-02-28');
 assert.equal(monthsBefore('2026-01-10',3),'2025-10-10');
});
test('changes use latest eligible points only; later or stale observations stay excluded',()=>{
 const points=[at('2026-11-16',4.89),at('2026-12-08',4.89),at('2026-11-02',4.29),
  at('2026-08-01',3,'archived'),at('2026-09-11',4.29,'archived'),at('2026-08-30',4.29,'archived'),
  at('2025-10-30',2,'archived'),at('2025-12-09',2,'archived')];
 const [m,q,y]=priceChanges(points,'2026-12-08T01:42:33Z',4.89);
 assert.equal(m.target,'2026-11-08'); assert.equal(m.baseline.date,'2026-11-02');
 assert.equal(m.change.toFixed(1),'14.0');
 assert.equal(q.baseline.date,'2026-08-30');
 assert.equal(y.baseline,undefined);
});
test('no current capture, different SKU, or wrong rental type cannot produce a comparison',()=>{
 assert.ok(priceChanges([at('2026-11-02',4.29)],'2026-12-08',4.89).every(x=>x.reason));
 assert.ok(priceChanges([at('2026-12-08',4.88)],'2026-12-08',4.89).every(x=>x.reason));
 const series=[{id:'40gb-8x',points:[at('2026-12-08',2)]}];
 const data={series,aliases:{'old-40gb-8x':'40gb-8x'}};
 const offer={provider:{id:'lambda'},pricing_type:'on-demand',id:'old-40gb-8x'};
 assert.equal(historyForOffer(data,offer),series[0].points);
 assert.deepEqual(historyForOffer(data,{...offer,id:'80gb-8x'}),[]);
 assert.deepEqual(historyForOffer(data,{...offer,pricing_type:'reserved'}),[]);
});
