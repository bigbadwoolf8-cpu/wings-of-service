// Wings of Service terrain baker.
// Generates the continental and regional heightmaps from layered noise, runs a
// droplet-based hydraulic erosion pass on each, and writes the baked result
// (heights, normals, sediment, water flow), a tileable detail map and the four
// splat material textures to one binary file. Nothing here runs in the game.
//
//   gcc -O3 -march=native -ffast-math -o terrain terrain.c -lm
//   ./terrain out.bin [preview_dir]
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

// ---------------------------------------------------------------- noise
static inline uint32_t hash3(int32_t x, int32_t y, uint32_t s) {
  uint32_t h = (uint32_t)x * 374761393u + (uint32_t)y * 668265263u + s * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return h ^ (h >> 16);
}
static inline float grad(int32_t ix, int32_t iy, uint32_t s, float dx, float dy) {
  uint32_t h = hash3(ix, iy, s);
  float a = (h & 0xffff) * (6.2831853f / 65536.0f);
  return cosf(a) * dx + sinf(a) * dy;
}
static inline float fade(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
// Gradient noise in [-1,1] (approx). period > 0 makes it tile every `period` cells.
static float gnoise(float x, float y, uint32_t s, int period) {
  int32_t ix = (int32_t)floorf(x), iy = (int32_t)floorf(y);
  float fx = x - ix, fy = y - iy;
  int32_t x0 = ix, x1 = ix + 1, y0 = iy, y1 = iy + 1;
  if (period > 0) { x0 = ((x0 % period) + period) % period; x1 = ((x1 % period) + period) % period; y0 = ((y0 % period) + period) % period; y1 = ((y1 % period) + period) % period; }
  float a = grad(x0, y0, s, fx, fy), b = grad(x1, y0, s, fx - 1, fy);
  float c = grad(x0, y1, s, fx, fy - 1), d = grad(x1, y1, s, fx - 1, fy - 1);
  float u = fade(fx), v = fade(fy);
  return 1.41f * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
}
static float fbm(float x, float y, uint32_t s, int oct, float lac, float gain) {
  float sum = 0, amp = 1, n = 0;
  for (int i = 0; i < oct; i++) { sum += amp * gnoise(x, y, s + i * 101, 0); n += amp; amp *= gain; x = x * lac + 17.3f; y = y * lac - 9.1f; }
  return sum / n;
}
// Ridged multifractal: sharp crests, used for mountain ranges.
static float ridged(float x, float y, uint32_t s, int oct) {
  float sum = 0, amp = 0.5f, w = 1, n = 0;
  for (int i = 0; i < oct; i++) {
    float r = 1 - fabsf(gnoise(x, y, s + i * 31, 0));
    r = r * r * w; w = fminf(1, r * 2);
    sum += r * amp; n += amp; amp *= 0.5f; x = x * 2.03f + 5.1f; y = y * 2.03f - 3.7f;
  }
  return sum / n;
}
static float pfbm(float x, float y, uint32_t s, int oct, int period) { // periodic fbm
  float sum = 0, amp = 1, n = 0; int p = period;
  for (int i = 0; i < oct; i++) { sum += amp * gnoise(x, y, s + i * 77, p); n += amp; amp *= 0.5f; x *= 2; y *= 2; p *= 2; }
  return sum / n;
}
static inline float smooth(float e0, float e1, float x) { float t = (x - e0) / (e1 - e0); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
static inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }

// ---------------------------------------------------------------- world layout (must match terrain.js)
#define FIELD_ELEV 40.0f
typedef struct { float x, z, hx, hz, elev, blend; } Flat;
// home base, weapons range, then the outlying airfields chosen from the continental map
static char FLATNAME[8][64];
static float CARX = 32000, CARZ = 4000; static int SEA = 1;
static Flat FLATS[8] = { { 300, 0, 1600, 2800, FIELD_ELEV, 2500 }, { -7000, -11000, 1200, 1200, 60, 1500 } };
static int NFLAT = 2;
static float flatMix(float x, float z, float h) {
  for (int i = 0; i < NFLAT; i++) {
    const Flat *F = &FLATS[i];
    float dx = fmaxf(0, fabsf(x - F->x) - F->hx), dz = fmaxf(0, fabsf(z - F->z) - F->hz);
    float f = smooth(0, F->blend, sqrtf(dx * dx + dz * dz));
    h = F->elev + (h - F->elev) * f;
  }
  return h;
}
static float coastX(float z) {
  float c = 16500 + 2500 * gnoise(z / 30000.f, 3.3f, 11, 0) + 1500 * gnoise(z / 9000.f, 1.7f, 12, 0);
  float far = smooth(60000, 160000, fabsf(z));
  return c + far * 70000 * gnoise(z / 140000.f, 8.1f, 13, 0);
}
// Base continental elevation in metres before erosion.
static float continental(float x, float z) {
  float wx = x + 9000 * fbm(x / 70000.f, z / 70000.f, 21, 3, 2, 0.5f);
  float wz = z + 9000 * fbm(x / 70000.f + 4, z / 70000.f, 22, 3, 2, 0.5f);
  float d = coastX(z) - x + 3000 * fbm(wx / 12000.f, wz / 12000.f, 23, 3, 2, 0.5f); // inland distance
  // offshore islands far from the carrier area
  float isl = smooth(0.72f, 0.86f, fbm(x / 26000.f, z / 26000.f, 24, 4, 2, 0.5f) * 0.5f + 0.5f) * smooth(55000, 75000, -d) * smooth(30000, 50000, fabsf(z));
  float land = smooth(-2500, 2500, d);
  float distO = sqrtf(x * x + z * z);
  float inland = smooth(4000, 60000, d);
  float mMask = smooth(0.42f, 0.7f, fbm(wx / 90000.f, wz / 90000.f, 25, 3, 2, 0.5f) * 0.5f + 0.5f + 0.25f * inland) * smooth(6000, 26000, distO) * smooth(2000, 20000, d);
  float plains = 15 + 0.0025f * fmaxf(0, d) + 90 * (fbm(wx / 9000.f, wz / 9000.f, 26, 4, 2, 0.5f) * 0.5f + 0.5f) * smooth(0, 8000, d);
  float hills = 420 * powf(fmaxf(0, fbm(wx / 14000.f, wz / 14000.f, 27, 5, 2, 0.5f) + 0.3f), 1.3f) * smooth(2500, 9000, distO);
  float mtn = 3300 * powf(ridged(wx / 42000.f, wz / 42000.f, 28, 6), 1.6f) * mMask;
  float basin = smooth(2500, 9000, distO) * smooth(1800, 6000, sqrtf((x + 7000) * (x + 7000) + (z + 11000) * (z + 11000)));
  float hl = 30 + (plains - 30) * (0.25f + 0.75f * basin) + hills * basin + mtn * smooth(7000, 20000, distO) * smooth(3500, 12000, sqrtf((x + 7000) * (x + 7000) + (z + 11000) * (z + 11000)));
  float sea = -18 - 0.012f * fmaxf(0, -d) - 1800 * smooth(20000, 120000, -d);
  float h = sea + (hl - sea) * land;
  h = h + (220 + 600 * powf(fmaxf(0, fbm(x / 7000.f, z / 7000.f, 29, 4, 2, 0.5f) + 0.3f), 1.5f) - h) * isl * (h < 20 ? 1 : 0);
  return h;
}

// ---------------------------------------------------------------- grid
typedef struct { int n; float cell, ox, oz; float *h, *sed, *flow; } Grid; // ox,oz = world coords of texel (0,0)
static Grid grid_new(int n, float cell, float cx, float cz) {
  Grid g = { n, cell, cx - cell * n / 2, cz - cell * n / 2, 0, 0, 0 };
  g.h = calloc((size_t)n * n, 4); g.sed = calloc((size_t)n * n, 4); g.flow = calloc((size_t)n * n, 4);
  return g;
}
static float sample_bicubic(const Grid *g, float wx, float wz) {
  float fx = (wx - g->ox) / g->cell, fz = (wz - g->oz) / g->cell;
  int ix = (int)floorf(fx), iz = (int)floorf(fz); float tx = fx - ix, tz = fz - iz;
  float col[4];
  for (int j = -1; j <= 2; j++) {
    float p[4];
    for (int i = -1; i <= 2; i++) { int xx = ix + i, zz = iz + j; xx = xx < 0 ? 0 : xx >= g->n ? g->n - 1 : xx; zz = zz < 0 ? 0 : zz >= g->n ? g->n - 1 : zz; p[i + 1] = g->h[zz * g->n + xx]; }
    col[j + 1] = p[1] + 0.5f * tx * (p[2] - p[0] + tx * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + tx * (3 * (p[1] - p[2]) + p[3] - p[0])));
  }
  return col[1] + 0.5f * tz * (col[2] - col[0] + tz * (2 * col[0] - 5 * col[1] + 4 * col[2] - col[3] + tz * (3 * (col[1] - col[2]) + col[3] - col[0])));
}

// ---------------------------------------------------------------- droplet erosion
typedef struct { float inertia, capacity, minSlope, erode, deposit, evaporate, gravity; int maxSteps, radius; float hScale; } ErosionP;
static uint64_t rng_s = 0x9E3779B97F4A7C15ull;
static inline float frand(void) { rng_s ^= rng_s << 13; rng_s ^= rng_s >> 7; rng_s ^= rng_s << 17; return (rng_s >> 40) * (1.0f / 16777216.0f); }

// height and gradient at a fractional cell position (bilinear), heights in erosion units
static inline void hgrad(const float *h, int n, float x, float y, float *hh, float *gx, float *gy) {
  int ix = (int)x, iy = (int)y; float u = x - ix, v = y - iy;
  int i = iy * n + ix;
  float a = h[i], b = h[i + 1], c = h[i + n], d = h[i + n + 1];
  *gx = (b - a) * (1 - v) + (d - c) * v; *gy = (c - a) * (1 - u) + (d - b) * u;
  *hh = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}
static void erode(Grid *g, long drops, ErosionP P, int (*locked)(const Grid *, int, int)) {
  int n = g->n, R = P.radius;
  // erosion works in units of hScale metres so the parameters do not depend on the cell size
  float *h = malloc((size_t)n * n * 4);
  for (long i = 0; i < (long)n * n; i++) h[i] = g->h[i] / P.hScale;
  // brush weights
  int bw = 2 * R + 1; float *brush = malloc(bw * bw * 4); float bsum = 0;
  for (int j = -R; j <= R; j++) for (int i = -R; i <= R; i++) { float d = sqrtf(i * i + j * j); float w = d <= R ? 1 - d / R : 0; brush[(j + R) * bw + i + R] = w; bsum += w; }
  for (int k = 0; k < bw * bw; k++) brush[k] /= bsum;
  unsigned char *lock = calloc((size_t)n * n, 1);
  if (locked) for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) lock[y * n + x] = (unsigned char)locked(g, x, y);
  for (long d = 0; d < drops; d++) {
    float px = R + 1 + frand() * (n - 2 * R - 3), py = R + 1 + frand() * (n - 2 * R - 3);
    float dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (int s = 0; s < P.maxSteps; s++) {
      int nx = (int)px, ny = (int)py; float ox = px - nx, oy = py - ny;
      float hh, gx, gy; hgrad(h, n, px, py, &hh, &gx, &gy);
      dx = dx * P.inertia - gx * (1 - P.inertia); dy = dy * P.inertia - gy * (1 - P.inertia);
      float len = sqrtf(dx * dx + dy * dy); if (len < 1e-6f) { float a = frand() * 6.2831853f; dx = cosf(a); dy = sinf(a); len = 1; }
      dx /= len; dy /= len;
      px += dx; py += dy;
      if (px < R + 1 || py < R + 1 || px >= n - R - 2 || py >= n - R - 2) break;
      g->flow[ny * n + nx] += water;
      float nh, ngx, ngy; hgrad(h, n, px, py, &nh, &ngx, &ngy);
      float dh = nh - hh;
      if (nh < 0) { // reached the sea: drop everything gently and stop
        float dep = sed * 0.5f; int i = ny * n + nx;
        h[i] += dep * (1 - ox) * (1 - oy); h[i + 1] += dep * ox * (1 - oy); h[i + n] += dep * (1 - ox) * oy; h[i + n + 1] += dep * ox * oy;
        g->sed[i] += dep; break;
      }
      float cap = fmaxf(-dh, P.minSlope) * speed * water * P.capacity;
      int i = ny * n + nx;
      if (sed > cap || dh > 0) {
        float dep = dh > 0 ? fminf(dh, sed) : (sed - cap) * P.deposit;
        sed -= dep;
        float w00 = (1 - ox) * (1 - oy), w10 = ox * (1 - oy), w01 = (1 - ox) * oy, w11 = ox * oy;
        if (!lock[i]) h[i] += dep * w00; if (!lock[i + 1]) h[i + 1] += dep * w10; if (!lock[i + n]) h[i + n] += dep * w01; if (!lock[i + n + 1]) h[i + n + 1] += dep * w11;
        g->sed[i] += dep * w00; g->sed[i + 1] += dep * w10; g->sed[i + n] += dep * w01; g->sed[i + n + 1] += dep * w11;
      } else {
        float amt = fminf((cap - sed) * P.erode, -dh);
        for (int bj = -R; bj <= R; bj++) for (int bi = -R; bi <= R; bi++) {
          float w = brush[(bj + R) * bw + bi + R]; if (w <= 0) continue;
          int k = (ny + bj) * n + nx + bi; if (lock[k]) continue;
          float e = amt * w; if (h[k] < e) e = h[k] > 0 ? h[k] : 0;
          h[k] -= e; sed += e;
        }
      }
      speed = sqrtf(fmaxf(0, speed * speed - dh * P.gravity));
      water *= 1 - P.evaporate;
      if (water < 0.01f) break;
    }
    if ((d & 0x3ffff) == 0) { fprintf(stderr, "\r  erosion %3.0f%%", 100.0 * d / drops); }
  }
  fprintf(stderr, "\r  erosion 100%%\n");
  for (long i = 0; i < (long)n * n; i++) g->h[i] = h[i] * P.hScale;
  free(h); free(brush); free(lock);
}
// light thermal relaxation: limits slopes the droplets leave too steep and removes single-cell spikes
static void thermal(Grid *g, int iters, float talus) {
  int n = g->n; float *t = malloc((size_t)n * n * 4);
  for (int it = 0; it < iters; it++) {
    memcpy(t, g->h, (size_t)n * n * 4);
    for (int y = 1; y < n - 1; y++) for (int x = 1; x < n - 1; x++) {
      int i = y * n + x; float hc = t[i]; float tl = talus * g->cell;
      const int off[4] = { -1, 1, -n, n };
      for (int k = 0; k < 4; k++) { float dd = hc - t[i + off[k]]; if (dd > tl) { float m = (dd - tl) * 0.12f; g->h[i] -= m; g->h[i + off[k]] += m; } }
    }
  }
  free(t);
}

// ---------------------------------------------------------------- outputs
static void normals_info(const Grid *g, unsigned char *out, float sedNorm, float flowNorm) {
  int n = g->n;
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
    int xm = x > 0 ? x - 1 : 0, xp = x < n - 1 ? x + 1 : n - 1, ym = y > 0 ? y - 1 : 0, yp = y < n - 1 ? y + 1 : n - 1;
    float hx = (g->h[y * n + xp] - g->h[y * n + xm]) / ((xp - xm) * g->cell);
    float hz = (g->h[yp * n + x] - g->h[ym * n + x]) / ((yp - ym) * g->cell);
    float nx = -hx, ny = 1, nz = -hz, l = sqrtf(nx * nx + ny * ny + nz * nz); nx /= l; nz /= l;
    unsigned char *o = out + ((size_t)y * n + x) * 4;
    o[0] = (unsigned char)clampf(127.5f + nx * 127.5f, 0, 255); o[1] = (unsigned char)clampf(127.5f + nz * 127.5f, 0, 255);
    o[2] = (unsigned char)clampf(sqrtf(g->sed[y * n + x] / sedNorm) * 255, 0, 255);
    o[3] = (unsigned char)clampf(logf(1 + g->flow[y * n + x]) / flowNorm * 255, 0, 255);
  }
}
static void blur(float *a, int n, int r, int passes) {
  float *t = malloc((size_t)n * n * 4);
  for (int p = 0; p < passes; p++) {
    for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) { float s = 0; int c = 0; for (int k = -r; k <= r; k++) { int xx = x + k; if (xx < 0 || xx >= n) continue; s += a[y * n + xx]; c++; } t[y * n + x] = s / c; }
    for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) { float s = 0; int c = 0; for (int k = -r; k <= r; k++) { int yy = y + k; if (yy < 0 || yy >= n) continue; s += t[yy * n + x]; c++; } a[y * n + x] = s / c; }
  }
  free(t);
}
static void write_ppm(const char *path, const Grid *g, int mode) {
  FILE *f = fopen(path, "wb"); if (!f) return; int n = g->n;
  fprintf(f, "P6 %d %d 255\n", n, n);
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
    int xm = x > 0 ? x - 1 : 0, xp = x < n - 1 ? x + 1 : n - 1, ym = y > 0 ? y - 1 : 0, yp = y < n - 1 ? y + 1 : n - 1;
    float h = g->h[y * n + x];
    float hx = (g->h[y * n + xp] - g->h[y * n + xm]) / (2 * g->cell), hz = (g->h[yp * n + x] - g->h[ym * n + x]) / (2 * g->cell);
    float sh = clampf(0.55f + (-hx * 0.6f - hz * 0.6f) * 1.6f, 0, 1);
    float r, gg, b;
    if (h < 0) { r = 0.1f; gg = 0.25f; b = 0.45f; }
    else if (h < 300) { r = 0.35f; gg = 0.5f; b = 0.25f; }
    else if (h < 1200) { r = 0.45f; gg = 0.45f; b = 0.3f; }
    else if (h < 2100) { r = 0.55f; gg = 0.5f; b = 0.45f; }
    else { r = 0.95f; gg = 0.95f; b = 0.97f; }
    if (mode == 1) { float fl = logf(1 + g->flow[y * n + x]) / 9; if (fl > 0.45f && h > 0) { r = 0.2f; gg = 0.4f; b = 0.9f; } float s = sqrtf(g->sed[y * n + x]) / 6; if (s > 0.25f) { r = 0.8f; gg = 0.7f; b = 0.4f; } }
    unsigned char px[3] = { (unsigned char)(r * sh * 255), (unsigned char)(gg * sh * 255), (unsigned char)(b * sh * 255) };
    fwrite(px, 1, 3, f);
  }
  fclose(f);
}

// horizon-based ambient occlusion (sky visibility) from the final heights
static void bake_ao(const Grid *g, unsigned char *out, float step0) {
  int n = g->n;
  for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
    float h0 = g->h[y * n + x], occ = 0;
    for (int k = 0; k < 8; k++) {
      float a = k * 0.785398f, dx = cosf(a), dz = sinf(a), mx = 0, t = step0;
      for (int s = 0; s < 8; s++, t *= 1.9f) {
        int xx = x + (int)lrintf(dx * t / g->cell), zz = y + (int)lrintf(dz * t / g->cell);
        if (xx < 0 || zz < 0 || xx >= n || zz >= n) break;
        float e = (fmaxf(g->h[zz * n + xx], 0) - fmaxf(h0, 0)) / t; if (e > mx) mx = e;
      }
      occ += mx / sqrtf(1 + mx * mx); // sine of the horizon angle
    }
    out[(size_t)y * n + x] = (unsigned char)clampf((1 - occ / 8 * 1.3f) * 255, 0, 255);
  }
}

// ---------------------------------------------------------------- materials (tileable, 512x512 RGBA; A = height for blending)
#define MS 512
static void material(unsigned char *o, int kind) {
  for (int y = 0; y < MS; y++) for (int x = 0; x < MS; x++) {
    float u = x / (float)MS, v = y / (float)MS;
    float n1 = pfbm(u * 8, v * 8, 500 + kind * 10, 5, 8), n2 = pfbm(u * 32, v * 32, 600 + kind * 10, 3, 32), n3 = pfbm(u * 3, v * 3, 700 + kind, 3, 3);
    float r, g, b, hgt;
    if (kind == 0) { // grass: blades, clover patches, dry tips
      float bl = pfbm(u * 96, v * 24, 801, 2, 96) * 0.5f + 0.5f;
      float dry = smooth(0.1f, 0.6f, n3);
      r = 0.20f + 0.10f * dry + 0.05f * n1; g = 0.33f + 0.05f * n1 + 0.06f * bl - 0.03f * dry; b = 0.10f + 0.03f * n2;
      float soil = smooth(0.45f, 0.7f, n1 * 0.5f + 0.5f - bl * 0.3f) * 0.5f; r = r + (0.36f - r) * soil; g = g + (0.29f - g) * soil; b = b + (0.18f - b) * soil;
      r *= 0.82f + 0.36f * bl; g *= 0.82f + 0.36f * bl; b *= 0.82f + 0.36f * bl;
      hgt = 0.35f + 0.4f * bl + 0.15f * n1;
    } else if (kind == 1) { // rock: strata, cracks, lichen
      float strata = sinf((v * 22 + n1 * 3.5f) * 6.2831853f) * 0.5f + 0.5f;
      float crack = smooth(0.0f, 0.06f, fabsf(pfbm(u * 6, v * 6, 811, 4, 6)));
      float base = 0.42f + 0.12f * n1 + 0.06f * n2 + 0.06f * strata;
      r = base * 1.02f; g = base * 0.97f; b = base * 0.9f;
      float lichen = smooth(0.35f, 0.6f, n3) * 0.35f; r = r + (0.42f - r) * lichen; g = g + (0.44f - g) * lichen; b = b + (0.30f - b) * lichen;
      r *= 0.55f + 0.45f * crack; g *= 0.55f + 0.45f * crack; b *= 0.55f + 0.45f * crack;
      hgt = 0.5f + 0.35f * n1 + 0.15f * strata - 0.4f * (1 - crack);
    } else if (kind == 2) { // sand / gravel: ripples and pebbles
      float rip = sinf((u * 18 + v * 5 + n3 * 2.5f) * 6.2831853f) * 0.5f + 0.5f;
      float peb = smooth(0.55f, 0.75f, pfbm(u * 48, v * 48, 821, 2, 48) * 0.5f + 0.5f);
      float base = 0.68f + 0.07f * n1 + 0.06f * n2 + 0.05f * rip;
      r = base * 1.0f; g = base * 0.9f; b = base * 0.7f;
      r = r + (0.5f - r) * peb * 0.6f; g = g + (0.47f - g) * peb * 0.6f; b = b + (0.42f - b) * peb * 0.6f;
      hgt = 0.3f + 0.3f * rip + 0.4f * peb;
    } else { // snow: wind crust, blue shadows, sparkle
      float crust = pfbm(u * 12, v * 4, 831, 4, 12) * 0.5f + 0.5f;
      float base = 0.86f + 0.07f * n1 + 0.04f * crust;
      r = base * 0.97f; g = base * 0.98f; b = base * 1.02f;
      float rock = smooth(0.62f, 0.75f, n3 * 0.5f + 0.5f) * 0.5f; r = r + (0.35f - r) * rock; g = g + (0.34f - g) * rock; b = b + (0.33f - b) * rock;
      hgt = 0.4f + 0.4f * crust + 0.2f * n1 + rock;
    }
    unsigned char *p = o + ((size_t)y * MS + x) * 4;
    // store as sRGB-encoded bytes
    float c[3] = { r, g, b };
    for (int k = 0; k < 3; k++) { float l = clampf(c[k], 0, 1); float s = l <= 0.0031308f ? 12.92f * l : 1.055f * powf(l, 1 / 2.4f) - 0.055f; p[k] = (unsigned char)(s * 255 + 0.5f); }
    p[3] = (unsigned char)(clampf(hgt, 0, 1) * 255);
  }
}

// ---------------------------------------------------------------- main
static Grid *gC; // continental, used by the regional locked() callback
static int lockRegion(const Grid *g, int x, int y) {
  float wx = g->ox + x * g->cell, wz = g->oz + y * g->cell;
  for (int i = 0; i < NFLAT; i++) { const Flat *F = &FLATS[i]; if (fabsf(wx - F->x) < F->hx + 200 && fabsf(wz - F->z) < F->hz + 200) return 1; }
  return 0;
}
static void put(FILE *f, const void *p, size_t n) { fwrite(p, 1, n, f); size_t pad = (16 - n % 16) % 16; static const char z[16] = { 0 }; fwrite(z, 1, pad, f); }

static int pack(const char *out, Grid *C, Grid *Rg) {
  const int NC = C->n, NR = Rg->n; (void)NC; (void)NR;
  // ---- detail tile: 512 x 2 m, tileable, R = height, GB = gradient, A = variation
  const int ND = 512; unsigned char *det = malloc(ND * ND * 4); float *dh = malloc(ND * ND * 4);
  for (int y = 0; y < ND; y++) for (int x = 0; x < ND; x++) {
    float u = x / (float)ND * 16, v = y / (float)ND * 16;
    float r = 0, amp = 0.5f, w = 1, nsum = 0; int p = 16;
    for (int i = 0; i < 5; i++) { float q = 1 - fabsf(gnoise(u, v, 900 + i, p)); q = q * q * w; w = fminf(1, q * 2); r += q * amp; nsum += amp; amp *= 0.5f; u *= 2; v *= 2; p *= 2; }
    dh[y * ND + x] = r / nsum + 0.35f * pfbm(x / (float)ND * 8, y / (float)ND * 8, 950, 3, 8);
  }
  float mn = 1e9f, mx = -1e9f; for (int i = 0; i < ND * ND; i++) { mn = fminf(mn, dh[i]); mx = fmaxf(mx, dh[i]); }
  for (int y = 0; y < ND; y++) for (int x = 0; x < ND; x++) {
    float hv = (dh[y * ND + x] - mn) / (mx - mn);
    float gx = (dh[y * ND + (x + 1) % ND] - dh[y * ND + (x + ND - 1) % ND]) / (mx - mn) * 0.5f;
    float gz = (dh[((y + 1) % ND) * ND + x] - dh[((y + ND - 1) % ND) * ND + x]) / (mx - mn) * 0.5f;
    unsigned char *o = det + ((size_t)y * ND + x) * 4;
    o[0] = (unsigned char)(hv * 255 + 0.5f); o[1] = (unsigned char)clampf(127.5f + gx * 127.5f * 8, 0, 255); o[2] = (unsigned char)clampf(127.5f + gz * 127.5f * 8, 0, 255);
    o[3] = (unsigned char)clampf((pfbm(x / (float)ND * 4, y / (float)ND * 4, 970, 4, 4) * 0.5f + 0.5f) * 255, 0, 255);
  }
  // ---- materials
  unsigned char *mats = malloc((size_t)MS * MS * 4 * 4);
  for (int k = 0; k < 4; k++) { fprintf(stderr, "material %d\n", k); material(mats + (size_t)k * MS * MS * 4, k); }

  // ---- pack: heights as uint16 decimetres offset by 4000 m
  unsigned char *cInfo = malloc((size_t)(size_t)C->n * C->n * 4), *rInfo = malloc((size_t)(size_t)Rg->n * Rg->n * 4);
  normals_info(C, cInfo, 60, 10); normals_info(Rg, rInfo, 40, 9);
  uint16_t *cH = malloc((size_t)(size_t)C->n * C->n * 2), *rH = malloc((size_t)(size_t)Rg->n * Rg->n * 2);
  for (long i = 0; i < (long)(size_t)C->n * C->n; i++) cH[i] = (uint16_t)clampf(roundf((C->h[i] + 1500) * 10), 0, 65535);
  for (long i = 0; i < (long)(size_t)Rg->n * Rg->n; i++) rH[i] = (uint16_t)clampf(roundf((Rg->h[i] + 1500) * 10), 0, 65535);
  unsigned char *cAO = malloc((size_t)(size_t)C->n * C->n), *rAO = malloc((size_t)(size_t)Rg->n * Rg->n);
  fprintf(stderr, "ambient occlusion\n");
  bake_ao(C, cAO, 1200); bake_ao(Rg, rAO, 90);
  FILE *f = fopen(out, "wb");
  char fl[2400] = "["; for (int i = 0; i < NFLAT; i++) { char b[260]; snprintf(b, sizeof b, "%s{\"x\":%g,\"z\":%g,\"hx\":%g,\"hz\":%g,\"elev\":%g,\"blend\":%g,\"name\":\"%s\"}", i ? "," : "", FLATS[i].x, FLATS[i].z, FLATS[i].hx, FLATS[i].hz, FLATS[i].elev, FLATS[i].blend, FLATNAME[i]); strcat(fl, b); } strcat(fl, "]");
  char hdr[4000];
  int hl = snprintf(hdr, sizeof hdr,
    "{\"version\":3,\"sea\":%d,\"carrier\":{\"x\":%g,\"z\":%g},\"flats\":%s,\"hOffset\":1500,\"hScale\":0.1,"
    "\"cont\":{\"n\":%d,\"cell\":%g,\"ox\":%g,\"oz\":%g},"
    "\"region\":{\"n\":%d,\"cell\":%g,\"ox\":%g,\"oz\":%g,\"fade\":4000},"
    "\"detail\":{\"n\":%d,\"cell\":2},\"material\":{\"n\":%d,\"count\":4},"
    "\"order\":[\"contH\",\"contInfo\",\"regionH\",\"regionInfo\",\"detail\",\"materials\",\"contAO\",\"regionAO\"]}",
    SEA, CARX, CARZ, fl, C->n, C->cell, C->ox, C->oz, Rg->n, Rg->cell, Rg->ox, Rg->oz, ND, MS);
  uint32_t L = (uint32_t)hl; fwrite("WOST", 1, 4, f); fwrite(&L, 4, 1, f); fwrite(hdr, 1, hl, f);
  long pos = 8 + hl; char z[16] = { 0 }; fwrite(z, 1, (16 - pos % 16) % 16, f);
  put(f, cH, (size_t)(size_t)C->n * C->n * 2); put(f, cInfo, (size_t)(size_t)C->n * C->n * 4);
  put(f, rH, (size_t)(size_t)Rg->n * Rg->n * 2); put(f, rInfo, (size_t)(size_t)Rg->n * Rg->n * 4);
  put(f, det, (size_t)ND * ND * 4); put(f, mats, (size_t)MS * MS * 4 * 4);
  put(f, cAO, (size_t)(size_t)C->n * C->n); put(f, rAO, (size_t)(size_t)Rg->n * Rg->n);
  fclose(f);
  float hmin = 1e9f, hmax = -1e9f; for (long i = 0; i < (long)NR * NR; i++) { hmin = fminf(hmin, Rg->h[i]); hmax = fmaxf(hmax, Rg->h[i]); }
  fprintf(stderr, "done: region h %.0f..%.0f m\n", hmin, hmax);
  return 0;
}

static float *readf(const char *dir, const char *name, size_t n) {
  char p[600]; snprintf(p, sizeof p, "%s/%s", dir, name); FILE *f = fopen(p, "rb"); if (!f) { fprintf(stderr, "missing %s\n", p); exit(1); }
  float *a = malloc(n * 4); if (fread(a, 4, n, f) != n) { fprintf(stderr, "short %s\n", p); exit(1); } fclose(f); return a;
}
// Real terrain: heights come from the resampled DEM; erosion runs on a copy only to find the
// drainage (flow) and sediment maps the shader uses, the real heights are kept.
static int main_dem(const char *out, const char *prev, const char *dir) {
  char path[600];
  snprintf(path, sizeof path, "%s/flats.txt", dir); FILE *ff = fopen(path, "r");
  float rcx, rcz; int nf; if (fscanf(ff, "%d %f %f", &nf, &CARX, &CARZ) != 3) return 1;
  NFLAT = nf; SEA = -1;
  for (int i = 0; i < nf; i++) { Flat *F = &FLATS[i]; if (fscanf(ff, "%f %f %f %f %f %f %63s", &F->x, &F->z, &F->hx, &F->hz, &F->elev, &F->blend, FLATNAME[i]) != 7) return 1; }
  if (fscanf(ff, "%f %f", &rcx, &rcz) != 2) return 1; fclose(ff);
  const int NC = 1024; const float CC = 800; Grid C = grid_new(NC, CC, 0, 0); gC = &C;
  float *ch = readf(dir, "cont.f32", (size_t)NC * NC); memcpy(C.h, ch, (size_t)NC * NC * 4);
  const int NR = 4096; const float RC = 72; Grid Rg = grid_new(NR, RC, rcx, rcz);
  float *rh = readf(dir, "region.f32", (size_t)NR * NR); memcpy(Rg.h, rh, (size_t)NR * NR * 4);
  for (int y = 0; y < NR; y++) for (int x = 0; x < NR; x++) Rg.h[y * NR + x] = flatMix(Rg.ox + x * RC, Rg.oz + y * RC, Rg.h[y * NR + x]);
  for (int y = 0; y < NC; y++) for (int x = 0; x < NC; x++) C.h[y * NC + x] = flatMix(C.ox + x * CC, C.oz + y * CC, C.h[y * NC + x]);
  memcpy(rh, Rg.h, (size_t)NR * NR * 4); memcpy(ch, C.h, (size_t)NC * NC * 4);
  fprintf(stderr, "drainage (continental)\n");
  ErosionP PC = { 0.05f, 6, 0.01f, 0.35f, 0.25f, 0.012f, 4, 70, 2, 120 };
  rng_s = 0x1234567ull; erode(&C, 500000, PC, NULL); memcpy(C.h, ch, (size_t)NC * NC * 4);
  fprintf(stderr, "drainage (regional)\n");
  ErosionP PR = { 0.06f, 5, 0.01f, 0.3f, 0.25f, 0.015f, 4, 90, 3, 40 };
  rng_s = 0x7654321ull; erode(&Rg, 6000000, PR, lockRegion); memcpy(Rg.h, rh, (size_t)NR * NR * 4);
  blur(Rg.sed, NR, 1, 1); blur(Rg.flow, NR, 1, 1);
  if (prev) { snprintf(path, sizeof path, "%s/region.ppm", prev); write_ppm(path, &Rg, 0); snprintf(path, sizeof path, "%s/region_flow.ppm", prev); write_ppm(path, &Rg, 1); }
  return pack(out, &C, &Rg);
}
int main(int argc, char **argv) {
  const char *out = argc > 1 ? argv[1] : "terrain.bin";
  const char *prev = argc > 2 ? argv[2] : NULL;
  const char *demDir = argc > 3 ? argv[3] : NULL;
  char path[512];
  if (demDir) return main_dem(out, prev, demDir);
  // ---- continental: 1024 x 800 m, centred on the home base
  const int NC = 1024; const float CC = 800;
  Grid C = grid_new(NC, CC, 0, 0); gC = &C;
  fprintf(stderr, "continental noise\n");
  for (int y = 0; y < NC; y++) for (int x = 0; x < NC; x++) C.h[y * NC + x] = continental(C.ox + x * CC, C.oz + y * CC);
  ErosionP PC = { 0.05f, 6, 0.01f, 0.35f, 0.25f, 0.012f, 4, 70, 2, 120 };
  rng_s = 0x1234567ull; erode(&C, 900000, PC, NULL);
  thermal(&C, 4, 1.2f);
  if (prev) { snprintf(path, sizeof path, "%s/cont.ppm", prev); write_ppm(path, &C, 0); snprintf(path, sizeof path, "%s/cont_flow.ppm", prev); write_ppm(path, &C, 1); }

  // ---- regional: 4096 x 80 m (328 km square), centred west of the base so it covers the mission area
  const int NR = 4096; const float RC = 80; const float RCX = -60000, RCZ = 0;
  // ---- outlying airfields: the flattest low ground 45-140 km from the base, inside the regional map
  {
    const float half = NR * RC / 2 - 30000;
    for (int k = 0; k < 3; k++) {
      float best = 1e9f, bx = 0, bz = 0, be = 0;
      for (float z = RCZ - half; z <= RCZ + half; z += 3000) for (float x = RCX - half; x <= RCX + half; x += 3000) {
        float dist = sqrtf(x * x + z * z); if (dist < 45000 || dist > 140000) continue;
        int ok = 1; for (int i = 0; i < NFLAT; i++) if (hypotf(x - FLATS[i].x, z - FLATS[i].z) < 60000) ok = 0;
        if (!ok) continue;
        float mn = 1e9f, mx = -1e9f, sum = 0; int n = 0;
        for (float dz = -4000; dz <= 4000; dz += 800) for (float dx = -4000; dx <= 4000; dx += 800) { float hh = sample_bicubic(&C, x + dx, z + dz); mn = fminf(mn, hh); mx = fmaxf(mx, hh); sum += hh; n++; }
        if (mn < 25 || mx > 700) continue;
        float sc = (mx - mn) + 0.0004f * dist;
        if (sc < best) { best = sc; bx = x; bz = z; be = sum / n; }
      }
      if (best > 5e8f) break;
      Flat F = { bx, bz, 900, 2000, roundf(be), 2600 };
      FLATS[NFLAT++] = F;
      fprintf(stderr, "airfield %d at %.0f %.0f elev %.0f (relief %.0f m)\n", k, bx, bz, be, best);
    }
  }
  Grid Rg = grid_new(NR, RC, RCX, RCZ);
  fprintf(stderr, "regional noise\n");
  for (int y = 0; y < NR; y++) for (int x = 0; x < NR; x++) {
    float wx = Rg.ox + x * RC, wz = Rg.oz + y * RC;
    float base = sample_bicubic(&C, wx, wz);
    // finer layered noise, rougher in the mountains, gentle on the plains
    float rug = smooth(80, 1400, base);
    float d1 = ridged(wx / 6000.f, wz / 6000.f, 41, 5) - 0.45f;
    float d2 = fbm(wx / 1800.f, wz / 1800.f, 42, 4, 2.1f, 0.5f);
    float d3 = fbm(wx / 650.f, wz / 650.f, 43, 3, 2.1f, 0.5f);
    float d4 = ridged(wx / 3200.f, wz / 3200.f, 44, 4) - 0.42f;
    float h = base + rug * (520 * d1 + 120 * d2) + (14 + 50 * rug) * d3 + (1 - rug) * (45 * d2 + 120 * d4);
    if (base < 0) h = base + 6 * d2; // keep the sea floor quiet
    if (base > 0 && h < 3) h = base > 3 ? 3 + base * 0.2f : h; // do not flood land with the new detail
    Rg.h[y * NR + x] = h;
  }
  for (int y = 0; y < NR; y++) for (int x = 0; x < NR; x++) Rg.h[y * NR + x] = flatMix(Rg.ox + x * RC, Rg.oz + y * RC, Rg.h[y * NR + x]);
  ErosionP PR = { 0.06f, 5, 0.01f, 0.3f, 0.25f, 0.015f, 4, 90, 3, 40 };
  rng_s = 0x7654321ull; erode(&Rg, 9000000, PR, lockRegion);
  thermal(&Rg, 3, 1.4f);
  for (int y = 0; y < NR; y++) for (int x = 0; x < NR; x++) Rg.h[y * NR + x] = flatMix(Rg.ox + x * RC, Rg.oz + y * RC, Rg.h[y * NR + x]);
  // fade the regional map into the continental one along its border (the runtime does the same blend)
  for (int y = 0; y < NR; y++) for (int x = 0; x < NR; x++) {
    float e = fminf(fminf(x, y), fminf(NR - 1 - x, NR - 1 - y)) * RC;
    float w = smooth(0, 4000, e);
    float wx = Rg.ox + x * RC, wz = Rg.oz + y * RC;
    if (w < 1) Rg.h[y * NR + x] = sample_bicubic(&C, wx, wz) + (Rg.h[y * NR + x] - sample_bicubic(&C, wx, wz)) * w;
  }
  blur(Rg.sed, NR, 1, 1); blur(Rg.flow, NR, 1, 1);
  if (prev) { snprintf(path, sizeof path, "%s/region.ppm", prev); write_ppm(path, &Rg, 0); snprintf(path, sizeof path, "%s/region_flow.ppm", prev); write_ppm(path, &Rg, 1); }

  return pack(out, &C, &Rg);
}
