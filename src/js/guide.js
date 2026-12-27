// Flight-path guide: a line of hoops through the route the sortie expects (take-off, waypoints,
// rings, circuit and the approach), shown on the first sorties of a course or always, from the settings.
(function () {
  const W = window.WOS, T = THREE;
  W.GUIDE_EARLY = ['LTO', 'LLAND', 'FAM1', 'CIRC', 'RINGS', 'NAV', 'LOWNAV', 'FCLP'];
  const MAX = 48;

  class FlightGuide {
    constructor(scene, ac) {
      this.scene = scene;
      this.r = ac.prop ? 16 : 24; this.step = ac.prop ? 260 : 420;
      const geo = new T.TorusGeometry(1, 0.075, 6, 32);
      this.mat = new T.MeshBasicMaterial({ color: new T.Color(0x52e0ff).multiplyScalar(2.6), transparent: true, opacity: 0.85, depthWrite: false });
      // dotted centre line between the hoops
      this.dots = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: new T.Color(0x9ff0ff).multiplyScalar(2), size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false }));
      this.dots.frustumCulled = false; scene.add(this.dots);
      this.mesh = new T.InstancedMesh(geo, this.mat, MAX);
      this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 5;
      scene.add(this.mesh);
      this.sig = ''; this.hoops = []; this.passed = 0; this.t = 0;
      this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.s = new T.Vector3(); this.z = new T.Vector3(0, 0, 1);
    }
    dispose() { this.scene.remove(this.dots); this.dots.geometry.dispose(); this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }

    // the points still to fly, from the mission state
    route(ctx) {
      const S = ctx.state, P = ctx.plane, R = W.RUNWAY, e = R.elev, pts = [];
      let key = '';
      const land = () => { pts.push(new T.Vector3(0, e + 420, R.south + 9000), new T.Vector3(0, e + 210, R.south + 4500), new T.Vector3(0, e + 40, R.south + 700), new T.Vector3(0, e + 4, R.south - 250)); };
      if (S.rings && S.idx < S.rings.length) {
        for (let i = S.idx; i < S.rings.length; i++) pts.push(S.rings[i].pos.clone());
        key = 'rings' + S.idx;
      } else if (S.lmk) {
        if (S.lIdx === 0) land(); else pts.push(new T.Vector3(0, e + 40, R.south + 700), new T.Vector3(0, e + 4, R.south - 250));
        key = 'land' + S.lIdx;
      } else if (S.wp && S.wp.i < S.wp.pts.length) {
        for (let i = S.wp.i; i < S.wp.pts.length; i++) pts.push(S.wp.pts[i].clone());
        const last = pts[pts.length - 1];
        // a circuit that ends on final: carry on to the touchdown zone
        if (Math.abs(last.x) < 1500 && last.z > R.south && last.z < R.south + 7000 && last.y < e + 400) pts.push(new T.Vector3(0, e + 30, R.south + 600), new T.Vector3(0, e + 4, R.south - 250));
        key = 'wp' + S.wp.i + '/' + S.wp.pts.length + (S.wp.marks[0] && S.wp.marks[0].label);
      } else if (P.onGround && Math.abs(P.pos.x) < 200 && P.pos.z < R.south + 200 && P.pos.z > R.north - 200) {
        // departure: straight ahead along the runway, climbing out
        const f = P.fwd.clone(); f.y = 0; f.normalize();
        const a = P.pos.clone(); a.y = e + 2;
        pts.push(a.clone().addScaledVector(f, 900).setY(e + 3), a.clone().addScaledVector(f, 2400).setY(e + 120), a.clone().addScaledVector(f, 5000).setY(e + 380), a.clone().addScaledVector(f, 8000).setY(e + 700));
        key = 'dep';
      } else if (ctx.o3 && !ctx.o3.done && ctx.o1 && ctx.o1.done) { land(); key = 'rtb'; }
      return { pts, key };
    }

    rebuild(P, pts) {
      const start = P.pos.clone().addScaledVector(P.vel.lengthSq() > 100 ? P.vel.clone().normalize() : P.fwd, this.step * 0.8);
      const all = [start].concat(pts.filter(p => p && isFinite(p.x + p.y + p.z)));
      for (let i = all.length - 1; i > 0; i--) if (all[i].distanceTo(all[i - 1]) < 1) all.splice(i, 1);
      const hoops = [];
      if (all.length >= 2) {
        const curve = new T.CatmullRomCurve3(all, false, 'centripetal', 0.5);
        const len = curve.getLength(), n = len > 1 && isFinite(len) ? Math.min(MAX, Math.floor(len / this.step) + 1) : 0;
        for (let i = 0; i < n; i++) {
          const u = Math.min(1, (i * this.step) / len);
          const p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize();
          // never into the ground
          const gh = W.app && W.app.flight ? W.app.flight.world.groundHeight(p.x, p.z) : -1e9;
          if (p.y < gh + 3) p.y = gh + 3;
          hoops.push({ p, t });
        }
      }
      this.hoops = hoops; this.passed = 0; this.dotT = 0;
      this.curve = all.length >= 2 ? new T.CatmullRomCurve3(all, false, 'centripetal', 0.5) : null;
    }

    update(ctx, dt) {
      const P = ctx.plane;
      this.t -= dt;
      if (this.t <= 0) {
        this.t = 0.5;
        const { pts, key } = this.route(ctx);
        // rebuild when the route changes, or when the pilot has wandered well away from the hoops
        let lost = false;
        if (key === this.sig && this.hoops.length && this.passed < this.hoops.length) {
          let dm = 1e9; for (let i = this.passed; i < Math.min(this.hoops.length, this.passed + 12); i++) dm = Math.min(dm, this.hoops[i].p.distanceTo(P.pos));
          lost = dm > (ctx.plane.ac.prop ? 2500 : 4000);
        }
        if (key !== this.sig || lost) { this.sig = key; if (pts.length) this.rebuild(P, pts); else this.hoops = []; }
      }
      // hoops already flown past drop away; only the next stretch is drawn
      while (this.passed < this.hoops.length) {
        const h = this.hoops[this.passed];
        const d = this.s.copy(P.pos).sub(h.p);
        if (d.dot(h.t) > 0 || d.length() < this.r * 0.6) this.passed++; else break;
      }
      let c = 0;
      for (let i = this.passed; i < this.hoops.length && c < 22; i++, c++) {
        const h = this.hoops[i];
        this.q.setFromUnitVectors(this.z, h.t);
        const sc = this.r * (1 + c * 0.015);
        this.m.compose(h.p, this.q, this.s.set(sc, sc, sc));
        this.mesh.setMatrixAt(c, this.m);
      }
      this.mesh.count = c;
      // dots from the next hoop to the last drawn one
      if (this.curve && c > 0 && this.curve.getLength() > 1) {
        const len = this.curve.getLength(), u0 = Math.min(1, this.passed * this.step / len), u1 = Math.min(1, (this.passed + c) * this.step / len);
        const n = Math.max(2, Math.floor((u1 - u0) * len / 40)), arr = new Float32Array(n * 3), v = this.s;
        try { for (let i = 0; i < n; i++) { const u = Math.min(1, Math.max(0, u0 + (u1 - u0) * i / (n - 1))); this.curve.getPointAt(isFinite(u) ? u : 0, v); arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z; } } catch (e) { this.curve = null; }
        if (!this.dotT || this.dotT-- <= 0) { this.dots.geometry.setAttribute('position', new T.BufferAttribute(arr, 3)); this.dots.geometry.computeBoundingSphere(); this.dotT = 15; }
        this.dots.visible = true;
      } else this.dots.visible = false;
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mat.opacity = P.onGround ? 0.45 : 0.6;
    }
  }
  W.FlightGuide = FlightGuide;
})();
// compass direction of a point from the home base (north is -z)
window.WOS.compass = function (x, z) { const a = (Math.atan2(x, -z) * 180 / Math.PI + 360) % 360; return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / 45) % 8]; };
