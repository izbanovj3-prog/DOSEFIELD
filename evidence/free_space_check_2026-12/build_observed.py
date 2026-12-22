"""
Averages public AMS-02 (p, He) and ACE/CRIS (Z >= 5) fluxes over the Zeitlin et al. (2013) window
and writes observed_spectra.json. Post-hoc evidence only; the model does not read this file.

  pip install numpy cdflib          (made with cdflib from PyPI, Python 3.13)
  python3 build_observed.py <folder with the three CDF files> <out.json>

Input files (NASA CDAWeb archive, public mirror https://gov-nasa-hdrl-data1.s3.amazonaws.com/):
  spdf/cdaweb/data/international_space_station_iss/ams-02/27day_averages/2011/iss_27day-averages_ams-02_20110520_v01.cdf
  spdf/cdaweb/data/ace/cris/level_2_cdaweb/cris_h3/2011/ac_h3_cris_20110101_v04.cdf
  spdf/cdaweb/data/ace/cris/level_2_cdaweb/cris_h3/2012/ac_h3_cris_20120101_v04.cdf

Window: 2011-12-06 .. 2012-07-14 without the SEP days of SEP_MASK_DAYS_UTC (data/gcr/matthia2013.ts), 205 days.
CRIS is daily, so the mask is exact. AMS-02 is published per 27-day Bartels rotation, so:
  overlap  - every rotation weighted by its number of window days (rotations with SEP days included);
  clean    - only the rotations lying entirely inside the masked window.
"""
import hashlib, json, os, re, sys
import cdflib
import numpy as np
from cdflib import cdfepoch

SRC, OUT = sys.argv[1], sys.argv[2]
AMS = 'iss_27day-averages_ams-02_20110520_v01.cdf'
CRIS = ['ac_h3_cris_20110101_v04.cdf', 'ac_h3_cris_20120101_v04.cdf']
MASK = [('2012-01-23', '2012-01-29'), ('2012-03-07', '2012-03-15'), ('2012-05-17', '2012-05-17')]
day = lambda s: np.datetime64(s, 'D')
window = {d for d in np.arange(day('2011-12-06'), day('2012-07-15'))
          if not any(day(a) <= d <= day(b) for a, b in MASK)}
assert len(window) == 205
r = lambda x: float(f'{x:.6g}')
path = lambda f: os.path.join(SRC, f)
dates = lambda c: cdfepoch.to_datetime(c.varget('Epoch')).astype('datetime64[D]')
out = {
    'window': '2011-12-06..2012-07-14, SEP days masked (205 days)',
    'inputs_sha256': {f: hashlib.sha256(open(path(f), 'rb').read()).hexdigest() for f in [AMS] + CRIS},
    'units': 'AMS-02: 1/(m2 sr s GeV/n), edges GeV/n; CRIS: 1/(cm2 sr s MeV/n), edges MeV/n',
    'ams': {}, 'cris': {},
}
c = cdflib.CDF(path(AMS))
start = dates(c)
ov = np.array([len(set(np.arange(e, e + np.timedelta64(27, 'D'))) & window) for e in start], float)
for name, wt in (('overlap', ov), ('clean', np.where(ov == 27, ov, 0))):
    res = {'rotations': [[str(e), int(w)] for e, w in zip(start, wt) if w]}
    for sp, key in (('Pro', 'p'), ('He', 'He')):
        F = np.array(c.varget(sp + 'Flux'), float)
        T = np.array(c.varget(sp + 'Flux_TotErr'), float)
        W = wt[:, None] * (F > 0)
        res[key] = {'lo': [r(x) for x in np.ravel(c.varget(f'Bin{sp}Low'))],
                    'hi': [r(x) for x in np.ravel(c.varget(f'Bin{sp}High'))],
                    'flux': [r(x) for x in (F * W).sum(0) / W.sum(0)],
                    'totErr': [r(x) for x in (T * W).sum(0) / W.sum(0)]}
    out['ams'][name] = res
acc = {}
for f in CRIS:
    c = cdflib.CDF(path(f))
    m = np.array([d in window for d in dates(c)])
    info = c.cdf_info()
    for v in [x for x in info.zVariables + info.rVariables if x.startswith('flux_')]:
        F = np.array(c.varget(v), float)[m]
        N = np.array(c.varget('cnt_' + v[5:]), float)[m]
        ok = (F >= 0) & (F < 1e10)
        edges = [[float(x) for x in re.search(r'([\d.]+)-([\d.]+)', str(l)).groups()]
                 for l in np.ravel(c.varget('label_ebands_' + v))]
        a = acc.setdefault(v[5:], {'e': edges, 's': np.zeros(7), 'n': np.zeros(7), 'c': np.zeros(7)})
        a['s'] += np.where(ok, F, 0).sum(0)
        a['n'] += ok.sum(0)
        a['c'] += np.where(N > 0, N, 0).sum(0)
for el, a in acc.items():
    out['cris'][el] = {'edges': a['e'], 'flux': [r(x) for x in a['s'] / a['n']],
                       'counts': [int(x) for x in a['c']], 'days': int(a['n'].max())}
with open(OUT, 'w', newline='\n') as fh:
    json.dump(out, fh, indent=1)
    fh.write('\n')
