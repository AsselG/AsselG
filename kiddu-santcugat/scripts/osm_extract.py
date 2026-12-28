"""Makes data/osm-extract.json: playgrounds, named parks and squares, libraries and museums inside Sant Cugat del Vallès.

Data (c) OpenStreetMap contributors, ODbL, read from the open monthly Overture Maps release (which keeps OpenStreetMap's ids and tags).
The daily job uses it until the live OpenStreetMap service has answered once. Run it every month or two, places older than
config freshness.hide_after_days are hidden:   pip install pyarrow shapely && python3 scripts/osm_extract.py 2026-12-16.0
"""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
import shapely

TOWN = 'r347540'  # the municipality's relation in OpenStreetMap
BOX = (2.00, 41.42, 2.13, 41.52)
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'), tls_ca_file_path=os.environ.get('SSL_CERT_FILE'))

def read(kind, cols):
    d = ds.dataset(f'overturemaps-us-west-2/release/{sys.argv[1]}/{kind}/', filesystem=s3, format='parquet')
    b = lambda k: pc.field('bbox', k)
    return d.to_table(columns=cols + ['bbox', 'sources'], filter=(b('xmax') > BOX[0]) & (b('ymax') > BOX[1]) & (b('xmin') < BOX[2]) & (b('ymin') < BOX[3])).to_pylist()

with ThreadPoolExecutor() as ex:
    land, buildings, areas = ex.map(lambda a: read(*a), [
        ('theme=base/type=land_use', ['names', 'class', 'source_tags']), ('theme=buildings/type=building', ['names', 'class']),
        ('theme=divisions/type=division_area', ['geometry'])])
town = next(shapely.from_wkb(a['geometry']) for a in areas if a['sources'][0]['record_id'].split('@')[0] == TOWN)
out, date = [], ''
for x in land + buildings:
    src = next((s for s in x['sources'] if s['dataset'] == 'OpenStreetMap'), None)
    tags = dict(x.get('source_tags') or [])
    if x['class'] in ('library', 'museum'): tags['amenity' if x['class'] == 'library' else 'tourism'] = x['class']
    if x['names'] and x['names']['primary']: tags['name'] = x['names']['primary']
    wanted = tags.get('leisure') == 'playground' or ('name' in tags and (tags.get('leisure') in ('park', 'garden', 'recreation_ground') or tags.get('place') == 'square' or x['class'] in ('library', 'museum')))
    b = {k: round(v, 6) for k, v in x['bbox'].items()}
    lat, lon = round((b['ymin'] + b['ymax']) / 2, 6), round((b['xmin'] + b['xmax']) / 2, 6)
    if not src or not wanted or not town.contains(shapely.Point(lon, lat)): continue
    date = max(date, src['version'][:10])
    keep = {k: v for k, v in tags.items() if k in ('name', 'leisure', 'place', 'amenity', 'tourism', 'access', 'opening_hours', 'min_age', 'max_age', 'fee', 'toilets', 'wheelchair')}
    kind, oid = {'n': 'node', 'w': 'way', 'r': 'relation'}[src['record_id'][0]], int(src['record_id'][1:].split('@')[0])
    out.append({'type': kind, 'id': oid, 'tags': keep, 'center': {'lat': lat, 'lon': lon}, 'bounds': {'minlat': b['ymin'], 'maxlat': b['ymax'], 'minlon': b['xmin'], 'maxlon': b['xmax']}})
out.sort(key=lambda e: (e['type'], e['id']))
with open(os.path.join(os.path.dirname(__file__), '../data/osm-extract.json'), 'w') as f:
    f.write('{"credit":"(c) OpenStreetMap contributors, ODbL 1.0","date":"%s","area":"sant-cugat","elements":[\n' % date + ',\n'.join(json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in out) + '\n]}\n')
print(date, len(out), 'elements')
