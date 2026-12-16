"""Export confirmed BEV configuration links and translated options for the one-time repair."""
import sqlite3, json, re, sys
from pathlib import Path
root=Path(sys.argv[1]).resolve()
c=sqlite3.connect((root/'cars.china.bulk.db').as_uri()+'?mode=ro',uri=True)
c.execute("attach database ? as prepared",((root/'cars.china.prepared.db').as_uri()+'?mode=ro',))
mapping={}
profiles={}
for sku,cid,series,year,raw,body,drive,box in c.execute("select sku_id,car_id,series_id,model_year_attr,trim_raw,body_type_raw,drive_type_raw,transmission_raw from cars where fuel_type_raw='纯电动' and car_id is not null"):
    mapping[str(sku)]=str(cid)
    profiles.setdefault(str(cid),dict(series_id=str(series),model_year=year,trim=raw,body=body,drive=drive,box=box,options=[]))
seen=set()
for sku,category,label,value in c.execute("select o.sku_id,o.category_ru,o.name_ru,o.value_ru from prepared.prepared_options o join (select min(sku_id) sku_id from cars where fuel_type_raw='纯电动' group by car_id) r using(sku_id) where o.name_ru is not null and o.value_ru is not null order by o.id"):
    cid=mapping.get(str(sku))
    if not cid or (cid,label) in seen or re.search('[一-鿿]',str(category)+label+value) or value in ['-','—',''] or 'цена' in label.lower():continue
    seen.add((cid,label))
    profiles[cid]['options'].append([category or 'Прочее',label,value])
for cid,raw in c.execute("select car_id,payload_json from bulk_car_config_cache"):
    if str(cid) not in profiles:continue
    info=json.loads(raw).get('data',{}).get('car_info') or []
    if not info:continue
    for field in ['total_electric_power','electric_max_power','max_power']:
        v=str(info[0]['info'].get(field,{}).get('value'))
        if re.match(r'^\d+(\.\d+)?$',v) and float(v)>0:
            profiles[str(cid)]['peak']=float(v)
            break
print(len(mapping),len(profiles),sum(len(p['options']) for p in profiles.values()))
Path(sys.argv[2]).write_text(json.dumps(dict(mapping=mapping,profiles=profiles),ensure_ascii=False))
