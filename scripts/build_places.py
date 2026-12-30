#!/usr/bin/env python3
"""做 docs/data/places.json：各區的鏡頭位置、用到的水庫，和全台鄉鎮的名稱與中心點。

這份檔很小（壓縮後約 6 KB），跟著第一批資料一起載。大檔案還沒到的時候，縣市選單、搜尋地名、
點地圖上的縣市都先靠它反應。內容全部從各區資料檔抄出來，不能手改。
改了 docs/tw/r/*.json、docs/{kh,tn,ml}/*_app.json 或 docs/geo/hc_villages.geojson 之後要重跑。

用法：python scripts/build_places.py          重做
      python scripts/build_places.py --check  只比對；和資料檔對不起來就結束碼 1（發布前檢查會跑）
"""
import json
import sys
from pathlib import Path
from statistics import median

D = Path(__file__).resolve().parents[1] / 'docs'
OUT = D / 'data/places.json'
SRC = {'kh': 'kh/kh_app.json', 'tn': 'tn/tn_app.json', 'ml': 'ml/ml_app.json'}
SRC.update({k: f'tw/r/{k}.json' for k in 'kl tp nt ty tc ch nl yl cy pt il hl tt ph km lc'.split()})


def load(p):
    return json.loads((D / p).read_text(encoding='utf-8'))


def build():
    regions, towns = {}, {}

    def add(c, t, code, lon, lat):
        towns.setdefault(c, {}).setdefault(t, []).append((code, lon, lat))

    for f in load('geo/hc_villages.geojson')['features']:
        p = f['properties']
        add(p['c'], p['t'], p['code'], p['lon'], p['lat'])
    for rg, src in SRC.items():
        R = load(src)
        regions[rg] = {'n': R['name'], 'c': R['counties'], 'v': R['view'], 'b': R['bounds']}
        for k, v in (('r', R.get('resIntro', {}).get('ids')), ('l', R.get('line')), ('d', R.get('demo')), ('o', R.get('dot')), ('k', R.get('col'))):
            if v:
                regions[rg][k] = v   # r 用到的水庫、l 一句話、d 範例、o 圓點位置、k 顏色
        if R.get('vx'):
            for c, t, _conf, _note, _plants, vs, code in R['vx']:
                for k, _v, lon, lat in vs:
                    add(c, t, code + k, lon, lat)
        else:
            for f in R['vill']['features']:
                p = f['properties']
                add(p['c'], p['t'], p['code'], p['lon'], p['lat'])
    out = {}
    for c, T in towns.items():
        # 順序照官方代碼；中心用中位數（旗津區含東沙、南沙，用平均會跑到海上）
        rows = [[t, min(v)[0][:8], round(median(x[1] for x in v), 3), round(median(x[2] for x in v), 3)] for t, v in T.items()]
        out[c] = sorted(rows, key=lambda r: r[1])
    return {'note': '由 scripts/build_places.py 產生，不要手改', 'regions': regions, 'towns': out}


if __name__ == '__main__':
    new = build()
    n = sum(len(v) for v in new['towns'].values())
    if '--check' in sys.argv:
        ok = OUT.exists() and json.loads(OUT.read_text(encoding='utf-8')) == new
        print(f'地名表和資料檔一致（{n} 個鄉鎮）' if ok else 'places.json 和資料檔對不起來，請重跑 scripts/build_places.py')
        sys.exit(0 if ok else 1)
    OUT.write_text(json.dumps(new, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{OUT.name}：{len(new["regions"]) + 1} 區、{len(new["towns"])} 個縣市、{n} 個鄉鎮')
