#!/usr/bin/env python3
"""每月更新環境部的兩份資料：水污染裁罰、河川水質。

需要環境部資料開放平臺的金鑰（免費申請），放在環境變數 MOENV_API_KEY。
  GitHub：Settings → Secrets and variables → Actions → New repository secret
沒有金鑰就什麼都不做，網站沿用上一版。金鑰不可以寫進任何檔案。

  EMS_P_46 列管事業污染源裁處資料 → docs/data/penalties.json、docs/geo/penalties.geojson（新竹）
                                     docs/tw/penalties2.json（其他縣市，只留取水口上游的）
  EMS_S_01 列管事業基本資料       → data/ems_coords.json（場所座標，查過的不再查）
  WQX_P_01 河川水質               → docs/geo/wq_stations.geojson（新竹的測站）

規則
  - 每次從 2016 年整份重算，所以撤銷或更正的案件會跟著改。
  - 案件比上一版少一成以上，就當作沒抓完整，不更新。
  - 取水口上游的判斷：場所的點落在本站推算的集水範圍裡。沒有集水範圍的取水口不列，頁面會寫「資料整理中」。
"""
import glob
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
from collections import Counter, defaultdict

from common import DATA, DOCS, KEEP, NOW_ISO, Blocked, get_json, load, log, num, output, save, summary

KEY = os.environ.get('MOENV_API_KEY', '')
API = os.environ.get('MOENV_BASE', 'https://data.moenv.gov.tw') + '/api/v2/'
SINCE = '2016-01-01'
MAX_LOOKUP = int(os.environ.get('MAX_LOOKUP', 1500))   # 一次最多查幾個新場所的座標，剩下的下個月再查
SRC = {'name': '環境部環境管理署 列管事業污染源裁處資料', 'url': 'https://data.gov.tw/dataset/34101'}
ART = {'7': '放流水超過標準', '14': '未取得許可或未照許可排放', '18-1': '繞流排放（偷排）', '21': '未依規定設專責人員', '22': '未依規定檢測申報'}


def api(ds, **q):
    d = get_json(API + ds + '?' + urllib.parse.urlencode({'api_key': KEY, 'format': 'JSON', **q}), timeout=120)
    rows = d.get('records', d) if isinstance(d, dict) else d
    if not isinstance(rows, list):
        raise RuntimeError(f'{ds} 的格式變了：{str(d)[:120]}'.replace(KEY, '***'))
    return [{k.lower(): v for k, v in r.items()} for r in rows]


def nk(s):
    return unicodedata.normalize('NFKC', s or '')


def law_of(law):
    m = re.search(r'(水污染防治法|飲用水管理條例)第(\d+(?:-\d+)?)條', law or '')
    if not m:
        return (law or '').strip()[:30]
    a, w = m.group(2), '水污法' if m.group(1) == '水污染防治法' else '飲用水條例'
    return f'{w}第{a}條' + (f'（{ART[a]}）' if w == '水污法' and a in ART else '')


def fact(s):
    s = re.sub(r'\s+', '', nk(s))
    s = re.sub(r'[(（]地址[:：][^)）]*[)）]', '', s)
    s = re.sub(r'^.{0,32}?\d{2,3}年\d{1,2}月\d{1,2}日(上午|下午)?(\d{1,2}[時:]\d{1,2}分?)?(許)?', '', s)
    s = re.sub(r'^(前往|派員至|派員前往|至|赴|到|針對)', '', s)
    s = re.sub(r'^(貴事業|貴公司|貴處|貴牧場|該事業|貴管委會)(所屬)?', '', s).lstrip('，,、')
    return (s[:78] + '…') if len(s) > 80 else s


CTY = '臺北市|新北市|桃園市|臺中市|臺南市|高雄市|基隆市|新竹市|嘉義市|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|嘉義縣|屏東縣|宜蘭縣|花蓮縣|臺東縣|澎湖縣|金門縣|連江縣'


def place(addr):
    a = nk(addr).replace('台', '臺')
    m = re.search(f'({CTY})(.{{1,3}}?[鄉鎮市區])?', a)
    return (m.group(1), m.group(2) or '') if m else ('', '')


# ---------------------------------------------------------------- 集水範圍
def polys(g):
    return g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']] if g['type'] == 'Polygon' else []


def inside(x, y, ring):
    c, j = False, len(ring) - 1
    for i in range(len(ring)):
        xi, yi, xj, yj = ring[i][0], ring[i][1], ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


class Area:
    def __init__(self, geom):
        self.p = polys(geom)
        P = [c for q in self.p for c in q[0]]
        self.b = (min(c[0] for c in P), min(c[1] for c in P), max(c[0] for c in P), max(c[1] for c in P)) if P else (0, 0, 0, 0)

    def has(self, x, y):
        b = self.b
        return b[0] <= x <= b[2] and b[1] <= y <= b[3] and any(inside(x, y, q[0]) and not any(inside(x, y, h) for h in q[1:]) for q in self.p)


def areas():
    """回傳（新竹的取水口, 其他地區的取水口）：{取水口代號: [範圍…]}"""
    hc = {f['properties']['intake']: [Area(f['geometry'])] for f in load(DOCS / 'geo/intake_catchments.geojson')['features']}
    ot = defaultdict(list)
    fl, w2, kh = load(DOCS / 'tw/flow.json'), load(DOCS / 'tw/water2.json'), load(DOCS / 'kh/kh_app.json')
    for f in fl['icatch']:
        ot[f['properties']['intake']].append(Area(f['geometry']))
    for f in w2['catch'] + kh['catch']['features'] + load(DOCS / 'geo/catchments.geojson')['features']:   # 水庫集水區 c-xxx → 水庫 r-xxx
        i = f['properties'].get('id') or ''
        if i.startswith('c-'):
            ot['r-' + i[2:]].append(Area(f['geometry']))
    for p in sorted(glob.glob(str(DOCS / 'tw/r/??.json'))):
        for f in (load(p).get('icatch') or {}).get('features', []):
            k = f['properties'].get('intake')
            if k and k not in ot:
                ot[k].append(Area(f['geometry']))
    return hc, dict(ot)


# ---------------------------------------------------------------- 裁罰
def all_cases():
    out, seen = [], set()
    for kind in ('水污染', '飲用水污染'):
        off, prev = 0, '9999'
        while off < 200000:
            rows = api('ems_p_46', limit=1000, offset=off, sort='transgress_date desc', filters=f'transgress_type,EQ,{kind}')
            for r in rows:
                k = (r.get('document_no'), r.get('ems_no'), r.get('transgress_date'))
                if r.get('transgress_type') == kind and (r.get('transgress_date') or '')[:10] >= SINCE and k not in seen:
                    seen.add(k)
                    out.append({**r, 'transgress_date': r['transgress_date'][:10]})
            D = [(r.get('transgress_date') or '')[:10] for r in rows]
            ordered = D == sorted(D, reverse=True) and (not D or D[0] <= prev)
            if len(rows) < 1000 or (ordered and D[-1] < SINCE):   # 有照日期排，而且已經比 2016 年還早
                break
            prev = D[-1] if ordered else '0'
            off += 1000
    return [r for r in out if r['transgress_date'] <= NOW_ISO[:10]]   # 有些舊案件的日期打錯，跑到未來


def penalties():
    rows = all_cases()
    old1, old2 = load(DATA / 'penalties.json'), load(DOCS / 'tw/penalties2.json')
    is_hc = lambda r: r.get('fac_city_code') in ('10004', '10018') or place(r.get('fac_address'))[0] in ('新竹縣', '新竹市')   # noqa: E731
    H, O = [r for r in rows if is_hc(r)], [r for r in rows if not is_hc(r)]
    was = old1['stats']['cases']
    if len(H) < was * .9 or len(rows) < 5000:
        raise RuntimeError(f'只抓到 {len(rows)} 件（新竹 {len(H)} 件，上一版 {was} 件），可能沒抓完整，這次不更新')
    fac = {}
    for r in sorted(rows, key=lambda r: r['transgress_date']):
        k = r.get('ems_no') or r.get('transgress_control_id') or r.get('fac_name')
        c, t = place(r.get('fac_address'))
        F = fac.setdefault(k, {'id': k, 'hc': is_hc(r), 'name': (r.get('fac_name') or '').strip(), 'c': c, 'town': t, 'addr': r.get('fac_address'), 'items': []})
        F['items'].append({'d': r['transgress_date'], 'y': int(num(r.get('penalty_money')) or 0), 'law': law_of(r.get('transgress_law')), 'f': fact(r.get('openinfor')),
                           'doc': r.get('document_no'), 'by': r.get('county_name')})
    # 座標：先用查過的，沒有再問環境部
    cp = KEEP / 'ems_coords.json'
    C = load(cp, {})
    miss = [k for k in fac if k not in C and re.fullmatch(r'[A-Z]\w{7}', k or '')]
    miss.sort(key=lambda k: -len(fac[k]['items']))
    asked = 0
    for k in miss[:MAX_LOOKUP]:
        try:
            q = api('ems_s_01', limit=1, filters=f'emsno,EQ,{k}')
        except Blocked:
            raise
        except RuntimeError as e:
            log('warning', f'查座標中斷，剩下的下次再查：{e}')
            break
        asked += 1
        x, y = (num(q[0].get('wgs84lon')), num(q[0].get('wgs84lat'))) if q and q[0].get('emsno') == k else (None, None)
        C[k] = [round(x, 5), round(y, 5)] if x and y and 117 < x < 123 and 21 < y < 27 else None
        time.sleep(0 if os.environ.get('TEA_ROOT') else .15)
    save(cp, dict(sorted(C.items())), compact=True)
    hcA, otA = areas()
    for F in fac.values():
        F['n'], F['total'], F['last'] = len(F['items']), sum(i['y'] for i in F['items']), F['items'][-1]['d']
        F['items'].reverse()
    last = max(r['transgress_date'] for r in rows)

    # 新竹只認放流口的位置，不用廠房的位置：竹科有些廠房在取水口上游，廢水卻排到客雅溪，用廠房會誤判。
    # 放流口座標是之前整理好的。新出現的場所沒有放流口座標，只算件數，不畫點，也不列進上游
    keep = {f['id']: f for f in old1['facilities'] if f.get('lon') is not None}
    seen = {f['id'] for f in old1['facilities']}
    L, feats = [], []
    for F in (f for f in fac.values() if f['hc']):
        o = {k: F[k] for k in ('id', 'name', 'town', 'addr', 'items', 'n', 'total', 'last')}
        q = keep.get(F['id'])
        if q:
            o.update(lon=q['lon'], lat=q['lat'], river=q.get('river', ''))
        o['intakes'] = [i for i, A in hcA.items() if any(a.has(o['lon'], o['lat']) for a in A)] if 'lon' in o else []
        if 'lon' in o:
            feats.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [o['lon'], o['lat']]},
                          'properties': {'id': o['id'], 'name': o['name'], 'n': o['n'], 'total': o['total'], 'last': o['last'], 'up': 1 if o['intakes'] else 0, 'river': o['river']}})
        else:
            o['items'] = []
        L.append(o)
    L.sort(key=lambda F: (0 if F['intakes'] else 1, -F['n'], F['name']))
    up = [F for F in L if F['intakes']]
    hl = max(r['transgress_date'] for r in H)
    save(DATA / 'penalties.json', {
        'updated_at': hl, 'fetched_at': NOW_ISO, 'since': SINCE, 'source': SRC, 'detail_url': old1['detail_url'],
        'stats': {'cases': len(H), 'facilities': len(L), 'located': len(feats), 'upstream': len(up), 'upstream_cases': sum(F['n'] for F in up),
                  'by_year': dict(sorted(Counter(r['transgress_date'][:4] for r in H).items()))},
        'by_intake': {i: [F['id'] for F in sorted(up, key=lambda F: -F['n']) if i in F['intakes']] for i in hcA}, 'facilities': L}, compact=True)
    save(DOCS / 'geo/penalties.geojson', {'type': 'FeatureCollection', 'features': feats}, compact=True)

    # 其他縣市：只留落在取水口上游的
    guess = {f['id']: f for f in old2['facilities'] if f.get('loc') in ('addr', 'vill')}   # 環境部沒有座標、之前用門牌或村里推的
    by, M, lost = defaultdict(list), [], 0
    noloc = {'kh-gp': [0, 0], 'r-30502': [0, 0]}
    for F in sorted((f for f in fac.values() if not f['hc']), key=lambda F: (-F['n'], F['name'])):
        xy, loc = C.get(F['id']), 'ems'
        if not xy and F['id'] in guess:
            xy, loc = [guess[F['id']]['lon'], guess[F['id']]['lat']], guess[F['id']]['loc']
        if not xy:
            lost += 1
            k = 'kh-gp' if F['c'] == '屏東縣' and F['town'] in ('里港鄉', '高樹鄉', '鹽埔鄉', '九如鄉', '三地門鄉', '三地鄉', '霧臺鄉', '瑪家鄉') else 'r-30502' if F['c'] == '嘉義縣' and F['town'] in ('阿里山鄉', '大埔鄉') else None
            if k:
                noloc[k][0] += 1
                noloc[k][1] += F['n']
            continue
        ks = [i for i, A in otA.items() if any(a.has(*xy) for a in A)]
        if not ks:
            continue
        for k in ks:
            by[k].append(F['id'])
        M.append({**{k: F[k] for k in ('id', 'name', 'c', 'town', 'n', 'total', 'last')}, 'laws': dict(Counter(i['law'] for i in F['items'])), 'intakes': ks,
                  'lon': xy[0], 'lat': xy[1], 'loc': loc, 'items': [{'d': i['d'], 'y': i['y'], 'law': i['law']} for i in F['items'][:3]]})
    save(DOCS / 'tw/penalties2.json', {'official': 1, 'until': last, 'fetched_at': NOW_ISO, 'since': SINCE, 'source': SRC, 'noloc': noloc,
                                       'compared': sorted(otA), 'unlocated': lost, 'by_intake': dict(by), 'facilities': M}, compact=True)
    left, fresh = len(miss) - asked, [F['name'] for F in L if F['id'] not in seen]
    if fresh:
        log('notice', f'新竹有 {len(fresh)} 個新場所還沒有放流口位置，只算件數')
    return f'{len(rows)} 件，到 {last}。新竹上游 {len(up)} 處；其他縣市上游 {len(M)} 處' + (f'；還有 {left} 個場所的座標下次再查' if left > 0 else '')


# ---------------------------------------------------------------- 河川水質（新竹的測站）
WQ = ['河川污染分類指標', '溶氧(電極法)', '生化需氧量', '懸浮固體', '氨氮', '大腸桿菌群', '導電度']


def water_quality():
    p = DOCS / 'geo/wq_stations.geojson'
    fc, S = load(p), {}
    for c in ('新竹縣', '新竹市'):
        for r in api('wqx_p_01', limit=1000, sort='sampledate desc', filters=f'county,EQ,{c}'):
            d = r['sampledate'][:10]
            s = S.setdefault(r['siteid'], {'date': d, 'items': {}})
            if d > s['date']:
                S[r['siteid']] = s = {'date': d, 'items': {}}
            if d == s['date']:
                s['items'][r['itemname']] = f"{r['itemvalue']} {r.get('itemunit') or ''}".strip()
    if not S:
        raise RuntimeError('沒有回傳任何測站')
    n = 0
    for f in fc['features']:
        q, s = f['properties'], S.get(f['properties']['id'])
        if not s or s['date'] <= (q.get('date') or ''):
            continue
        it = {k: s['items'][k] for k in WQ if k in s['items']}
        v = num(it.get('河川污染分類指標', '').split(' ')[0])
        q.update(date=s['date'], items=it, rpi=it.get('河川污染分類指標', '').split(' ')[0],
                 rpi_class='' if v is None else '未（稍）受污染' if v <= 2 else '輕度污染' if v <= 3 else '中度污染' if v <= 6 else '嚴重污染')
        n += 1
    if n:
        fc['updated_at'] = NOW_ISO[:10]
        save(p, fc, compact=True)
    return f'{n} 站有新的採樣' if n else '沒有新的採樣'


def main():
    if not KEY:
        summary('### 每月環境部資料\n沒有設定 `MOENV_API_KEY`，這次略過。申請金鑰後放進 Settings → Secrets and variables → Actions 就會開始更新。')
        return 0
    lines, bad = [], []
    for name, fn in (('水污染裁罰', penalties), ('河川水質', water_quality)):
        try:
            lines.append(f'- ✅ {name}：{fn()}')
        except Exception as e:   # noqa: BLE001
            msg = f'{e.__class__.__name__}: {str(e)[:200]}'.replace(KEY, '***')
            lines.append(f'- ⚠️ {name}：沒有更新，保留上一版。{msg}')
            bad.append(name)
            log('warning', lines[-1][2:])
    summary('### 每月環境部資料\n' + '\n'.join(lines))
    output(late='、'.join(bad))
    return 3 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
