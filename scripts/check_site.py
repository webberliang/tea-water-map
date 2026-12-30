#!/usr/bin/env python3
"""發布前的檢查。有錯就停止發布，線上維持上一版。用法：python scripts/check_site.py"""
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

D = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / 'docs')
bad, J, n = [], {}, 0
for p in sorted(D.rglob('*')):
    if p.suffix in ('.json', '.geojson'):
        n += 1
        try:
            d = json.loads(p.read_text(encoding='utf-8'))
            if p.parent != D / 'tw/base/p':
                J[p.relative_to(D).as_posix()] = d
        except ValueError as e:
            bad.append(f'{p.relative_to(D)} 讀不進來：{e}')
    elif p.is_file() and p.stat().st_size == 0 and p.name != '.nojekyll':
        bad.append(f'{p.relative_to(D)} 是空的')

node = shutil.which('node')
for f in ('app.js', 'layers3d.js', 'layers/layers.js'):
    if not (D / f).exists():
        bad.append(f'少了 {f}')
    elif node:
        r = subprocess.run([node, '--check', str(D / f)], capture_output=True, text=True, encoding='utf-8')
        if r.returncode:
            bad.append(f'{f} 語法錯誤：' + ' '.join(r.stderr.split())[:300])

# 主程式要讀的檔案都在
app = (D / 'app.js').read_text(encoding='utf-8') if (D / 'app.js').exists() else ''
for name in ('CORE_FILES', 'STAGE1_FILES', 'STAGE2_FILES'):
    m = re.search(r'const ' + name + r' = \{(.*?)\n\};', app, re.S)
    if not m:
        bad.append(f'app.js 找不到 {name}')
        continue
    bad += [f'app.js 要讀 {f}，但沒有這個檔' for f in re.findall(r"'([\w./-]+\.(?:json|geojson))'", m[1]) if not (D / f).exists()]
for h, css in (('index.html', D), ('layers/index.html', D / 'layers')):
    for f in re.findall(r'(?:href|src)="([\w./-]+\.(?:css|js))(?:\?v=\d+)?"', (D / h).read_text(encoding='utf-8')):
        if not (css / f).exists():
            bad.append(f'{h} 引用 {f}，但沒有這個檔')

# 每天自動更新的數字
R = J.get('data/reservoirs.json', {}).get('items', [])
if len(R) < 4:
    bad.append(f'reservoirs.json 只有 {len(R)} 座水庫')
for r in R:
    if r.get('pct') is not None and not 0 <= r['pct'] <= 100:
        bad.append(f"{r.get('name')} 的蓄水率是 {r['pct']}")
    if not r.get('observed'):
        bad.append(f"{r.get('name')} 沒有資料時間")
LV = {'水情正常', '水情稍緊', '一階限水', '二階限水', '三階限水'}
A = [('新竹', J.get('data/water_alert_hsinchu.json', {}))] + list(J.get('data/alerts.json', {}).get('regions', {}).items())
for k, a in A:
    if (a.get('latest_record') or {}).get('level') not in LV:
        bad.append(f'{k} 的燈號不對：{a.get("latest_record")}')
if len(J.get('data/penalties.json', {}).get('facilities', [])) < 100:
    bad.append('penalties.json 的場所太少')
for rg in 'kl tp nt ty tc ch nl yl cy pt il hl tt ph km lc'.split():
    if not J.get(f'tw/r/{rg}.json', {}).get('nodes', {}).get('features'):
        bad.append(f'tw/r/{rg}.json 沒有設施')

# 地名表是從各區資料檔抄出來的，對不起來時選單和搜尋會少地方
if D.resolve() == Path(__file__).resolve().parents[1] / 'docs':
    r = subprocess.run([sys.executable, str(Path(__file__).with_name('build_places.py')), '--check'], capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        bad.append((r.stdout.strip() or r.stderr.strip().splitlines()[-1])[:200])

if bad:
    print(f'檢查沒過（{len(bad)} 項）：')
    for b in bad[:40]:
        print('  ✗ ' + b)
    sys.exit(1)
print(f'檢查通過：{n} 個資料檔、{len(R)} 座水庫、{len(A)} 區燈號' + ('' if node else '（沒有裝 Node.js，略過程式語法檢查）'))
