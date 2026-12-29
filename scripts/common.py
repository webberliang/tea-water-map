"""抓資料程式共用的小工具：連線、寫檔、累積歷史、記錄成敗。只用 Python 內建套件，不用另外安裝東西。"""
import csv
import datetime as dt
import json
import os
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(os.environ.get('TEA_ROOT') or Path(__file__).resolve().parents[1])   # TEA_ROOT 只有測試時才用
DOCS = ROOT / 'docs'
DATA = DOCS / 'data'           # 網站會讀的資料
KEEP = ROOT / 'data'           # 不公開成網頁的：歷史數字、待看的新聞、官方檔案的指紋
TZ = dt.timezone(dt.timedelta(hours=8))
NOW = dt.datetime.fromisoformat(os.environ['TEA_NOW']) if os.environ.get('TEA_NOW') else dt.datetime.now(TZ)   # TEA_NOW 只有測試時才用
NOW_ISO = NOW.isoformat(timespec='seconds')
IN_ACTIONS = os.environ.get('GITHUB_ACTIONS') == 'true'
UA = 'tea-water-map/1.0 (+https://webberliang.github.io/tea-water-map/)'   # 老實說自己是誰，不假裝成瀏覽器


class Blocked(RuntimeError):
    """對方回的是驗證頁或拒絕頁，不是資料。這時候就停，不重試，也不繞過去。"""


def log(level, msg):   # level：notice、warning、error。在 GitHub Actions 裡會顯示成標註
    print(f'::{level}::{msg}' if IN_ACTIONS else f'[{level}] {msg}', flush=True)


def _ctx():
    c = ssl.create_default_context()
    if hasattr(ssl, 'VERIFY_X509_STRICT'):   # 有些政府網站的憑證少一個欄位，新版 Python 會拒絕；其他檢查都保留
        c.verify_flags &= ~ssl.VERIFY_X509_STRICT
    return c


def http_get(url, timeout=60, tries=3, accept='*/*'):
    """回傳 (內容型別, 內容)。連線不穩會重試；403、429 這種「不給」的回應不重試。"""
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': accept})
            with urllib.request.urlopen(req, timeout=timeout, context=_ctx()) as r:
                return r.headers.get('Content-Type', ''), r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 429):
                raise Blocked(f'對方拒絕（HTTP {e.code}）') from None
            last = f'HTTP {e.code}'
        except Exception as e:   # noqa: BLE001 連線中斷、逾時
            last = f'{e.__class__.__name__}: {str(e)[:120]}'
        time.sleep(0 if os.environ.get('TEA_ROOT') else 4 * (k + 1))
    raise RuntimeError(f'連不上（{last}）')


def get_json(url, **kw):
    ct, body = http_get(url, accept='application/json', **kw)
    try:
        return json.loads(body.decode('utf-8-sig'))
    except ValueError:
        if b'<html' in body[:2000].lower() or 'html' in ct.lower():
            raise Blocked('對方回的是網頁（可能是真人驗證），不是資料') from None
        raise RuntimeError(f'回傳的不是 JSON（{ct[:40]}）') from None


def num(v):
    try:
        return float(str(v).replace(',', ''))
    except (TypeError, ValueError):
        return None


def load(path, default=None):
    p = Path(path)
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default


def save(path, obj, compact=False):
    """先寫暫存檔再換過去，中途斷掉也不會留下半個檔。"""
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + '.tmp')
    txt = json.dumps(obj, ensure_ascii=False, separators=(',', ':')) if compact else json.dumps(obj, ensure_ascii=False, indent=1) + '\n'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as f:
        f.write(txt)
    os.replace(tmp, p)


def append_history(name, header, rows, keys):
    """累積到 data/history/。同一天同一座水庫只留最新的（週一會補登週末的數字）。"""
    p = KEEP / 'history' / name
    old = {}
    if p.exists():
        with open(p, encoding='utf-8', newline='') as f:
            for r in csv.DictReader(f):
                old[tuple(r[k] for k in keys)] = r
    for r in rows:
        old[tuple(str(r[k]) for k in keys)] = {k: '' if r.get(k) is None else r[k] for k in header}
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + '.tmp')
    with open(tmp, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=header, lineterminator='\n')
        w.writeheader()
        for k in sorted(old):
            w.writerow({h: old[k].get(h, '') for h in header})
    os.replace(tmp, p)


def age_days(iso):
    """這個時間距離現在幾天；看不懂就當作很久。"""
    try:
        t = dt.datetime.fromisoformat(str(iso))
        t = t if t.tzinfo else t.replace(tzinfo=TZ)
        return (NOW - t).total_seconds() / 86400
    except ValueError:
        return 9999


def output(**kv):   # 交給 GitHub Actions 後面的步驟用
    p = os.environ.get('GITHUB_OUTPUT')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            for k, v in kv.items():
                f.write(f'{k}={v}\n')


def summary(md):    # 顯示在 GitHub Actions 的執行頁
    p = os.environ.get('GITHUB_STEP_SUMMARY')
    if p:
        with open(p, 'a', encoding='utf-8') as f:
            f.write(md + '\n')
    print(md, flush=True)
