#!/usr/bin/env python3
"""Summarize shot telemetry and produce an empirical CDF plot from actual server CSV logs."""
import argparse, csv, math, statistics
from pathlib import Path


def percentile(values, p):
    if not values: return float('nan')
    data=sorted(values); pos=(len(data)-1)*p; lo=math.floor(pos); hi=math.ceil(pos)
    return data[lo] if lo==hi else data[lo]*(hi-pos)+data[hi]*(pos-lo)


def load_shots(path):
    groups={}
    with open(path,newline='',encoding='utf-8') as f:
        for row in csv.DictReader(f):
            try: value=float(row['spatial_error_px'])
            except (ValueError,KeyError,TypeError): continue
            if not math.isfinite(value): continue
            key=(row.get('mode','unknown'),row.get('profile','unknown'))
            groups.setdefault(key,[]).append(value)
    return groups


def load_ticks(path):
    vals=[]
    with open(path,newline='',encoding='utf-8') as f:
        for row in csv.DictReader(f):
            try: vals.append(float(row['interval_ms']))
            except (ValueError,KeyError,TypeError): pass
    return vals


def main():
    ap=argparse.ArgumentParser(); ap.add_argument('shots',type=Path); ap.add_argument('--ticks',type=Path); ap.add_argument('--out',type=Path,default=Path('cdf.png')); args=ap.parse_args()
    groups=load_shots(args.shots)
    if not groups: raise SystemExit('No numeric spatial_error_px samples found in the CSV.')
    print('mode,profile,n,mean_px,p50_px,p90_px,p99_px')
    for (mode,profile),v in sorted(groups.items()):
        print(f'{mode},{profile},{len(v)},{statistics.mean(v):.4f},{percentile(v,.50):.4f},{percentile(v,.90):.4f},{percentile(v,.99):.4f}')
    if args.ticks:
        ticks=load_ticks(args.ticks)
        if len(ticks)>1: print(f'\nTick samples: {len(ticks)} | mean interval: {statistics.mean(ticks):.4f} ms | population jitter: {statistics.pstdev(ticks):.4f} ms')
    try:
        import matplotlib.pyplot as plt
    except ImportError: raise SystemExit('Install matplotlib: python -m pip install matplotlib')
    for (mode,profile),v in sorted(groups.items()):
        ordered=sorted(v); y=[(i+1)/len(ordered) for i in range(len(ordered))]
        plt.plot(ordered,y,label=f'{mode} / Profile {profile}')
    plt.xlabel('Spatial hit-registration error (pixels)'); plt.ylabel('Empirical cumulative probability'); plt.title('NetworkLab Arena — Spatial Error CDF'); plt.grid(True,alpha=.25); plt.legend(); plt.tight_layout(); plt.savefig(args.out,dpi=180); print(f'\nCDF saved to {args.out}')

if __name__=='__main__': main()
