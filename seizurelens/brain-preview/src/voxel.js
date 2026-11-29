/**
 * Coarse voxel model of the brain volume, built once at load from the mesh.
 *
 * "Inside" is decided by ray parity: along each of the three axes a line is
 * cast through every column of cells, the triangle crossings are sorted, and
 * the cells between crossing 1 and 2, 3 and 4, ... count as inside. A cell is
 * inside when at least two of the three axes agree, which keeps small holes in
 * the mesh (open medial wall, open underside) from leaking.
 *
 * Illustration only: cells are about 0.034 units wide, so the deepest sulci
 * are approximated.
 */

const AXES = [
  { u: 1, v: 2, w: 0 }, // cast along x through columns (y, z)
  { u: 0, v: 2, w: 1 }, // along y through (x, z)
  { u: 0, v: 1, w: 2 }, // along z through (x, y)
];

export class VoxelBrain {
  /**
   * @param {Float32Array} pos  vertex positions (x,y,z, ...)
   * @param {ArrayLike<number>} idx  triangle indices
   * @param {number} [h]  cell size
   */
  constructor(pos, idx, h = 0.034) {
    this.h = h;
    this.min = [-0.86, -0.8, -1.06];
    const max = [0.86, 0.8, 1.06];
    this.n = [0, 1, 2].map((a) => Math.ceil((max[a] - this.min[a]) / h));
    const [nx, ny, nz] = this.n;
    this.size = nx * ny * nz;

    const votes = new Uint8Array(this.size);
    for (const axis of AXES) this._cast(pos, idx, axis, votes);
    this.inside = new Uint8Array(this.size);
    for (let i = 0; i < this.size; i++) this.inside[i] = votes[i] >= 2 ? 1 : 0;

    // Branches must stay at least two cells (about 0.07) inside the surface; somas three.
    // The margin absorbs the coarse grid and the deep folds.
    this.mask1 = this._erode(this.inside, 2);
    this.mask3 = this._erode(this.inside, 3);
    this.deepCells = [];
    for (let i = 0; i < this.size; i++) if (this.mask3[i]) this.deepCells.push(i);
  }

  index(ix, iy, iz) {
    return ix + this.n[0] * (iy + this.n[1] * iz);
  }

  cellOf(x, y, z) {
    const ix = Math.floor((x - this.min[0]) / this.h);
    const iy = Math.floor((y - this.min[1]) / this.h);
    const iz = Math.floor((z - this.min[2]) / this.h);
    if (ix < 0 || iy < 0 || iz < 0 || ix >= this.n[0] || iy >= this.n[1] || iz >= this.n[2]) return -1;
    return this.index(ix, iy, iz);
  }

  centre(i) {
    const [nx, ny] = this.n;
    const ix = i % nx;
    const iy = Math.floor(i / nx) % ny;
    const iz = Math.floor(i / (nx * ny));
    return [
      this.min[0] + (ix + 0.5) * this.h,
      this.min[1] + (iy + 0.5) * this.h,
      this.min[2] + (iz + 0.5) * this.h,
    ];
  }

  /** True when the point is inside the brain volume and at least one cell from the surface. */
  ok(p) {
    const i = this.cellOf(p[0], p[1], p[2]);
    return i >= 0 && this.mask1[i] === 1;
  }

  /** Nearest cell centre that passes `ok`, or the point itself if it already does. */
  snap(p) {
    if (this.ok(p)) return p;
    const [nx, ny, nz] = this.n;
    const cx = Math.floor((p[0] - this.min[0]) / this.h);
    const cy = Math.floor((p[1] - this.min[1]) / this.h);
    const cz = Math.floor((p[2] - this.min[2]) / this.h);
    let best = null;
    let bestD = Infinity;
    for (let r = 1; r <= 8 && best === null; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue;
            const ix = cx + dx, iy = cy + dy, iz = cz + dz;
            if (ix < 0 || iy < 0 || iz < 0 || ix >= nx || iy >= ny || iz >= nz) continue;
            const i = this.index(ix, iy, iz);
            if (!this.mask1[i]) continue;
            const c = this.centre(i);
            const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2;
            if (d < bestD) {
              bestD = d;
              best = c;
            }
          }
        }
      }
    }
    return best ?? p;
  }

  _erode(mask, r) {
    const [nx, ny, nz] = this.n;
    const out = new Uint8Array(this.size);
    for (let iz = r; iz < nz - r; iz++) {
      for (let iy = r; iy < ny - r; iy++) {
        for (let ix = r; ix < nx - r; ix++) {
          const i = this.index(ix, iy, iz);
          if (
            mask[i] &&
            mask[this.index(ix - r, iy, iz)] && mask[this.index(ix + r, iy, iz)] &&
            mask[this.index(ix, iy - r, iz)] && mask[this.index(ix, iy + r, iz)] &&
            mask[this.index(ix, iy, iz - r)] && mask[this.index(ix, iy, iz + r)]
          ) {
            out[i] = 1;
          }
        }
      }
    }
    return out;
  }

  _cast(pos, idx, { u, v, w }, votes) {
    const h = this.h;
    const nU = this.n[u], nV = this.n[v], nW = this.n[w];
    const jU = 0.2137, jV = 0.1371; // keep the cast lines off cell-aligned triangle edges
    const cols = new Array(nU * nV);
    for (let t = 0; t < idx.length; t += 3) {
      const ia = idx[t] * 3, ib = idx[t + 1] * 3, ic = idx[t + 2] * 3;
      const au = pos[ia + u], av = pos[ia + v], aw = pos[ia + w];
      const bu = pos[ib + u], bv = pos[ib + v], bw = pos[ib + w];
      const cu = pos[ic + u], cv = pos[ic + v], cw = pos[ic + w];
      const det = (bv - cv) * (au - cu) + (cu - bu) * (av - cv);
      if (Math.abs(det) < 1e-12) continue;
      const loU = Math.max(0, Math.ceil((Math.min(au, bu, cu) - this.min[u]) / h - 0.5 - jU));
      const hiU = Math.min(nU - 1, Math.floor((Math.max(au, bu, cu) - this.min[u]) / h - 0.5 - jU));
      const loV = Math.max(0, Math.ceil((Math.min(av, bv, cv) - this.min[v]) / h - 0.5 - jV));
      const hiV = Math.min(nV - 1, Math.floor((Math.max(av, bv, cv) - this.min[v]) / h - 0.5 - jV));
      for (let iu = loU; iu <= hiU; iu++) {
        const pu = this.min[u] + (iu + 0.5 + jU) * h;
        for (let iv = loV; iv <= hiV; iv++) {
          const pv = this.min[v] + (iv + 0.5 + jV) * h;
          const l1 = ((bv - cv) * (pu - cu) + (cu - bu) * (pv - cv)) / det;
          const l2 = ((cv - av) * (pu - cu) + (au - cu) * (pv - cv)) / det;
          const l3 = 1 - l1 - l2;
          if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          const k = iu * nV + iv;
          (cols[k] ??= []).push(l1 * aw + l2 * bw + l3 * cw);
        }
      }
    }
    const cell = [0, 0, 0];
    for (let iu = 0; iu < nU; iu++) {
      for (let iv = 0; iv < nV; iv++) {
        const list = cols[iu * nV + iv];
        if (!list || list.length < 2) continue;
        list.sort((p, q) => p - q);
        for (let k = 0; k + 1 < list.length; k += 2) {
          const lo = Math.max(0, Math.ceil((list[k] - this.min[w]) / h - 0.5));
          const hi = Math.min(nW - 1, Math.floor((list[k + 1] - this.min[w]) / h - 0.5));
          for (let iw = lo; iw <= hi; iw++) {
            cell[u] = iu;
            cell[v] = iv;
            cell[w] = iw;
            votes[this.index(cell[0], cell[1], cell[2])] += 1;
          }
        }
      }
    }
  }
}
