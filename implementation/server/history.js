'use strict';

class PositionHistory {
  constructor(windowMs = 1000) {
    this.windowMs = windowMs;
    this.samples = [];
  }
  push(sample) {
    this.samples.push(sample);
    const cutoff = sample.t - this.windowMs;
    while (this.samples.length > 2 && this.samples[1].t < cutoff) this.samples.shift();
  }
  at(timestamp) {
    if (!this.samples.length) return null;
    if (timestamp < this.samples[0].t || timestamp > this.samples[this.samples.length - 1].t) return null;
    let lo = 0, hi = this.samples.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].t < timestamp) lo = mid + 1;
      else hi = mid - 1;
    }
    if (lo === 0) return { ...this.samples[0] };
    if (lo >= this.samples.length) return { ...this.samples[this.samples.length - 1] };
    const a = this.samples[lo - 1], b = this.samples[lo];
    const f = (timestamp - a.t) / Math.max(1e-9, b.t - a.t);
    return { t: timestamp, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, r: a.r };
  }
}
module.exports = { PositionHistory };
