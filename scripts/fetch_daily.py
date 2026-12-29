#!/usr/bin/env python3
"""每天更新水情。

  水利署 45501 水庫水情＋41568 水庫每日營運 → docs/data/reservoirs.json、reservoir_daily.json
  水利署 36695 枯旱預警（供水情勢燈號）      → docs/data/alerts.json、water_alert_hsinchu.json
  台水 152911 每月供水量                     → docs/data/daily_use.json
  每天的數字另外累積在 data/history/（官方只給最新一天）

用法
  python scripts/fetch_daily.py               全部
  python scripts/fetch_daily.py --only water  只更新水利署的三份
  python scripts/fetch_daily.py --only use    只更新台水每月供水量

規則
  - 任何一份抓不到，就保留上一版，不動檔案，也不改日期。
  - 對方要求真人驗證就停，不繞過去。
  - 數字不合理（蓄水率超過 105%、蓄水量是 0）就不寫成蓄水率。
  - 舊資料放太久（見 MAX_AGE）才算失敗，回傳 3，讓 GitHub 寄通知信。
"""
import argparse
import calendar
import csv
import datetime as dt
import io
import os
import sys

from common import (DATA, NOW, NOW_ISO, ROOT, age_days, append_history, get_json, http_get, load, log, num, output, save, summary)

WRA = os.environ.get('WRA_BASE', 'https://opendata.wra.gov.tw') + '/api/v2/'
TWC = os.environ.get('TWC_BASE', 'https://www.water.gov.tw') + '/opendata/syst8.csv'
UUID = {'45501': '2be9044c-6e44-4856-aad5-dd108c2e6679', '41568': '51023e88-4c76-4dbc-bbb9-470da690d539', '36695': '51ea7202-18fd-46e3-adae-4d05bc827a28'}
SRC = {'45501': {'name': '水庫水情資料（水利署）', 'url': 'https://data.gov.tw/dataset/45501'},
       '41568': {'name': '水庫每日營運狀況（水利署）', 'url': 'https://data.gov.tw/dataset/41568'},
       '36695': {'name': '枯旱預警（水利署）', 'url': 'https://data.gov.tw/dataset/36695'},
       '152911': {'name': '主要供水系統之供水戶數及供水量每月資料（台水）', 'url': 'https://data.gov.tw/dataset/152911'}}
RES = load(ROOT / 'scripts' / 'reservoirs.json')['items']
MAX_AGE = {'水庫蓄水率': 3, '水庫每日營運': 5, '供水情勢燈號': 3, '台水每月供水量': 75}   # 天。超過才算出事
LEVELS = ['水情正常', '水情稍緊', '一階限水', '二階限水', '三階限水']
# 枯旱預警的「供水區」對到地圖的地區。宜蘭、花蓮、臺東沒有出現在這份資料裡
AREAS = {'hc': ['新竹縣(市)', '新竹地區'], 'kl': ['基隆市及新北市汐止區'], 'tp': ['台北市及新北市部分地區'], 'nt': ['桃園市及新北市林口區', '新北市板新地區'],
         'ty': ['桃園市及新北市林口區'], 'ml': ['苗栗縣', '苗栗地區'], 'tc': ['台中市及彰化縣北部地區', '台中地區'], 'ch': ['彰化縣南部地區', '台中市及彰化縣北部地區'],
         'nl': ['南投縣'], 'yl': ['雲林縣'], 'cy': ['嘉義縣(市)', '嘉義地區'], 'tn': ['台南市', '台南地區'], 'kh': ['高雄市', '高雄地區'], 'pt': ['屏東縣北部地區', '屏東縣'],
         'ph': ['澎湖縣'], 'km': ['金門縣'], 'lc': ['連江縣']}
HSINCHU = ['新竹', '竹東', '芎林', '關西', '新埔', '北埔', '尖石', '五峰', '內灣', '梅花']   # 台水三區在新竹縣市的供水系統


def wra(ds):
    out = []
    for page in range(1, 30):
        rows = get_json(f'{WRA}{UUID[ds]}?format=JSON&page={page}&size=1000')
        if not isinstance(rows, list):
            raise RuntimeError(f'{ds} 的格式變了，不是清單')
        out += rows
        if len(rows) < 1000:
            return out
    return out


def do_reservoirs(raw):
    hourly, daily = raw['45501'], raw['41568']
    prev = {i['id']: i for i in (load(DATA / 'reservoirs.json') or {}).get('items', [])}
    cap = {r.get('reservoiridentifier'): num(r.get('capacity')) for r in daily}
    items, fresh = [], 0
    for q in RES:
        p = prev.get(q['id'])
        rows = [r for r in hourly if r.get('reservoiridentifier') == q['wra'] and (num(r.get('effectivewaterstoragecapacity')) or 0) > 0]
        c = cap.get(q['wra']) or (p or {}).get('capacity_10k_m3')
        if not rows or not c:
            if p:
                items.append({**p, 'stale': True})
            continue
        r = max(rows, key=lambda x: x.get('observationtime') or '')
        v = num(r['effectivewaterstoragecapacity'])
        rate = v / c * 100
        o = {'id': q['id'], 'wra': q['wra'], 'name': q['name'], 'storage_10k_m3': v, 'capacity_10k_m3': c, 'pct': round(min(rate, 100), 1),
             'water_level_m': num(r.get('waterlevel')), 'observed': (r.get('observationtime') or '')[:16], 'stale': False}
        if q['rg'] != 'hc':
            o['rg'] = q['rg']
        if round(rate, 1) > 100:   # 滿庫時常常多出一點點；差太多就是兩份資料的容量對不上，不寫百分比
            o['raw_pct'] = round(rate, 1)
        if rate > 105:
            o['pct'] = None
        items.append(o)
        fresh += 1
    if fresh < len(RES) * .5:
        raise RuntimeError(f'只有 {fresh} 座水庫有數字（應該有 {len(RES)} 座），這次不更新')
    save(DATA / 'reservoirs.json', {
        'updated_at': NOW_ISO, 'source': [SRC['45501'], SRC['41568']],
        'note': '蓄水率＝有效蓄水量÷有效容量。滿庫時算出來略超過 100% 的寫 100；超過 105% 表示兩份資料的容量對不上，不寫蓄水率。stale=true 表示這次沒有新數字，沿用上一筆。',
        'color_rule': '蓄水率不可使用綠、黃、橙、紅（資料集規定，避免和水情燈號混淆）', 'items': items})
    append_history('reservoir_storage.csv', ['date', 'id', 'name', 'observed', 'storage_10k_m3', 'capacity_10k_m3', 'pct'],
                   [{**i, 'date': i['observed'][:10]} for i in items if not i['stale']], ['date', 'id'])
    return f'{fresh} 座'


def do_operation(raw):
    ids = {q['wra']: q for q in RES}
    rows = []
    for r in raw['41568']:
        q = ids.get(r.get('reservoiridentifier'))
        if q:
            rows.append({'date': (r.get('datetime') or '')[:10], 'id': q['id'], 'name': q['name'], 'inflow_10k_m3': num(r.get('inflow')),
                         'withdrawal_10k_m3': num(r.get('outflow')), 'release_total_10k_m3': num(r.get('crossflow')), 'outflow_total_10k_m3': num(r.get('outflowtotal')),
                         'basin_rain_mm': num(r.get('basinrainfall')), 'capacity_10k_m3': num(r.get('capacity'))})
    if not rows:
        raise RuntimeError('沒有任何一座水庫登打營運資料')
    save(DATA / 'reservoir_daily.json', {
        'updated_at': NOW_ISO, 'source': [SRC['41568']],
        'note': '單位：萬立方公尺／日。各水庫每天 9:30 前登打前一天的資料，週六、日的在週一補登。沒登打的水庫不會出現。', 'items': rows})
    append_history('reservoir_daily.csv', ['date', 'id', 'name', 'inflow_10k_m3', 'withdrawal_10k_m3', 'release_total_10k_m3', 'outflow_total_10k_m3', 'basin_rain_mm', 'capacity_10k_m3'], rows, ['date', 'id'])
    return f'{len(rows)} 座'


def do_alerts(raw):
    rows = [r for r in raw['36695'] if r.get('預警水情') in LEVELS and r.get('通報日期')]
    odd = {r.get('預警水情') for r in raw['36695']} - set(LEVELS)
    if odd:
        log('warning', f'枯旱預警出現沒看過的燈號：{odd}，先略過')
    known = {a for v in AREAS.values() for a in v} | {'新北市部分地區'}
    new = {r.get('供水區') for r in rows} - known
    if new:
        log('warning', f'枯旱預警出現沒對到地區的供水區：{new}，請補進 fetch_daily.py 的 AREAS')
    out, old = {}, {}
    for rg, areas in AREAS.items():
        L = sorted((r for r in rows if r.get('供水區') in areas), key=lambda r: r['通報日期'])
        if not L:
            continue
        a = L[-1]
        days = (NOW.date() - dt.date.fromisoformat(a['通報日期'])).days
        # 這份資料只在燈號變動時才有新的一筆，解除時不一定補。很久以前的「限水」不能當成現在還在限水
        if '限水' in a['預警水情'] and days > 180:
            old[rg] = f"最後一筆是 {a['通報日期']} 的{a['預警水情']}，之後沒有解除紀錄"
            continue
        out[rg] = {'latest_record': {'date': a['通報日期'], 'level': a['預警水情'], 'reservoir': a.get('水庫名稱'), 'area': a.get('供水區'), 'title': a.get('標題')},
                   'days_since_latest': days, 'history': [{'d': r['通報日期'], 'lv': r['預警水情']} for r in L]}
    if 'hc' not in out or len(out) < 8:
        raise RuntimeError(f'只對到 {len(out)} 區，資料的格式可能變了，這次不更新')
    had = len((load(DATA / 'water_alert_hsinchu.json') or {}).get('history', []))
    if len(out['hc']['history']) < had:   # 歷史通報只會變多。變少表示這次沒抓完整
        raise RuntimeError(f"新竹的通報從 {had} 筆變成 {len(out['hc']['history'])} 筆，這次不更新")
    warn = '這份資料只在燈號變動時才有新紀錄，解除時不一定會補一筆。最後一筆若距今很久，畫面上要寫「最後通報日期」，不能直接當作今天的燈號。'
    save(DATA / 'alerts.json', {'updated_at': NOW_ISO, 'source': [SRC['36695']], 'warning': warn, 'regions': {k: v for k, v in out.items() if k != 'hc'}, 'not_shown': old}, compact=True)
    h = out['hc']
    save(DATA / 'water_alert_hsinchu.json', {'updated_at': NOW_ISO, 'source': [SRC['36695']], 'levels_in_data': LEVELS, 'warning': warn, 'latest_record': h['latest_record'],
                                             'days_since_latest': h['days_since_latest'], 'history': [{'date': x['d'], 'level': x['lv']} for x in h['history']]})
    return f'{len(out)} 區'


def do_use():
    _, body = http_get(TWC)
    try:
        rows = [r for r in csv.DictReader(io.StringIO(body.decode('utf-8-sig'))) if r.get('供水系統別') in HSINCHU]
    except UnicodeDecodeError:
        raise RuntimeError('檔案編碼變了') from None
    if len(rows) < 5:
        raise RuntimeError('檔案裡找不到新竹的供水系統')
    y, m = int(rows[0]['統計年']), int(rows[0]['統計月'])
    days, period = calendar.monthrange(y + 1911, m)[1], f'{y}-{m:02d}（民國）'
    S = []
    for r in rows:
        v = num(r.get('供水量(立方公尺)'))
        if v is None or v < 0:
            log('warning', f"台水 {r.get('供水系統別')} 的供水量怪怪的，略過")
            continue
        S.append({'system': r['供水系統別'], 'households': int(num(r.get('供水戶數(戶)')) or 0), 'monthly_m3': v, 'daily_avg_m3': round(v / days)})
    old = load(DATA / 'daily_use.json') or {}
    if old.get('period') == period and old.get('systems') == S:
        return f'還是 {y} 年 {m} 月的，沒有新資料'
    save(DATA / 'daily_use.json', {
        'updated_at': NOW_ISO, 'source': [SRC['152911']], 'period': period,
        'note': f'這是「月平均」：{y} 年 {m} 月供水量 ÷ {days} 天，不是當天的數字。湖口、新豐有一部分由二區「石門區」系統供水，沒有算在這裡。',
        'hsinchu_daily_avg_m3': round(sum(s['monthly_m3'] for s in S) / days), 'systems': S})
    append_history('monthly_supply.csv', ['period', 'system', 'households', 'monthly_m3', 'daily_avg_m3'], [{**s, 'period': f'{y}-{m:02d}'} for s in S], ['period', 'system'])
    return f'{y} 年 {m} 月，{len(S)} 個系統'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', choices=['water', 'use'])
    only = ap.parse_args().only
    old = load(DATA / '_status.json') or {}
    src = {k: v for k, v in (old.get('sources') or {}).items() if k in MAX_AGE}
    jobs, raw = [], {}
    if only != 'use':
        for ds in UUID:
            try:
                raw[ds] = wra(ds)
            except Exception as e:   # noqa: BLE001
                raw[ds] = e
        jobs += [('水庫蓄水率', do_reservoirs, ('45501', '41568')), ('水庫每日營運', do_operation, ('41568',)), ('供水情勢燈號', do_alerts, ('36695',))]
    if only != 'water':
        jobs += [('台水每月供水量', do_use, None)]
    changed, lines = False, []
    for name, fn, need in jobs:
        try:
            for ds in need or ():
                if isinstance(raw[ds], Exception):
                    raise raw[ds]
            msg = fn(raw) if need else fn()
            src[name] = {'ok': True, 'last_ok': NOW_ISO, 'detail': msg}
            changed |= '沒有新資料' not in msg
            lines.append(f'- ✅ {name}：{msg}')
        except Exception as e:   # noqa: BLE001
            src[name] = {**{k: v for k, v in src.get(name, {}).items() if k == 'last_ok'}, 'ok': False, 'detail': f'{e.__class__.__name__}: {str(e)[:200]}'}
            lines.append(f"- ⚠️ {name}：沒有更新，保留上一版。{src[name]['detail']}")
            log('warning', lines[-1][2:])
    failed = [k for k, v in src.items() if not v['ok']]
    late = [k for k in failed if age_days(src[k].get('last_ok')) > MAX_AGE[k]]
    if changed or late != old.get('failed'):   # 什麼都沒變就不寫，避免每天多一個空的更新。failed 只列超過期限的：偶爾一次連不上，不用嚇到訪客
        save(DATA / '_status.json', {'run_at': NOW_ISO, 'sources': src, 'failed': late})
    summary('### 每日水情更新\n' + '\n'.join(lines) + (f'\n\n**超過期限沒有更新：{"、".join(late)}**' if late else ''))
    output(changed=str(changed).lower(), late='、'.join(late))
    return 3 if late else 0


if __name__ == '__main__':
    sys.exit(main())
