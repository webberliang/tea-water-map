const test = require('node:test');
const assert = require('node:assert/strict');
const { waterData, getLocationTrace } = require('../src/data.js');

test('returns a complete illustrative source path for a known location', () => {
  assert.deepEqual(getLocationTrace('hs', '新竹市', '東區'), {
    river: '頭前溪（示意）',
    reservoir: '寶山水庫（示意）',
    plant: '新竹第一淨水場（示意）',
    county: '新竹市',
    district: '東區',
    region: '大新竹'
  });
});

test('supports Kaohsiung and rejects unknown selections without fabricating a path', () => {
  assert.equal(getLocationTrace('kh', '高雄市', '鳳山區').plant, '鳳山淨水場（示意）');
  assert.equal(getLocationTrace('kh', '高雄市', '鳳山區', '文德里').village, '文德里');
  assert.equal(getLocationTrace('hs', '不存在的縣市', '東區'), null);
  assert.equal(getLocationTrace('unknown', '高雄市', '鳳山區'), null);
});

test('all selectable districts provide a path and optional village choices', () => {
  for (const [regionKey, region] of Object.entries(waterData.regions)) {
    for (const [county, details] of Object.entries(region.counties)) {
      for (const district of Object.keys(details.districts)) {
        const source = getLocationTrace(regionKey, county, district);
        assert.ok(source.river && source.reservoir && source.plant, `${regionKey}/${county}/${district}`);
        assert.ok(details.districts[district].villages.length > 0, `${regionKey}/${county}/${district} villages`);
      }
    }
  }
});
