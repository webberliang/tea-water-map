(function () {
  const { waterData, getLocationTrace } = window.TeaWaterData;
  const panel = document.querySelector('#detail-panel');
  const map = document.querySelector('#map-stage');
  const liveRegion = document.querySelector('#announcer');
  let regionKey = 'hs';
  let selectedTab = 'my-water';
  let paused = false;
  let legendVisible = true;
  let layered = false;
  const layerVisibility = { rivers: true, reservoirs: true, plants: true };

  const tabNames = {
    'my-water': '我家的水',
    reservoirs: '水庫水情',
    layers: '圖層',
    stories: '延伸故事',
    events: '事件簿',
    help: '說明'
  };

  function updateTrace() {
    const countySelect = document.querySelector('#county-select');
    const districtSelect = document.querySelector('#district-select');
    const villageSelect = document.querySelector('#village-select');
    if (!countySelect || !districtSelect || !villageSelect) return;
    const item = getLocationTrace(regionKey, countySelect.value, districtSelect.value, villageSelect.value);
    if (!item) return;

    document.querySelector('#selected-address').textContent = `${item.county} ${item.district}${item.village ? `・${item.village}` : ''}`;
    const steps = [item.river, item.reservoir, item.plant, '你家'];
    const list = document.querySelector('#trace-steps');
    list.replaceChildren(...steps.map((step, index) => {
      const li = document.createElement('li');
      li.className = 'trace-step';
      const number = document.createElement('span');
      number.className = 'trace-index';
      number.textContent = `0${index + 1}`;
      const label = document.createElement('span');
      label.textContent = step;
      li.append(number, label);
      return li;
    }));
    liveRegion.textContent = `已選擇${item.county}${item.district}，示意水源路徑已更新`;
  }

  function fillDistricts() {
    const countySelect = document.querySelector('#county-select');
    const districtSelect = document.querySelector('#district-select');
    if (!countySelect || !districtSelect) return;
    const districts = Object.keys(waterData.regions[regionKey].counties[countySelect.value].districts);
    districtSelect.replaceChildren(...districts.map((district) => new Option(district, district)));
    fillVillages();
  }

  function fillVillages() {
    const countySelect = document.querySelector('#county-select');
    const districtSelect = document.querySelector('#district-select');
    const villageSelect = document.querySelector('#village-select');
    if (!countySelect || !districtSelect || !villageSelect) return;
    const location = waterData.regions[regionKey].counties[countySelect.value].districts[districtSelect.value];
    villageSelect.replaceChildren(new Option('選填村里', ''));
    villageSelect.append(...location.villages.map((village) => new Option(village, village)));
    updateTrace();
  }

  function fillCounties(preferredCounty) {
    const countySelect = document.querySelector('#county-select');
    if (!countySelect) return;
    const counties = Object.keys(waterData.regions[regionKey].counties);
    countySelect.replaceChildren(...counties.map((county) => new Option(county, county)));
    countySelect.value = counties.includes(preferredCounty) ? preferredCounty : counties[0];
    fillDistricts();
  }

  function showPanel(tab) {
    selectedTab = tab;
    document.querySelectorAll('.bottom-nav [data-tab]').forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-current', active ? 'page' : 'false');
    });
    document.querySelector('#panel-heading').textContent = tabNames[tab];

    if (tab === 'my-water') {
      panel.innerHTML = '<div class="location-controls"><label for="county-select">縣市</label><label for="district-select">鄉鎮市區</label><select id="county-select" aria-label="選擇縣市"></select><select id="district-select" aria-label="選擇鄉鎮市區"></select><label class="village-label" for="village-select">村里（選填）</label><select id="village-select" aria-label="選擇村里"><option value="">選填村里</option></select><p class="hint">選擇居住區域，看看示意水源路徑。</p></div><div class="trace-heading"><span>水源追溯</span><span class="demo-chip">示範路徑</span></div><ol id="trace-steps" class="trace-list"></ol><p class="panel-footnote">此路徑為示意資料，非官方供水區資訊。</p>';
      fillCounties(regionKey === 'hs' ? '新竹市' : '高雄市');
      document.querySelector('#county-select').addEventListener('change', fillDistricts);
      document.querySelector('#district-select').addEventListener('change', fillVillages);
      document.querySelector('#village-select').addEventListener('change', updateTrace);
    } else if (tab === 'reservoirs') {
      const reservoirs = waterData.regions[regionKey].reservoirs;
      panel.innerHTML = `<p class="hint">蓄水率皆為介面展示用的示範數值。</p><div class="reservoir-list">${reservoirs.map((reservoir) => `<article class="reservoir-card"><div><strong>${reservoir.name}</strong><span>${reservoir.capacity}</span></div><b>${reservoir.level}<small>%</small></b><div class="progress"><i style="width:${reservoir.level}%"></i></div></article>`).join('')}</div>`;
    } else if (tab === 'layers') {
      panel.innerHTML = '<p class="hint">切換地圖上顯示的示意資訊。</p><div class="layer-list"><label><input type="checkbox" data-layer-toggle="rivers" checked> 河川水系</label><label><input type="checkbox" data-layer-toggle="reservoirs" checked> 水庫位置</label><label><input type="checkbox" data-layer-toggle="plants" checked> 淨水場</label></div>';
      panel.querySelectorAll('[data-layer-toggle]').forEach((input) => input.addEventListener('change', () => {
        layerVisibility[input.dataset.layerToggle] = input.checked;
        document.querySelectorAll(`[data-layer="${input.dataset.layerToggle}"]`).forEach((node) => {
          node.classList.toggle('layer-hidden', !input.checked);
        });
      }));
      panel.querySelectorAll('[data-layer-toggle]').forEach((input) => {
        input.checked = layerVisibility[input.dataset.layerToggle];
      });
    } else if (tab === 'stories') {
      panel.innerHTML = `<div class="story-list">${waterData.stories.map((story, index) => `<article class="story-card"><span class="story-number">0${index + 1} / 水的旅程</span><h3>${story.title}</h3><p>${story.text}</p></article>`).join('')}</div>`;
    } else if (tab === 'events') {
      panel.innerHTML = `<p class="hint">此處事件為虛構展示內容，非即時公告。</p><div class="event-list">${waterData.events.map((event) => `<article class="event-item"><time>${event.date}</time><div><h3>${event.title}</h3><p>${event.text}</p></div></article>`).join('')}</div>`;
    } else {
      panel.innerHTML = '<div class="help-copy"><h3>關於這張地圖</h3><p>茶水表以互動方式說明飲用水從集水區到住家的可能旅程。</p><h3>資料提醒</h3><p>目前的路徑、水庫蓄水率、更新日期和事件都是示範資料，並未連接官方即時資料，地圖亦非精確測繪。</p><h3>怎麼使用</h3><p>選擇區域與居住地，查看示意路徑；使用圖層與地圖控制探索畫面。</p></div>';
    }
  }

  document.querySelectorAll('[data-region]').forEach((button) => button.addEventListener('click', () => {
    regionKey = button.dataset.region;
    document.querySelectorAll('[data-region]').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelector('#map-title').textContent = `${waterData.regions[regionKey].name}水源地圖`;
    document.querySelector('#map-area-label').textContent = waterData.regions[regionKey].name;
    document.querySelector('#hs-detail-button').hidden = regionKey !== 'hs';
    map.classList.toggle('map-kaohsiung', regionKey === 'kh');
    if (selectedTab === 'my-water' || selectedTab === 'reservoirs') showPanel(selectedTab);
    liveRegion.textContent = `已切換至${waterData.regions[regionKey].name}示意地圖`;
  }));

  document.querySelectorAll('.bottom-nav [data-tab]').forEach((button) => {
    button.addEventListener('click', () => showPanel(button.dataset.tab));
  });

  document.querySelector('.menu-button').addEventListener('click', () => showPanel('help'));

  document.querySelector('#pause-button').addEventListener('click', (event) => {
    paused = !paused;
    event.currentTarget.setAttribute('aria-pressed', String(paused));
    event.currentTarget.innerHTML = paused
      ? '<span aria-hidden="true">▶</span><span class="control-label">播放</span>'
      : '<span aria-hidden="true">Ⅱ</span><span class="control-label">暫停</span>';
    map.classList.toggle('motion-paused', paused);
  });

  document.querySelector('#legend-button').addEventListener('click', (event) => {
    legendVisible = !legendVisible;
    document.querySelector('#map-legend').hidden = !legendVisible;
    event.currentTarget.setAttribute('aria-pressed', String(legendVisible));
  });

  document.querySelector('#fullscreen-button').addEventListener('click', async () => {
    try {
      if (!document.fullscreenElement) await map.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      liveRegion.textContent = '此瀏覽器目前無法使用全螢幕模式';
    }
  });

  document.querySelector('#hs-detail-button').addEventListener('click', (event) => {
    layered = !layered;
    map.classList.toggle('map-layered', layered);
    event.currentTarget.setAttribute('aria-pressed', String(layered));
    event.currentTarget.innerHTML = layered
      ? '收合分層 <span aria-hidden="true">−</span>'
      : '分層看大新竹 <span aria-hidden="true">↗</span>';
  });

  showPanel('my-water');
  document.querySelector('#last-updated').textContent = waterData.updatedAt;
})();
