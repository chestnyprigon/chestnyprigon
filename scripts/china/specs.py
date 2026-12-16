"""Rebuild the car_id dictionary from the normalized Dongchedi exports."""
import json, re, sqlite3, sys
from pathlib import Path
specs = {}
for name in ['publication','mercedes.normalized']:
    db = sqlite3.connect((Path(sys.argv[1]).resolve()/f'cars.china.{name}.db').as_uri()+'?mode=ro',uri=True)
    key = 'name_raw' if name=='publication' else 'option_key_raw'
    for cid, k, v in db.execute(f"select car_id,{key},value_raw from prepared_trim_options where {key} in ('电动机总功率(kW)','电动机总功率(kW）','电动机总功率','驱动方式','变速箱类型','车身结构','能源类型','电动机最大功率(kW)','发动机最大功率(kW)','最大功率(kW)')"):
        item=specs.setdefault(str(cid),{})
        m=re.match(r'^(\d+(?:\.\d+)?)',str(v))
        if '功率' in k and m and float(m[1])>0:
            field='engine' if '发动机' in k else 'peak' if '电动机' in k else 'rated'
            if field!='rated' or field not in item: item[field]=float(m[1])
        if k=='驱动方式':
            for src, dst in [('前驱','Передний'),('后驱','Задний'),('四驱','Полный')]:
                if src in str(v): item['drive']=dst
        if k=='变速箱类型':
            for src,dst in [('手动','Механическая'),('自动','Автоматическая'),('双离合','Робот'),('无级','Вариатор'),('固定齿比','Редуктор')]:
                if src in str(v): item['box']=dst
        if k=='车身结构':
            for src,dst in [('三厢','Седан'),('两厢','Хэтчбек'),('SUV','Внедорожник / кроссовер'),('MPV','Минивэн'),('皮卡','Пикап'),('轻客','Лёгкий коммерческий фургон')]:
                if src in str(v): item['body']=dst
    for cid,raw in db.execute("select car_id,min(trim_raw) from prepared_cars where car_id is not null group by car_id having count(distinct trim_raw)=1"):
        item=specs.setdefault(str(cid),{})
        label=' '.join(re.findall(r'[a-zA-Z0-9]+(?:[.\-+][a-zA-Z0-9]+)*',raw or ''))
        label=re.sub(r'\s+\d$','',label)
        if len(label)>1 and not label.isdigit(): item['trim']=label
    if name!='publication':
        for cid,kw in db.execute('select car_id,ev_peak_power_kw from prepared_cars where ev_peak_power_kw>0'):
            specs.setdefault(str(cid),{})['peak']=kw
if len(sys.argv)>2:
    for cid,ev in json.loads(Path(sys.argv[2]).read_text())['profiles'].items():
        item=specs.setdefault(cid,{})
        if ev.get("peak"):item['peak']=ev['peak']
        drive=ev.get('drive') or ''
        for src,dst in [('前驱','Передний'),('后驱','Задний'),('四驱','Полный')]:
            if src in drive:item['drive']=dst
        if '单速' in str(ev['box']):item['box']='Редуктор'
        for k,v in [('SUV','Внедорожник / кроссовер'),('三厢','Седан'),('两厢','Хэтчбек'),('MPV','Минивэн'),('掀背','Лифтбек'),('厢式','Лёгкий коммерческий фургон')]:
            if k in str(ev['body']):item['body']=v
        raw=ev.get('trim') or ''
        for k,v in [('四驱',' AWD '),('后驱',' RWD '),('前驱',' FWD '),('长续航',' Long Range '),('标准版',' Standard '),('高性能',' Performance ')]:
            raw=raw.replace(k,v)
        code=' '.join(re.findall(r'[A-Za-z0-9]+(?:[.+-][A-Za-z0-9]+)*',raw))
        if len(code)>1 and not code.isdigit():item['trim']=code
print({k:sum(k in v for v in specs.values()) for k in ['trim','body','drive','box','peak']})
Path(__file__).with_name('specs.json').write_text(json.dumps({k:v for k,v in specs.items() if v},ensure_ascii=False,sort_keys=True,indent=1)+'\n')
