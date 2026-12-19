"""Optional benchmark for RapidOCR with default PP-OCRv6. This script never visits browser pages."""
import argparse, json, pathlib, time, statistics
from rapidocr import RapidOCR
try:
    import psutil
except ImportError:
    psutil = None

def normalize(text): return ' '.join(str(text).casefold().split())
def ed(a,b):
    row=list(range(len(b)+1))
    for i,x in enumerate(a):
        nxt=[i+1]
        for j,y in enumerate(b):
            nxt.append(min(nxt[-1]+1,row[j+1]+1,row[j]+(x!=y)))
        row=nxt
    return row[-1]

p=argparse.ArgumentParser()
p.add_argument('--runs',type=int,default=3,choices=range(1,11))
a=p.parse_args()
base=pathlib.Path('results')
fixture=json.loads((base/'truth.json').read_text(encoding='utf-8'))
init=time.perf_counter()
engine=RapidOCR()
startup=(time.perf_counter()-init)*1000
rows=[]
for f in fixture:
    for i in range(a.runs):
        start=time.perf_counter()
        r=engine(str(base/f['file']),use_cls=False)
        ms=(time.perf_counter()-start)*1000
        raw=[] if r.txts is None else list(r.txts)
        boxes=[] if r.boxes is None else r.boxes.tolist()
        e=normalize(f['expected']);got=normalize(' '.join(raw))
        target=f['target'];point=[]
        if target:
            for t,b in zip(raw,boxes):
                if normalize(target['text'])==normalize(t):
                    point.append([sum(k[0] for k in b)/len(b),sum(k[1] for k in b)/len(b)])
        coord={'status':'not_applicable' if not target else 'not_found' if not point else 'ambiguous'}
        if target and len(point)==1:
            import math
            x,y=point[0];tx,ty,w,h=target['box']
            coord={'status':'measured','inside':tx<=x<=tx+w and ty<=y<=ty+h,'errorPx':math.hypot(x-tx-w/2,y-ty-h/2)}
        mem=psutil.Process().memory_info() if psutil else None
        rows.append(dict(engine='rapidocr',fixture=f['desc'],run=i+1,latencyMs=ms,cer=ed(e,got)/len(e),wer=ed(e.split(),got.split())/len(e.split()),target=coord,rssAfterMiB=mem.rss/2**20 if mem else None,peakRssMiB=getattr(mem,'peak_wset',0)/2**20 or None,actual=' '.join(raw)))
(base/'rapid-benchmark.json').write_text(json.dumps(dict(rows=rows,startupMs=startup),indent=2)+'\n',encoding='utf-8')
print(f'{len(rows)} measurements; median {statistics.median(x["latencyMs"] for x in rows):.0f} ms; results/rapid-benchmark.json')
