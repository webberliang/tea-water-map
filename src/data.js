const waterData = {
  updatedAt: '2026.12.12',
  regions: {
    hs: {
      name: '大新竹',
      counties: {
        '新竹市': {
          districts: {
            '東區': { river: '頭前溪（示意）', reservoir: '寶山水庫（示意）', plant: '新竹第一淨水場（示意）', villages: ['中央里', '光明里'] },
            '北區': { river: '頭前溪（示意）', reservoir: '寶山水庫（示意）', plant: '新竹第一淨水場（示意）', villages: ['北門里', '中寮里'] },
            '香山區': { river: '頭前溪（示意）', reservoir: '寶山第二水庫（示意）', plant: '新竹第二淨水場（示意）', villages: ['香山里', '頂埔里'] }
          }
        },
        '新竹縣': {
          districts: {
            '竹北市': { river: '頭前溪（示意）', reservoir: '寶山第二水庫（示意）', plant: '新竹第二淨水場（示意）', villages: ['東平里', '中興里'] },
            '竹東鎮': { river: '上坪溪（示意）', reservoir: '寶山水庫（示意）', plant: '新竹第一淨水場（示意）', villages: ['東寧里', '上館里'] },
            '湖口鄉': { river: '頭前溪（示意）', reservoir: '寶山第二水庫（示意）', plant: '新竹第二淨水場（示意）', villages: ['仁勢村', '鳳凰村'] }
          }
        }
      },
      reservoirs: [
        { name: '寶山水庫', level: 76, capacity: '示意蓄水率' },
        { name: '寶山第二水庫', level: 68, capacity: '示意蓄水率' }
      ]
    },
    kh: {
      name: '高雄',
      counties: {
        '高雄市': {
          districts: {
            '前金區': { river: '高屏溪（示意）', reservoir: '澄清湖水庫（示意）', plant: '澄清湖淨水場（示意）', villages: ['長興里', '社東里'] },
            '左營區': { river: '高屏溪（示意）', reservoir: '澄清湖水庫（示意）', plant: '澄清湖淨水場（示意）', villages: ['新上里', '福山里'] },
            '鳳山區': { river: '高屏溪（示意）', reservoir: '澄清湖水庫（示意）', plant: '鳳山淨水場（示意）', villages: ['鳳東里', '文德里'] },
            '三民區': { river: '高屏溪（示意）', reservoir: '澄清湖水庫（示意）', plant: '澄清湖淨水場（示意）', villages: ['鼎泰里', '安吉里'] }
          }
        }
      },
      reservoirs: [
        { name: '澄清湖水庫', level: 81, capacity: '示意蓄水率' },
        { name: '南化水庫', level: 59, capacity: '示意蓄水率' }
      ]
    }
  },
  stories: [
    { title: '一條溪的旅程', text: '從山林集水區開始，沿著河川、淨水場，走進日常生活。此故事為介面示意。' },
    { title: '水庫如何調節供水？', text: '水庫蓄水與調度受到季節、降雨及用水需求影響。此內容為示意介紹。' }
  ],
  events: [
    { date: '12.12', title: '示範事件｜流域觀察日', text: '此為介面展示用的虛構事件，並非真實公告。' },
    { date: '12.08', title: '示範事件｜水資源小教室', text: '此為介面展示用的虛構活動，並非真實公告。' }
  ]
};

function getLocationTrace(regionKey, county, district, village) {
  const region = waterData.regions[regionKey];
  if (!region) return null;
  const countyData = region.counties[county];
  if (!countyData) return null;
  const location = countyData.districts[district];
  return location
    ? {
        river: location.river,
        reservoir: location.reservoir,
        plant: location.plant,
        county,
        district,
        region: region.name,
        ...(village ? { village } : {})
      }
    : null;
}

const api = { waterData, getLocationTrace };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') window.TeaWaterData = api;
