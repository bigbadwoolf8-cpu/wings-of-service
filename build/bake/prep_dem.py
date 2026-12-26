# Resamples the Copernicus GLO-30 DEM (WGS84 GeoTIFF) into the game's local grids.
# Home base at Navi Mumbai; x east, z south (north is -z), metres, local equirectangular projection.
# Writes region.f32 (4096^2 @ 72 m), cont.f32 (1024^2 @ 800 m) and dem_meta.json next to this file.
import json, sys, os, numpy as np, tifffile
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/dem/output_hh.tif'
OUT = sys.argv[2] if len(sys.argv) > 2 else HERE

BASE = (18.99, 73.07)                      # home base (lat, lon)
FIELDS = [('Pune (Lohegaon)', 18.582, 73.920), ('Baramati', 18.226, 74.590), ('Shirdi', 19.690, 74.370)]
LAT0, LON0 = BASE
MX = 111320.0 * np.cos(np.radians(LAT0)); MZ = 110574.0

with tifffile.TiffFile(SRC) as t:
    p = t.pages[0]
    sx, sy = p.tags['ModelPixelScaleTag'].value[:2]
    tie = p.tags['ModelTiepointTag'].value
    dem = p.asarray().astype(np.float32)
LONW, LATN = tie[3], tie[4]
NR_, NC_ = dem.shape
print('dem', dem.shape, 'lon', LONW, LONW + NC_ * sx, 'lat', LATN - NR_ * sy, LATN)

def to_xz(lat, lon): return (lon - LON0) * MX, -(lat - LAT0) * MZ
def to_ll(x, z): return LAT0 - z / MZ, LON0 + x / MX

# ---- water and sea depth: DEM water is 0; depth grows with distance from the shore
water = dem <= 0.5
# keep only water connected to the open sea (large components), small inland pits stay land
lab, n = ndimage.label(water)
sizes = ndimage.sum(water, lab, range(1, n + 1))
big = np.zeros(n + 1, bool); big[1:] = sizes > 20000
sea = big[lab]
dist = ndimage.distance_transform_edt(sea[::4, ::4]) * 4 * 30.0     # metres from shore (coarse)
dist = ndimage.zoom(dist, 4, order=1)[:NR_, :NC_]
depth = np.where(sea, -(2.0 + np.minimum(dist * 0.004, 40.0) + np.maximum(0, dist - 10000) * 0.01), 0)
h = np.where(sea, depth, np.maximum(dem, 0.6)).astype(np.float32)
h = np.where(~sea & (dem <= 0.5), 1.0, h)
del dist, depth, lab

# coast line at the north and south edges, for extending the map beyond the DEM
def coast_lon(row):
    land = np.where(~sea[row])[0]
    return LONW + (land[0] if len(land) else NC_ // 3) * sx
COAST_N, COAST_S = coast_lon(5), coast_lon(NR_ - 6)

def noise2(x, z, scale, seed):
    # smooth value noise from a random lattice (bilinear), used only beyond the DEM
    rs = np.random.RandomState(seed); g = rs.rand(258, 258).astype(np.float32)
    u = (x / scale) % 256 + 1; v = (z / scale) % 256 + 1
    return ndimage.map_coordinates(g, [v.ravel(), u.ravel()], order=1, mode='wrap').reshape(x.shape)

def fallback(x, z):
    lat, lon = to_ll(x, z)
    t = np.clip((LATN - lat) / (NR_ * sy), 0, 1)
    cl = COAST_N + (COAST_S - COAST_N) * t
    dkm = (lon - cl) * MX / 1000.0                                  # km inland (+) / offshore (-)
    hills = 520 + 160 * noise2(x, z, 9000, 3) + 120 * noise2(x, z, 2500, 4) - 60
    ghat = 200 + 500 * np.clip((dkm - 10) / 40, 0, 1) * (0.6 + 0.6 * noise2(x, z, 6000, 5))
    land = np.where(dkm < 55, ghat, hills)
    seaH = -(3 + np.clip(-dkm, 0, 400) * 2.5)
    return np.where(dkm > 0, land, seaH).astype(np.float32)

def sample(x, z):
    lat, lon = to_ll(x, z)
    r = (LATN - lat) / sy - 0.5; c = (lon - LONW) / sx - 0.5
    inside = (r >= 0) & (r <= NR_ - 1) & (c >= 0) & (c <= NC_ - 1)
    v = ndimage.map_coordinates(h, [np.clip(r, 0, NR_ - 1).ravel(), np.clip(c, 0, NC_ - 1).ravel()], order=1).reshape(x.shape)
    fb = fallback(x, z)
    # blend to the fallback over 6 km at the DEM border
    er = np.minimum(np.minimum(r, NR_ - 1 - r) * 30.9, np.minimum(c, NC_ - 1 - c) * 29.3)
    w = np.clip(er / 6000.0, 0, 1) * inside
    return (fb + (v - fb) * w).astype(np.float32)

def grid(n, cell, cx, cz, rows=256):
    out = np.empty((n, n), np.float32)
    ox, oz = cx - cell * n / 2, cz - cell * n / 2
    xs = ox + np.arange(n) * cell
    for r0 in range(0, n, rows):
        zz = oz + np.arange(r0, min(n, r0 + rows)) * cell
        X, Z = np.meshgrid(xs, zz)
        out[r0:r0 + len(zz)] = sample(X, Z)
    return out, ox, oz

# region centred on the DEM centre
cx, cz = to_xz(LATN - NR_ * sy / 2, LONW + NC_ * sx / 2)
cx, cz = float(round(cx / 100) * 100), float(round(cz / 100) * 100)
NR, RC = 4096, 72.0
print('region centre', cx, cz)
reg, rox, roz = grid(NR, RC, cx, cz)
NC, CC = 1024, 800.0
cont, cox, coz = grid(NC, CC, 0.0, 0.0)
reg.tofile(os.path.join(OUT, 'region.f32')); cont.tofile(os.path.join(OUT, 'cont.f32'))

def hat(x, z):
    return float(sample(np.array([[x]]), np.array([[z]]))[0, 0])
def box_mean(x, z, hx, hz):
    X, Z = np.meshgrid(np.linspace(x - hx, x + hx, 15), np.linspace(z - hz, z + hz, 15))
    v = sample(X, Z); return float(v.mean()), float(v.max() - v.min()), float((v < 0.5).mean())

# ---- flats: home runway, weapons range, outlying airfields
flats = []
e, rel, wet = box_mean(300, 0, 1600, 2800)
flats.append(dict(x=300, z=0, hx=1600, hz=2800, elev=round(max(6.0, e), 1), blend=2500, name='home'))
# weapons range: the flattest dry ground 8-15 km from base
best = None
for r in range(8000, 15001, 1000):
    for a in np.linspace(0, 2 * np.pi, 24, endpoint=False):
        x, z = r * np.cos(a), r * np.sin(a)
        e, rel, wet = box_mean(x, z, 1200, 1200)
        if wet > 0.02 or e < 3: continue
        s = rel + abs(r - 11000) * 0.002
        if best is None or s < best[0]: best = (s, x, z, e)
_, rx, rz, re_ = best
flats.append(dict(x=round(rx), z=round(rz), hx=1200, hz=1200, elev=round(max(4.0, re_), 1), blend=1500, name='range'))
for name, la, lo in FIELDS:
    x, z = to_xz(la, lo); e, rel, wet = box_mean(x, z, 900, 2000)
    flats.append(dict(x=round(x), z=round(z), hx=900, hz=2000, elev=round(e, 1), blend=2600, name=name))
# carrier operating area: open water west of the base, at least 12 km from the shore
car = None
for dx in range(-25000, -90001, -2500):
    for dz in (8000, 0, 16000, -8000, 24000):
        ok = all(hat(dx + ox_, dz + oz_) < -1.0 for ox_ in (-12000, 0, 12000) for oz_ in (-12000, 0, 12000))
        if ok: car = (dx, dz); break
    if car: break
meta = dict(base=dict(lat=LAT0, lon=LON0), sea=-1, flats=flats, carrier=dict(x=car[0], z=car[1]),
            region=dict(n=NR, cell=RC, ox=rox, oz=roz), cont=dict(n=NC, cell=CC, ox=cox, oz=coz))
json.dump(meta, open(os.path.join(OUT, 'dem_meta.json'), 'w'), indent=1)
print(json.dumps(meta, indent=1))
print('region h', reg.min(), reg.max(), 'cont', cont.min(), cont.max())
with open(os.path.join(OUT, 'flats.txt'), 'w') as f:
    f.write('%d %d %d\n' % (len(flats), car[0], car[1]))
    for F in flats: f.write('%g %g %g %g %g %g %s\n' % (F['x'], F['z'], F['hx'], F['hz'], F['elev'], F['blend'], F['name'].replace(' ', '_')))
    f.write('%g %g\n' % (rox + NR * RC / 2, roz + NR * RC / 2))
