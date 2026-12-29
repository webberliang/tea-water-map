#!/usr/bin/env python3
"""每週檢查，把「需要人看」的東西整理成一張清單（GitHub 會開成 Issue 並寄信通知）。這支程式不改網站。

  1. 台水的官方檔案有沒有改：淨水場與供水轄區、出水能力、供水系統範圍。
     有改就列出是哪幾座。縣市資料要經過查證才能重做，所以只提醒，不自動改。
  2. 這週和水源有關的新聞標題。看過、確認原文之後，才可以寫進網站。

輸出：review.md（有東西才會產生）、data/official/（最新的官方檔）、data/pending/news.json（看過的新聞，避免重複列）
"""
import csv
import io
import os
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

from common import KEEP, NOW, NOW_ISO, ROOT, http_get, load, log, output, save, summary

TWC = os.environ.get('TWC_BASE', 'https://www.water.gov.tw') + '/opendata/'
NEWS = os.environ.get('NEWS_BASE', 'https://news.google.com') + '/rss/search?'
WATCH = [('supp7', '淨水場座標、供水轄區、原水來源', ('區處別', '淨水場名稱'), 350), ('supp4', '給水廠出水能力', ('廠所名稱',), 20), ('supp11', '供水系統包含的村里', ('供水系統代號',), 100)]
TERMS = ['限水 OR 減壓供水 自來水', '水庫 蓄水率 供水', '淨水場 新建 OR 擴建 OR 啟用', '海水淡化廠', '再生水廠 啟用', '人工湖 OR 伏流水 供水', '聯通管 OR 送水管 水利署', '取水口 污染 停止取水',
         '頭前溪 OR 寶山水庫', '高屏溪 OR 東港溪 原水', '科學園區 用水 再生水']
KEEP_WORD = re.compile('水庫|淨水|自來水|供水|限水|停水|缺水|海淡|海水淡化|再生水|伏流水|取水|原水|人工湖|攔河堰|聯通管|送水管|水源|枯水|旱')
ROUTINE = re.compile('停水|儲水|沒水|洗澡|破管|爆管|破裂|搶修|復水|管破')   # 每天都有的施工、破管停水，和水源無關
SOURCE = re.compile('水庫|淨水|海淡|海水淡化|再生水|人工湖|伏流水|攔河堰|限水|減壓|枯旱|旱象|水情|污染|濁度|原水')
ABROAD = re.compile('越南|廣治|中國大陸|香港|澳門|日本|印度|泰國|菲律賓|馬來西亞|美國|歐洲|非洲')
MAX_NEWS = 25


def grams(t):
    t = re.sub(r'[\W\d_a-zA-Z]', '', t)
    return {t[i:i + 2] for i in range(len(t) - 1)}


def keep(t):
    return bool(KEEP_WORD.search(t)) and not ABROAD.search(t) and not (ROUTINE.search(t) and not SOURCE.search(t))


def merge_same(items):
    """同一件事很多家都會報：標題有四成以上的詞一樣就併成一則，記下另外還有幾則。"""
    out = []
    for i in items:
        g = grams(i['title'])
        for o in out:
            h = grams(o['title'])
            if g and h and len(g & h) / min(len(g), len(h)) >= .4:
                o['more'] = o.get('more', 0) + 1
                break
        else:
            out.append(i)
    return out


def parse(body):
    return list(csv.DictReader(io.StringIO(body.decode('utf-8-sig'))))


def official():
    out, bad = [], []
    for name, title, keys, least in WATCH:
        p = KEEP / 'official' / f'{name}.csv'
        try:
            _, new = http_get(TWC + name + '.csv')
            N = parse(new)
            if len(N) < least or not all(k in N[0] for k in keys):
                raise RuntimeError(f'只有 {len(N)} 列，或欄位變了')
        except Exception as e:   # noqa: BLE001
            bad.append(f'{title}（{str(e)[:100]}）')
            continue
        old = p.read_bytes() if p.exists() else b''
        if new == old:
            continue
        O = parse(old) if old else []
        # 同名的淨水場很多，名字加上第幾個一起比
        def ix(L):
            m, c = {}, {}
            for r in L:
                k = ' '.join((r.get(x) or '').strip() for x in keys)
                c[k] = c.get(k, 0) + 1
                m[k + (f'#{c[k]}' if c[k] > 1 else '')] = r
            return m
        a, b = ix(O), ix(N)
        add, gone = [k for k in b if k not in a], [k for k in a if k not in b]
        diff = [(k, [f for f in b[k] if (a[k].get(f) or '').strip() != (b[k].get(f) or '').strip()]) for k in b if k in a]
        diff = [(k, f) for k, f in diff if f]
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(new)
        if not (add or gone or diff):
            continue
        L = [f'**{title}**（{TWC}{name}.csv）']
        L += [f'- 新增：{k}' for k in add[:20]] + [f'- 不見了：{k}' for k in gone[:20]]
        for k, f in diff[:30]:
            L.append(f'- 改了 {k}：' + '；'.join(f'{x}「{(a[k].get(x) or "空白").strip()[:60]}」→「{(b[k].get(x) or "空白").strip()[:60]}」' for x in f))
        n = len(add) + len(gone) + len(diff)
        out.append('\n'.join(L) + (f'\n- 共 {n} 處，只列前面的' if n > 70 else ''))
    return out, bad


def news():
    p = KEEP / 'pending' / 'news.json'
    old = load(p, {'items': []})['items']
    seen, titles, new, fail = {i['link'] for i in old}, {i['key'] for i in old}, [], 0
    for q in TERMS:
        try:
            _, body = http_get(NEWS + urllib.parse.urlencode({'q': q + ' when:8d', 'hl': 'zh-TW', 'gl': 'TW', 'ceid': 'TW:zh-Hant'}), tries=2)
            R = ET.fromstring(body)
        except Exception as e:   # noqa: BLE001
            fail += 1
            log('notice', f'新聞「{q}」這次抓不到：{str(e)[:80]}')
            continue
        for it in R.iter('item'):
            link, t = (it.findtext('link') or '').strip(), (it.findtext('title') or '').strip()
            src = it.find('source')
            media = (src.text or '').strip() if src is not None else ''
            t = re.sub(r'\s*-\s*' + re.escape(media) + '$', '', t) if media else t
            key = re.sub(r'\W', '', t)[:24]
            if not link.startswith('http') or link in seen or key in titles or not keep(t):
                continue
            try:
                d = parsedate_to_datetime(it.findtext('pubDate')).astimezone(NOW.tzinfo)
                if (NOW - d).days > 14:
                    continue
                d = d.date().isoformat()
            except (TypeError, ValueError):
                d = ''
            seen.add(link)
            titles.add(key)
            new.append({'title': t, 'key': key, 'media': media, 'date': d, 'link': link})
    new.sort(key=lambda i: i['date'], reverse=True)
    if new:
        save(p, {'note': '看過的新聞標題，只用來避免重複列出。不會出現在網站上。', 'updated_at': NOW_ISO, 'items': (new + old)[:1500]})
    return merge_same(new)[:MAX_NEWS], fail == len(TERMS)


def md(s):   # 標題是別人寫的：把會變成連結、標註人的符號拿掉
    return re.sub(r'\s+', ' ', re.sub(r'[\[\]<>`|*_#@\\]|\w+://', ' ', s)).strip()


def main():
    O, bad = official()
    N, nofeed = news()
    S = []
    if O:
        S.append('## 台水的官方檔案改了\n\n這些會影響縣市資料。請用技能書 `tea-water-map-county` 重做有關的縣市，不要直接照抄。官方檔的新版本已經存進 `data/official/`。\n\n' + '\n\n'.join(O))
    if N:
        S.append(f'## 這週的水源新聞（{len(N)} 則）\n\n只有標題，還沒有查證。要寫進網站的，先打開原文確認數字和日期，再加進 `docs/data/stories.json`。\n\n' + '\n'.join(f"- {i['date']} [{md(i['title'])}]({i['link']})（{md(i['media'])}" + (f"，另有 {i['more']} 則" if i.get('more') else '') + '）' for i in N))
    rp = ROOT / 'review.md'
    if S:
        rp.write_text('\n\n'.join(S) + '\n', encoding='utf-8')
    elif rp.exists():
        rp.unlink()
    T = ['### 每週檢查', f'- 官方檔案：{"有改動" if O else "沒有改動"}' + (f'；抓不到：{"、".join(bad)}' if bad else ''), f'- 新聞：{len(N)} 則' + ('（來源抓不到）' if nofeed else '')]
    summary('\n'.join(T))
    output(review=str(bool(S)).lower(), title=f'每週檢查 {NOW.date().isoformat()}：' + '、'.join(x for x in (['官方資料有改'] if O else []) + ([f'新聞 {len(N)} 則'] if N else [])))
    for b in bad:
        log('warning', f'官方檔案抓不到：{b}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
