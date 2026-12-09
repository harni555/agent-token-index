import test from 'node:test';
import assert from 'node:assert/strict';
import { selectGpuSeries } from '../src/gpu-history.js';
const setup = (family, gpu_count, label, points=[{price:1}]) => ({family,gpu_count,label,points,color:'#abc'});
const data = [
 setup('H100',1,'1× PCIe'),setup('H100',1,'1× SXM'),setup('H100',8,'8× SXM'),
 setup('B200',1,'1× SXM'),setup('B200',4,'4× SXM'),setup('V100',8,'8× Tesla'),
 setup('Not captured',1,'Unavailable',[]),
];
test('all GPUs includes each family, retains same-size variants, and includes bundle-only V100', () => {
 const selected=selectGpuSeries(data,'all',false);
 assert.deepEqual(selected.map(s=>s.label),['H100 · 1× PCIe','H100 · 1× SXM','B200 · 1× SXM','V100 · 8× Tesla']);
 assert.equal(new Set(selected.map(s=>s.color)).size,4);
});
test('all configuration option includes larger sizes without changing per-model defaults', () => {
 assert.equal(selectGpuSeries(data,'all',true).length,6);
 assert.deepEqual(selectGpuSeries(data,'H100',false).map(s=>s.label),['1× PCIe','1× SXM']);
 assert.equal(selectGpuSeries(data,'H100',true).length,3);
});
