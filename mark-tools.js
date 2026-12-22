(() => {
'use strict';
// Takes watermarks out of a picture or a clip in the browser. Loaded before tools.js, and only by the two
// pages that use it, as window.MARKKIT; tools.js hands it the helpers of the site and receives the tools.
window.MARKKIT = ({$, tr, fail, busy, canvas, encode, message, bytes, text, table, number, drop, pick, count, check, decode, needFiles}) => {
// ---- Taking a watermark out of a picture ------------------------------------------------
// A watermark that can be taken out is a layer of one colour laid over the picture at a steady opacity.
// Where the layer is, a pixel is a blend: seen = (1 - a * strength) * under + a * strength * colour, with
// "a" the share of the pixel that the layer covers, from 0 to 1. Three things are worked out from the
// rectangle the visitor draws, in this order:
//   - the colour of the mark, from its densest pixels and the ground under them (the strength the visitor
//     gives says how far those pixels lie from the ground toward that colour);
//   - the ground, which is the picture under the mark pixel by pixel, estimated by filling the strokes of
//     the mark in from the pixels around them;
//   - the strokes of the mark, grown from its densest pixels through every pixel next to them that lies
//     toward the colour of the mark, so that light details of the picture that touch no stroke are left alone.
// What was under a stroke comes back as ground + (seen - ground - a * (colour - ground)) / (1 - a * strength).
// A wrong strength does not leave the watermark behind; it only changes how strongly the texture under it
// shows. What is not a blend of one colour (a solid logo, a mark of several colours) is filled from the
// picture around it instead.
// Everything here works on the pixel buffer of a canvas and knows nothing of the page, so it can be
// checked on its own.

const between = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

// A rectangle given as fractions of the picture, as whole pixels inside it.
function pixelRect(rect, width, height) {
  const x = between(Math.round(rect.x * width), 0, width - 1), y = between(Math.round(rect.y * height), 0, height - 1);
  const right = between(Math.round((rect.x + rect.w) * width), x + 1, width), bottom = between(Math.round((rect.y + rect.h) * height), y + 1, height);
  return {x, y, w: right - x, h: bottom - y};
}

// The pixels of a rectangle of an image, packed row by row.
function region(image, box) {
  const out = new Uint8ClampedArray(box.w * box.h * 4);
  for (let row = 0; row < box.h; row++) {
    const from = ((box.y + row) * image.width + box.x) * 4;
    out.set(image.data.subarray(from, from + box.w * 4), row * box.w * 4);
  }
  return out;
}
// The colour in the middle of a region: the median of each channel, so that the watermark itself does not move it.
function midColour(pix) {
  const n = pix.length / 4, red = new Uint32Array(256), green = new Uint32Array(256), blue = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    red[pix[i * 4]]++;
    green[pix[i * 4 + 1]]++;
    blue[pix[i * 4 + 2]]++;
  }
  const mid = hist => {
    let seen = 0;
    for (let v = 0; v < 256; v++) if ((seen += hist[v]) * 2 >= n) return v;
    return 127;
  };
  return [mid(red), mid(green), mid(blue)];
}

// The value below which a share of the numbers lies.
function quantile(numbers, share) {
  const sorted = Float32Array.from(numbers).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
}

// The mean colour of the two percent of pixels that stand out most from the middle on one side.
function farColour(pix, mid, sign) {
  const n = pix.length / 4, how = new Float32Array(n);
  for (let i = 0; i < n; i++)
    how[i] = sign * ((pix[i * 4] - mid[0]) * 0.299 + (pix[i * 4 + 1] - mid[1]) * 0.587 + (pix[i * 4 + 2] - mid[2]) * 0.114);
  const cut = Math.max(quantile(how, 0.98), 10);
  let red = 0, green = 0, blue = 0, count = 0;
  for (let i = 0; i < n; i++) if (how[i] >= cut) {
    red += pix[i * 4];
    green += pix[i * 4 + 1];
    blue += pix[i * 4 + 2];
    count++;
  }
  return count ? [red / count, green / count, blue / count] : null;
}

// The axis from the middle toward the watermark at full strength. It is read twice, the second time
// toward the mean of the pixels found the first time, so that a textured background does not pull it
// aside. "Mass" is how much stands out along it, for choosing between the light and the dark side.
function axisToward(pix, mid, start) {
  let axis = start;
  for (let pass = 0; pass < 2; pass++) {
    const length = Math.hypot(axis[0], axis[1], axis[2]);
    if (length < 10) return null;
    const n = pix.length / 4, along = new Float32Array(n);
    for (let i = 0; i < n; i++)
      along[i] = ((pix[i * 4] - mid[0]) * axis[0] + (pix[i * 4 + 1] - mid[1]) * axis[1] + (pix[i * 4 + 2] - mid[2]) * axis[2]) / length;
    const cut = Math.max(quantile(along, 0.98), 12);
    let red = 0, green = 0, blue = 0, count = 0, mass = 0;
    for (let i = 0; i < n; i++) {
      mass += Math.max(along[i], 0);
      if (along[i] >= cut) {
        red += pix[i * 4];
        green += pix[i * 4 + 1];
        blue += pix[i * 4 + 2];
        count++;
      }
    }
    if (!count) return null;
    axis = [red / count - mid[0], green / count - mid[1], blue / count - mid[2]];
    if (pass === 1) return {axis, mass};
  }
}

// What stands over a region: the middle colour, and the axis to the watermark on the side asked for or,
// when not told, on the side the watermark is taken to be (see sideOf).
function modelOf(pix, w, h, side, radius) {
  const mid = midColour(pix);
  const toward = sign => {
    const far = farColour(pix, mid, sign);
    return far && axisToward(pix, mid, [far[0] - mid[0], far[1] - mid[1], far[2] - mid[2]]);
  };
  if (side === 'auto') side = sideOf(pix, w, h, mid, radius);
  const found = toward(side === 'light' ? 1 : -1);
  return {mid, axis: found ? found.axis : null, side};
}

// Which side the watermark is on when the visitor does not say: light, unless the dark side fits a mark of
// one colour far better than the light side does. Most marks are light, and dark details of a picture
// (shadows, dark objects) stand out more by their size than a light mark does.
function sideOf(pix, w, h, mid, radius) {
  const stray = sign => {
    const far = farColour(pix, mid, sign), toward = far && axisToward(pix, mid, [far[0] - mid[0], far[1] - mid[1], far[2] - mid[2]]);
    if (!toward) return 1;
    const top = new Uint8Array(w * h);
    for (const i of densest(pix, mid, toward.axis)) top[i] = 1;
    return markOf(pix, top, around(pix, w, h, top, radius), 0.5).stray;
  };
  const light = stray(1), dark = stray(-1);
  return dark <= 0.07 && dark <= 0.5 * light ? 'dark' : 'light';
}

// The pixels that stand out most along the axis: the two percent farthest along it, at least twelve
// levels away. They are the densest part of the mark.
function densest(pix, mid, axis) {
  const n = pix.length / 4, length = Math.hypot(axis[0], axis[1], axis[2]), along = new Float32Array(n);
  for (let i = 0; i < n; i++)
    along[i] = ((pix[i * 4] - mid[0]) * axis[0] + (pix[i * 4 + 1] - mid[1]) * axis[1] + (pix[i * 4 + 2] - mid[2]) * axis[2]) / length;
  const cut = Math.max(quantile(along, 0.98), 12), picked = [];
  for (let i = 0; i < n; i++) if (along[i] >= cut) picked.push(i);
  return picked;
}

// Each pixel takes the largest value of its neighbourhood, so that separate strokes of one mark join up.
function dilate(mask, w, h) {
  const out = new Uint8Array(mask);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask[y * w + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) out[ny * w + nx] = 1;
    }
  }
  return out;
}

// The mean of each pixel and its neighbours, to soften the edge of a mask.
function soften(mask, w, h) {
  const out = new Float32Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0, count = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      sum += mask[ny * w + nx];
      count++;
    }
    out[y * w + x] = sum / count;
  }
  return out;
}

// Fills the pixels marked "solid" from the pixels around them: ring by ring inward, each ring from the
// ring before it, then a few rounds of easing each filled pixel toward the average of its neighbours,
// which fades the streaks the rings leave. Pixels that were not marked never change.
function inpaint(pix, w, h, solid, rounds) {
  const n = w * h, known = new Uint8Array(n);
  let unknown = 0;
  for (let i = 0; i < n; i++) if (solid[i]) unknown++;
  else known[i] = 1;
  const queued = new Uint8Array(n), red = new Float32Array(n), green = new Float32Array(n), blue = new Float32Array(n);
  let edge = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!known[i] && ((x > 0 && known[i - 1]) || (x < w - 1 && known[i + 1]) || (y > 0 && known[i - w]) || (y < h - 1 && known[i + w]))) {
      edge.push(i);
      queued[i] = 1;
    }
  }
  while (edge.length) {
    // Every pixel of the ring is read from the pixels known before the ring, so the ring does not lean on itself.
    for (const i of edge) {
      const x = i % w, y = (i - x) / w;
      let r = 0, g = 0, b = 0, weight = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!known[j]) continue;
        const k = dx && dy ? 0.707 : 1;
        r += k * pix[j * 4];
        g += k * pix[j * 4 + 1];
        b += k * pix[j * 4 + 2];
        weight += k;
      }
      red[i] = r / weight;
      green[i] = g / weight;
      blue[i] = b / weight;
    }
    const next = [];
    for (const i of edge) {
      pix[i * 4] = red[i];
      pix[i * 4 + 1] = green[i];
      pix[i * 4 + 2] = blue[i];
      known[i] = 1;
      unknown--;
      const x = i % w, y = (i - x) / w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && !known[j] && !queued[j]) {
          queued[j] = 1;
          next.push(j);
        }
      }
    }
    edge = next;
  }
  if (unknown > 0) {
    // A region with no known pixel next to it at all takes the mean of what is known around the image.
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < n; i++) if (known[i]) {
      r += pix[i * 4];
      g += pix[i * 4 + 1];
      b += pix[i * 4 + 2];
      count++;
    }
    for (let i = 0; i < n; i++) if (!known[i]) {
      pix[i * 4] = r / count;
      pix[i * 4 + 1] = g / count;
      pix[i * 4 + 2] = b / count;
      known[i] = 1;
    }
  }
  // The two buffers change places every round; pixels that are not solid never change, so the second buffer
  // holds their values from the start and only solid pixels are written.
  let current = [0, 1, 2].map(c => Float32Array.from({length: n}, (_, i) => pix[i * 4 + c]));
  let other = [current[0].slice(), current[1].slice(), current[2].slice()];
  for (let round = 0; round < rounds; round++) {
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!solid[i]) continue;
      for (let c = 0; c < 3; c++) other[c][i] = (current[c][i - 1] + current[c][i + 1] + current[c][i - w] + current[c][i + w]) * 0.25;
    }
    [current, other] = [other, current];
  }
  for (let i = 0; i < n; i++) if (solid[i]) for (let c = 0; c < 3; c++) pix[i * 4 + c] = current[c][i];
}

// The picture around every pixel: the mean of a square of "radius" pixels around it, leaving out the
// pixels marked "skip". Comes back as three planes of values from 0 to 255. A mean rather than a fill from
// outside, because it is read at every pixel: a stroke that is not skipped yet brightens it only a little,
// and a light detail of the picture that is skipped by mistake does not darken it at all.
function around(pix, w, h, skip, radius) {
  const n = w * h, lines = [0, 1, 2, 3].map(() => new Float64Array(n)), out = [0, 1, 2, 3].map(() => new Float64Array(n));
  // The sum over a square is a sum along a row of the picture, then along a column of those sums.
  for (let y = 0; y < h; y++) {
    const sum = [0, 0, 0, 0], row = y * w;
    const step = (i, sign) => {
      if (skip[i]) return;
      sum[0] += sign * pix[i * 4];
      sum[1] += sign * pix[i * 4 + 1];
      sum[2] += sign * pix[i * 4 + 2];
      sum[3] += sign;
    };
    for (let x = 0; x <= radius && x < w; x++) step(row + x, 1);
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) lines[c][row + x] = sum[c];
      if (x + radius + 1 < w) step(row + x + radius + 1, 1);
      if (x - radius >= 0) step(row + x - radius, -1);
    }
  }
  for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0, 0];
    for (let y = 0; y <= radius && y < h; y++) for (let c = 0; c < 4; c++) sum[c] += lines[c][y * w + x];
    for (let y = 0; y < h; y++) {
      for (let c = 0; c < 4; c++) out[c][y * w + x] = sum[c];
      if (y + radius + 1 < h) for (let c = 0; c < 4; c++) sum[c] += lines[c][(y + radius + 1) * w + x];
      if (y - radius >= 0) for (let c = 0; c < 4; c++) sum[c] -= lines[c][(y - radius) * w + x];
    }
  }
  return [0, 1, 2].map(c => Float32Array.from({length: n}, (_, i) => out[3][i] ? out[c][i] / out[3][i] : pix[i * 4 + c]));
}

// The picture under the mark, pixel by pixel: the pixels marked "solid" are filled in from the pixels
// around them. Comes back as three planes of values from 0 to 255.
function ground(pix, w, h, solid, rounds) {
  const filled = pix.slice();
  inpaint(filled, w, h, solid, rounds);
  return [0, 1, 2].map(c => Float32Array.from({length: w * h}, (_, i) => filled[i * 4 + c]));
}

// How far each pixel lies from the ground toward a colour, in proportion to the whole way from the ground
// to the colour ("along"): the share of the pixel that the colour covers when the colour is that of a mark
// at full strength, and more when the pixel lies beyond the colour. A pixel that does not lie toward the
// colour, or lies less than three levels that way, which is noise, has 0. "Side" is how far the pixel lies
// beside that way, in the same proportion: what the picture under a mark has of its own.
function reachOf(pix, w, h, base, colour) {
  const n = w * h, along = new Float32Array(n), side = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = colour[0] - base[0][i], g = colour[1] - base[1][i], b = colour[2] - base[2][i];
    const size = r * r + g * g + b * b;
    // A mark of the colour of the ground under it cannot be told from the ground.
    if (size < 16) continue;
    const pr = pix[i * 4] - base[0][i], pg = pix[i * 4 + 1] - base[1][i], pb = pix[i * 4 + 2] - base[2][i];
    const forward = pr * r + pg * g + pb * b;
    if (forward <= 3 * Math.sqrt(size)) continue;
    along[i] = forward / size;
    side[i] = Math.sqrt(Math.max((pr * pr + pg * pg + pb * pb) * size - forward * forward, 0)) / size;
  }
  return {along, side};
}

// The colour of a mark and its opacity where it is densest, from those pixels and the ground under them:
// seen = (1 - opacity) * ground + opacity * colour. Where the ground under the dense pixels varies, the
// picture itself says how much of the way the colour lies; where it is the same under all of them, only
// the product of the two can be read, and the strength the visitor gave is kept.
function markOf(pix, dense, near, strength) {
  let best = null, count = 0;
  for (let i = 0; i < dense.length; i++) count += dense[i];
  if (!count) return {colour: null, opacity: strength, error: 0, stray: 1};
  for (let opacity = 0.1; opacity <= 0.91; opacity += 0.05) {
    const sum = [0, 0, 0];
    for (let i = 0; i < dense.length; i++) if (dense[i]) for (let c = 0; c < 3; c++) sum[c] += (pix[i * 4 + c] - (1 - opacity) * near[c][i]) / opacity;
    const colour = sum.map(v => between(v / count, 0, 255));
    let off = 0, way = 0;
    for (let i = 0; i < dense.length; i++) if (dense[i]) for (let c = 0; c < 3; c++) {
      off += (pix[i * 4 + c] - (1 - opacity) * near[c][i] - opacity * colour[c]) ** 2;
      way += (colour[c] - near[c][i]) ** 2;
    }
    // "Stray" is how far the dense pixels lie from the way from the ground to the colour, in proportion to
    // that way: small for a mark of one colour, large for light details of the picture taken for one.
    const stray = Math.sqrt(off / Math.max(way, 1));
    // The picture counts in proportion to how well it fits, for as many samples as lie apart in the dense
    // pixels, which is one in four; the visitor's strength counts as a guess good to twelve percent.
    const error = Math.max(count / 12, 0.25) * Math.log(Math.max(off / (3 * count), 0.25)) + ((opacity - strength) / 0.12) ** 2;
    if (!best || error < best.error) best = {colour, opacity, error, stray};
  }
  return best;
}

// The pixels of a mark. It is sure where pixels lie at least "sure" of the way from the ground to the
// colour of the mark, or where a pass before found it ("trusted"); only pixels inside the rectangle are
// sure, but the mark may grow past their edge. From there, every pixel joined to the mark that lies at
// least "low" of the way, and not farther beside that way than along it, belongs to the mark too, as far
// as "distance" pixels out: the faint edge of a stroke lies next to the stroke, while a light or dark line
// of the picture that merely touches a stroke is not followed all along.
function strokes(reach, w, h, low, sure, inside, trusted, distance) {
  const {along, side} = reach, mark = new Uint8Array(along.length), stack = new Int32Array(along.length);
  let depth = 0;
  for (let i = 0; i < along.length; i++) if (along[i] >= sure && side[i] <= along[i] || trusted && trusted[i]) {
    const x = i % w, y = (i - x) / w;
    if (inside(x, y)) {
      mark[i] = 1;
      stack[depth++] = i;
    }
  }
  let layer = Array.from(stack.subarray(0, depth));
  for (let step = 1; layer.length && step <= distance; step++) {
    const next = [];
    for (const i of layer) {
      const x = i % w, y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!mark[j] && along[j] >= low && side[j] <= along[j]) {
          mark[j] = 1;
          next.push(j);
        }
      }
    }
    layer = next;
  }
  return mark;
}

// The pixels joined to the edge of the region without crossing the mask. Whatever is neither that nor mask
// is enclosed by the mask, as the middle of a thick stroke is by its edge.
function outsideOf(mask, w, h) {
  const outside = new Uint8Array(mask.length), stack = new Int32Array(mask.length);
  let depth = 0;
  const reach = i => {
    if (mask[i] || outside[i]) return;
    outside[i] = 1;
    stack[depth++] = i;
  };
  for (let x = 0; x < w; x++) reach(x), reach((h - 1) * w + x);
  for (let y = 0; y < h; y++) reach(y * w), reach(y * w + w - 1);
  while (depth > 0) {
    const i = stack[--depth], x = i % w, y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) reach(ny * w + nx);
    }
  }
  return outside;
}

// How far each pixel of a mask lies from the pixels outside it, the nearest being one away. The ground
// under a stroke is filled in from outside the stroke, and the farther in a pixel lies the less that says
// about the picture under it.
function depthIn(mask, w, h) {
  const depth = new Uint8Array(mask.length), queue = new Int32Array(mask.length), outside = outsideOf(mask, w, h);
  let head = 0, tail = 0;
  for (let i = 0; i < mask.length; i++) if (!mask[i] && outside[i]) queue[tail++] = i;
  while (head < tail) {
    const i = queue[head++], x = i % w, y = (i - x) / w, next = depth[i] + 1;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      // 255 marks a pixel of the mask not reached yet.
      if (depth[j] === 255) depth[j] = next, queue[tail++] = j;
    }
  }
  return depth;
}

// The rectangle with a few pixels of the picture around it, as far as the image goes.
function withMargin(box, width, height) {
  const x = Math.max(0, box.x - 4), y = Math.max(0, box.y - 4);
  return {x, y, w: Math.min(width, box.x + box.w + 4) - x, h: Math.min(height, box.y + box.h + 4) - y};
}

// Clears the watermark in one rectangle of an image, which is changed in place. "box" is the rectangle in
// pixels of the image. "model" may be passed to keep one watermark over many frames; otherwise it is read
// from the rectangle. The same goes for "options.mask", the pixels of the mark, and both come back in the
// result so that the frames of a clip can share them.
//   method: 'restore' undoes a blend of one colour, 'fill' paints over from around it
//   side: which side of the middle colour the watermark is on, 'auto' to read it
//   strength: the opacity of the watermark at its densest, from 0 to 1
//   tolerance: from 0 to 1, how faint a pixel may be and still count as watermark
//   whole: work on the whole rectangle rather than on the strokes of the mark
function fixRegion(image, inner, options, model) {
  if (inner.w < 3 || inner.h < 3) return {changed: 0, model: null, mask: null};
  // Pixels of the picture around the rectangle are read too, so that a mark touching the edge of the
  // rectangle has something next to it to be estimated from. They are never written.
  const box = withMargin(inner, image.width, image.height);
  const pix = region(image, box), w = box.w, h = box.h, n = w * h;
  const dx = inner.x - box.x, dy = inner.y - box.y;
  const inside = (x, y, margin) => x >= dx + margin && y >= dy + margin && x < dx + inner.w - margin && y < dy + inner.h - margin;
  const rounds = options.rounds ?? 14;
  model = model || modelOf(pix, w, h, options.side, Math.max(1, Math.min(6, Math.floor(Math.min(w, h) / 2) - 1)));
  if (!options.mask && !options.whole && !model.axis) return {changed: 0, model, mask: null};
  const solid = new Uint8Array(n);
  let base, colour = model.colour;
  if (options.whole) {
    // The outermost pixels of the rectangle fade out, so that the work joins the untouched picture around it.
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(x, y, 1)) solid[y * w + x] = 1;
    base = ground(pix, w, h, solid, rounds);
  } else if (options.mask) {
    solid.set(options.mask);
  } else {
    // 1. The densest pixels of the mark: the two percent farthest from the middle colour along the axis.
    //    They alone are surely mark, for a light detail of the picture never lies that far out.
    const mid = model.mid, top = new Uint8Array(n), picked = densest(pix, mid, model.axis), radius = Math.max(1, Math.min(6, Math.floor(Math.min(w, h) / 2) - 1));
    for (const i of picked) top[i] = 1;
    // 2. The picture around every pixel with the densest ones left out, and from that the colour of the mark
    //    and its opacity where it is densest. The strokes still left in the picture around brighten it, so
    //    the core of the strokes is left out too and it is all read once more.
    const within = (x, y) => inside(x, y, 0), leavingOut = extra => {
      const skip = top.slice();
      for (let i = 0; i < n; i++) skip[i] |= extra[i];
      return around(pix, w, h, skip, radius);
    };
    const found = (near, dense) => {
      const {colour, opacity} = markOf(pix, dense, near, options.strength);
      if (options.trace) options.trace.push({colour, opacity, dense: dense.reduce((a, b) => a + b, 0)});
      return {colour, opacity, reach: colour ? reachOf(pix, w, h, near, colour) : {along: new Float32Array(n), side: new Float32Array(n)}};
    };
    let read = found(around(pix, w, h, top, radius), top);
    const core = Uint8Array.from(read.reach.along, v => v >= 0.3 * read.opacity ? 1 : 0);
    read = found(leavingOut(core), core);
    // 3. The strokes of the mark: what is sure and two pixels beyond, for the edge of a stroke in a clip is
    //    soft, and then the same once more around them, which leaves the fainter edges of the mark out as
    //    well, one more pixel beyond. Fainter than "low" of the way does not count, as the visitor decides
    //    with the tolerance.
    const limits = read => [Math.max(1 - options.tolerance, 0.04) * read.opacity, 0.5 * read.opacity];
    let [low, sure] = limits(read);
    let mark = strokes(read.reach, w, h, low, sure, within, null, 2);
    read = found(leavingOut(mark), mark);
    if (!read.colour) return {changed: 0, model, mask: null};
    [low, sure] = limits(read);
    mark = strokes(read.reach, w, h, low, sure, within, mark, 1);
    // The middle of a stroke too thick for the picture around it to be seen: enclosed by the strokes, and
    // standing out from the middle colour of the rectangle as far as they do. The ground there is filled
    // in from outside the stroke, so the picture under it comes back smooth, as it does when filling.
    const outside = outsideOf(mark, w, h), [ax, ay, az] = model.axis, size = ax * ax + ay * ay + az * az;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mark[i] && !outside[i] && inside(x, y, 0) && (pix[i * 4] - mid[0]) * ax + (pix[i * 4 + 1] - mid[1]) * ay + (pix[i * 4 + 2] - mid[2]) * az >= size * 0.5) mark[i] = 1;
    }
    // 4. The ground under the strokes, and from it, on the pixels that lie nearly all of the way to the
    //    colour, the colour and the opacity once more: the ground filled in from outside says more about
    //    a thick stroke than the picture around it does.
    solid.set(mark);
    base = ground(pix, w, h, solid, Math.min(rounds, 8));
    const nearly = Uint8Array.from(reachOf(pix, w, h, base, read.colour).along, (v, i) => mark[i] && v >= 0.8 * read.opacity ? 1 : 0);
    const last = markOf(pix, nearly, base, options.strength);
    if (options.trace) options.trace.push({colour: last.colour, opacity: last.opacity, dense: nearly.reduce((a, b) => a + b, 0)});
    colour = last.colour;
    if (!colour) return {changed: 0, model, mask: null};
    model = {...model, colour, opacity: read.opacity};
  }
  const observed = options.video && !options.whole && options.method === 'restore' ? pix.slice() : null;
  let changed = 0;
  // With a reliable reference for every stroke the video pass replaces the
  // entire spatial estimate. Skip inpainting these frames during live playback.
  const tracked = observed && options.reference?.complete;
  if (options.method === 'restore' && !tracked) {
    if (!colour) return {changed: 0, model, mask: null};
    // Frames after the first come with the strokes; the ground under them is read from each frame itself.
    base = base || ground(pix, w, h, solid, Math.min(rounds, 8));
    const reach = reachOf(pix, w, h, base, colour).along, depth = options.depth || (options.depth = depthIn(solid, w, h));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!solid[i] || !inside(x, y, 0) || reach[i] <= 0) continue;
      // What a pixel has beside the way to the colour is the picture under the mark, faded by the mark and
      // so brought back in proportion; but only as far as the ground under the pixel can be trusted, which
      // is three pixels in from the edge of the mark and no farther than nine.
      // A very dense mark is not pushed further than three times, whatever was read: that would only raise noise.
      const at = i * 4, alpha = Math.min(reach[i], 0.7) * between((9 - depth[i]) / 6, 0, 1);
      // With the whole rectangle worked on, the outermost pixels fade out.
      const fade = options.whole ? between(Math.min((x - dx) / 1.5, (inner.w - 1 - (x - dx)) / 1.5, (y - dy) / 1.5, (inner.h - 1 - (y - dy)) / 1.5), 0, 1) : 1;
      let moved = 0;
      for (let c = 0; c < 3; c++) {
        const way = colour[c] - base[c][i];
        const under = base[c][i] + ((pix[at + c] - base[c][i]) - reach[i] * way) / (1 - alpha);
        const was = pix[at + c];
        pix[at + c] = under * fade + was * (1 - fade);
        moved = Math.max(moved, Math.abs(pix[at + c] - was));
      }
      if (moved >= 1) changed++;
    }
  } else if (options.method === 'fill') {
    let marks = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid[y * w + x] && inside(x, y, options.whole ? 1 : 0)) marks++;
    if (marks) {
      const before = pix.slice();
      inpaint(pix, w, h, solid, rounds);
      if (!options.whole) {
        // The edge of the mark is eased into the picture around it.
        const soft = soften(Float32Array.from(solid), w, h);
        for (let i = 0; i < n; i++) {
          const k = Math.max(soft[i], solid[i]);
          for (let c = 0; c < 3; c++) pix[i * 4 + c] = before[i * 4 + c] * (1 - k) + pix[i * 4 + c] * k;
        }
      }
      changed = marks;
    }
  }
  if (options.video && !options.whole && (changed || options.reference)) {
    cleanVideoEdges(pix, w, h, solid, options, observed, colour);
    if (tracked) {
      for (let y = dy; y < dy + inner.h; y++) for (let x = dx; x < dx + inner.w; x++) {
        const p = (y * w + x) * 4;
        if (pix[p] !== observed[p] || pix[p + 1] !== observed[p + 1] || pix[p + 2] !== observed[p + 2]) changed++;
      }
    }
  }
  for (let row = 0; row < inner.h; row++) {
    const from = ((dy + row) * w + dx) * 4;
    image.data.set(pix.subarray(from, from + inner.w * 4), ((inner.y + row) * image.width + inner.x) * 4);
  }
  const mask = options.whole ? null : solid.slice();
  if (!options.whole && !options.mask) options.mask = mask;
  if (options.whole) options.depth = null;
  return {changed, model, mask};
}

// ---- Finding a still watermark in a video ------------------------------------------------
// A platform watermark stays in one place while the picture moves under it. A pixel of the watermark is
// bright in every frame; a pixel of the picture is dark in some frame. The smallest value each pixel takes
// over a number of frames therefore shows the watermark and little else.
// The frames are grey pictures of one size, each a row of values from 0 to 255.

// Spreads every set pixel over a band of "wide" by "tall" pixels around it, so that the strokes of one
// mark join into a single shape.
function spread(mask, w, h, wide, tall) {
  const across = new Uint8Array(mask.length), out = new Uint8Array(mask.length), left = wide >> 1, up = tall >> 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let any = 0;
    for (let k = Math.max(0, x - left); k <= Math.min(w - 1, x + left); k++) if (mask[y * w + k]) any = 1;
    across[y * w + x] = any;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let any = 0;
    for (let k = Math.max(0, y - up); k <= Math.min(h - 1, y + up); k++) if (across[k * w + x]) any = 1;
    out[y * w + x] = any;
  }
  return out;
}

// The shapes of a mask: for each, the box it lies in and how many of its pixels were set in "original".
function shapes(mask, w, h, original) {
  const seen = new Uint8Array(mask.length), stack = new Int32Array(mask.length), found = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let depth = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, fill = 0;
    stack[depth++] = start;
    seen[start] = 1;
    while (depth > 0) {
      const i = stack[--depth], x = i % w, y = (i - x) / w;
      if (original[i]) fill++;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (mask[j] && !seen[j]) {
          seen[j] = 1;
          stack[depth++] = j;
        }
      }
    }
    found.push({x0, y0, x1, y1, fill});
  }
  return found;
}

// The rectangle of the watermark, as fractions of the frame, or null when none can be told apart.
function stillWatermark(frames, w, h, threshold = 140) {
  const n = w * h, low = new Uint8Array(n).fill(255);
  for (const frame of frames) for (let i = 0; i < n; i++) if (frame[i] < low[i]) low[i] = frame[i];
  const bright = new Uint8Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) if (low[i] >= threshold) {
    bright[i] = 1;
    count++;
  }
  // Too few: there is no watermark. Too many: the picture itself is bright there (a white wall, the sky),
  // and a watermark cannot be told from it.
  if (count < n * 0.0006 || count > n * 0.3) return null;
  const joined = spread(bright, w, h, Math.max(3, Math.round(w * 0.025)), Math.max(3, Math.round(h * 0.03)));
  let best = null;
  for (const shape of shapes(joined, w, h, bright)) {
    const wide = shape.x1 - shape.x0 + 1, tall = shape.y1 - shape.y0 + 1;
    // A mark is a band of writing or a small logo: neither a speck nor half the picture, and not a solid
    // block of brightness. The mark with the most bright pixels wins when there are several.
    const solid = shape.fill / (wide * tall);
    if (wide < w * 0.05 || wide > w * 0.7 || tall < h * 0.02 || tall > h * 0.4 || shape.fill < n * 0.0006 || solid > 0.7) continue;
    if (!best || shape.fill > best.fill) best = shape;
  }
  if (!best) return null;
  // A little of the picture around the mark is taken in, because a see-through mark fades out at its edge.
  const padX = w * 0.012, padY = h * 0.02;
  const x = Math.max(0, best.x0 - padX), y = Math.max(0, best.y0 - padY);
  const right = Math.min(w, best.x1 + 1 + padX), bottom = Math.min(h, best.y1 + 1 + padY);
  return {x: x / w, y: y / h, w: (right - x) / w, h: (bottom - y) / h};
}

// ---- Suppress colour fringes from video compression --------------------------------------
// The codec samples colour more coarsely than brightness. A letter can tint the neighbouring
// pixels, and undoing the blend on the stroke alone then exaggerates that tint. On a smooth
// background we can recover the local gradient from clean pixels in this frame instead.

// Fit each channel to a + b*x + c*y with the grid point as origin. The residual measures
// whether a plane really explains the samples. Keep the normal stroke repair on real edges.
function fitBackground(pix, w, h, skip, cx, cy, grid, at) {
  for (const radius of [16, 32, 64]) {
    const spacing = radius / 8;
    let count = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0, squares = 0;
    const sum = [0, 0, 0], dx = [0, 0, 0], dy = [0, 0, 0];
    for (let y = Math.max(-cy, -radius); y <= radius && cy + y < h; y += spacing) {
      for (let x = Math.max(-cx, -radius); x <= radius && cx + x < w; x += spacing) {
        const i = (cy + y) * w + cx + x;
        if (skip[i]) continue;
        count++;
        sx += x; sy += y;
        xx += x * x; xy += x * y; yy += y * y;
        for (let c = 0; c < 3; c++) {
          const v = pix[4 * i + c];
          sum[c] += v; dx[c] += x * v; dy[c] += y * v;
          squares += v * v;
        }
      }
    }
    if (count < 24) continue;
    const mx = sx / count, my = sy / count;
    xx -= sx * mx; xy -= sx * my; yy -= sy * my;
    const det = xx * yy - xy * xy;
    // Too few directions, or samples all on one side: try a wider neighbourhood.
    if (det <= count * (xx + yy) || count * (yy * mx * mx - 2 * xy * mx * my + xx * my * my) > 6 * det) continue;
    for (let c = 0; c < 3; c++) {
      const vx = dx[c] - sum[c] * mx, vy = dy[c] - sum[c] * my;
      const b = (yy * vx - xy * vy) / det, d = (xx * vy - xy * vx) / det;
      grid[at + c] = sum[c] / count - b * mx - d * my;
      squares -= sum[c] * sum[c] / count + b * vx + d * vy;
    }
    const weight = between((7 - Math.sqrt(Math.max(0, squares) / (3 * count))) / 4, 0, 1);
    grid[at + 3] = weight;
    for (let c = 0; c < 3; c++) grid[at + c] *= weight;
    return;
  }
}

// A fixed translucent overlay cancels out when subtracting two observed frames:
// current - reference = (1 - opacity) * (backgroundNow - backgroundThen).
// Use this only where the reference background was predictable. At a moving edge it
// preserves detail a spatial fill cannot see. Subsampled colour needs a gentler gain.
function followMotion(pix, observed, halo, reference) {
  const {source, clean, alpha, chroma, quality} = reference;
  for (let i = 0; i < halo.length; i++) {
    if (!halo[i] || !quality[i]) continue;
    const p = 4 * i;
    const dr = observed[p] - source[p], dg = observed[p + 1] - source[p + 1], db = observed[p + 2] - source[p + 2];
    const luma = 0.299 * dr + 0.587 * dg + 0.114 * db;
    const detail = luma / (1 - alpha[i]), gain = 1 / (1 - chroma[i]);
    for (let c = p; c < p + 3; c++) {
      const current = clean[c] + detail + (observed[c] - source[c] - luma) * gain;
      pix[c] += quality[i] * (current - pix[c]);
    }
  }
}

// A smooth fit fails at a high-contrast boundary. Look along each direction for
// matching clean pixels either side of this stroke. A pair agreeing with both
// each other and the estimated detail can carry a line through the repair.
function distanceToClean(halo, w, h, x, y, dx, dy) {
  for (let k = 1; k <= 64; k++) {
    x += dx; y += dy;
    if (x < 0 || y < 0 || x >= w || y >= h) break;
    if (!halo[y * w + x]) return k;
  }
  return 0;
}

function bridgeDetail(pix, halo, w, h, x, y, amount, links) {
  const p = 4 * (y * w + x);
  let sum = 0, confidence = 0, r = 0, g = 0, b = 0;
  for (let axis = 0; axis < 4; axis++) {
    const dx = axis === 1 ? 0 : 1, dy = axis === 0 ? 0 : axis === 3 ? -1 : 1;
    const stride = dx + dy * w;
    // Cache the pair of offsets, never their colours. 255 means no usable pair.
    const at = (y * w + x) * 8 + 2 * axis;
    if (!links[at]) {
      const a = distanceToClean(halo, w, h, x, y, -dx, -dy);
      const b = a && distanceToClean(halo, w, h, x, y, dx, dy);
      links[at] = b ? a : 255;
      links[at + 1] = b;
    }
    const left = links[at], right = links[at + 1];
    if (!right) continue;
    const a = p - left * stride * 4, z = p + right * stride * 4;
    const spread = Math.max(Math.abs(pix[a] - pix[z]), Math.abs(pix[a + 1] - pix[z + 1]), Math.abs(pix[a + 2] - pix[z + 2]));
    if (spread > 22) continue;
    const t = left / (left + right);
    const red = pix[a] + (pix[z] - pix[a]) * t, green = pix[a + 1] + (pix[z + 1] - pix[a + 1]) * t,
      blue = pix[a + 2] + (pix[z + 2] - pix[a + 2]) * t;
    const dr = red - pix[p], dg = green - pix[p + 1], db = blue - pix[p + 2];
    const distance = Math.max(Math.abs(0.299 * dr + 0.587 * dg + 0.114 * db),
      0.6 * Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)));
    const trust = between((22 - spread) / 12, 0, 1) * between((38 - distance) / 20, 0, 1);
    // Prefer the closest match. Averaging competing directions equally can wash out stripes.
    const k = trust / (1 + (distance * distance + spread * spread) / 100);
    confidence += trust;
    sum += k;
    r += k * red; g += k * green; b += k * blue;
  }
  if (sum > 0) {
    const k = Math.min(1, confidence) * amount;
    pix[p] += k * (r / sum - pix[p]);
    pix[p + 1] += k * (g / sum - pix[p + 1]);
    pix[p + 2] += k * (b / sum - pix[p + 2]);
  }
}

// Reversing the blend can magnify single-pixel codec noise. Clamp only isolated
// outliers to the local range. A thin line with a matching neighbour survives.
function limitSpeckles(pix, halo, w, h) {
  const before = pix.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!halo[i]) continue;
    for (let c = 4 * i; c < 4 * i + 3; c++) {
      const a = c - w * 4, b = c + w * 4;
      const lo = Math.min(before[a - 4], before[a], before[a + 4], before[c - 4], before[c + 4], before[b - 4], before[b], before[b + 4]);
      const hi = Math.max(before[a - 4], before[a], before[a + 4], before[c - 4], before[c + 4], before[b - 4], before[b], before[b + 4]);
      pix[c] = between(before[c], lo - 2, hi + 2);
    }
  }
}

function cleanVideoEdges(pix, w, h, solid, options, observed, colour) {
  // Reuse the geometry but fit the visible background in every frame.
  const halo = options.halo || (options.halo = dilate(dilate(dilate(solid, w, h), w, h), w, h));
  const calibrate = observed && !options.reference;
  const alpha = calibrate && new Float32Array(w * h), quality = calibrate && new Float32Array(w * h);
  // Compression can make white lettering look slightly like the underlying colour.
  const shade = !calibrate ? null : Math.min(...colour) > 210 ? 255 : Math.max(...colour) < 45 ? 0 :
    0.299 * colour[0] + 0.587 * colour[1] + 0.114 * colour[2];
  if (observed && options.reference) followMotion(pix, observed, halo, options.reference);
  const step = 8, cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
  const grid = new Float32Array(rows * cols * 4), stride = cols * 4;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    fitBackground(pix, w, h, halo, x * step, y * step, grid, y * stride + 4 * x);

  // Interpolate confidence along with colour to avoid visible tile boundaries. Limit edits
  // on the fringe when a new object crosses a previously plain part of the picture.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!halo[i]) continue;
    const at = Math.floor(y / step) * stride + Math.floor(x / step) * 4;
    const u = (x % step) / step, v = (y % step) / step;
    const read = j => (grid[j] * (1 - u) + grid[j + 4] * u) * (1 - v) +
      (grid[j + stride] * (1 - u) + grid[j + stride + 4] * u) * v;
    const weight = read(at + 3);
    if (weight < 0.99) {
      if (!options.links) options.links = new Uint8Array(w * h * 8);
      bridgeDetail(pix, halo, w, h, x, y, 1 - weight, options.links);
    }
    if (weight < 0.01) continue;
    const p = i * 4, r = read(at) / weight, g = read(at + 1) / weight, b = read(at + 2) / weight;
    const error = Math.max(Math.abs(r - pix[p]), Math.abs(g - pix[p + 1]), Math.abs(b - pix[p + 2]));
    if (calibrate) {
      const ground = 0.299 * r + 0.587 * g + 0.114 * b;
      const seen = 0.299 * observed[p] + 0.587 * observed[p + 1] + 0.114 * observed[p + 2];
      if (Math.abs(shade - ground) > 45) {
        const amount = solid[i] ? (seen - ground) / (shade - ground) : 0;
        alpha[i] = between(amount, 0, 0.7);
        quality[i] = between((weight - 0.65) / 0.3, 0, 1) * between((0.8 - amount) / 0.12, 0, 1);
      }
    }
    const k = weight * (solid[i] ? between((84 - error) / 28, 0, 1) : between((42 - error) / 16, 0, 1));
    pix[p] += k * (r - pix[p]);
    pix[p + 1] += k * (g - pix[p + 1]);
    pix[p + 2] += k * (b - pix[p + 2]);
  }
  if (options.links) limitSpeckles(pix, halo, w, h);
  if (calibrate) {
    const complete = solid.every((stroke, i) => !stroke || quality[i] === 1);
    options.reference = {source: observed, clean: pix, alpha, chroma: soften(alpha, w, h), quality, complete};
  }
}

// ---- Video: reading frames, writing a new clip, and the sample ---------------------------------
// A clip cannot be taken apart and put together again in a browser without a library. What a browser can
// do is play the clip and record a canvas while it plays. So the clip is played once at its own speed,
// every frame is drawn on the canvas with the watermark cleared, and the canvas is recorded together with
// the sound of the clip. That takes as long as the clip lasts.

const VIDEO_LIMITS = {seconds: 300, mb: 300, width: 1920, height: 1080};

// The size a clip is written at: the size it came at, inside 1920 by 1080, in even numbers.
function outputSize(width, height) {
  const scale = Math.min(1, VIDEO_LIMITS.width / width, VIDEO_LIMITS.height / height);
  return [Math.max(2, 2 * Math.round(width * scale / 2)), Math.max(2, 2 * Math.round(height * scale / 2))];
}

// Resolves when the event has happened once, and refuses when the media turns out to be unreadable.
function happened(target, name) {
  return new Promise((resolve, reject) => {
    const done = () => { tidy(); resolve(); };
    const failed = () => { tidy(); reject(new Error(tr('这个视频浏览器读不了，请换一个文件。', 'This browser cannot read this video. Choose another file.'))); };
    const tidy = () => {
      target.removeEventListener(name, done);
      target.removeEventListener('error', failed);
    };
    target.addEventListener(name, done);
    target.addEventListener('error', failed);
  });
}

// A clip from an address, silent, read as far as its size and length.
async function openVideo(url) {
  const video = document.createElement('video');
  Object.assign(video, {src: url, muted: true, playsInline: true, preload: 'auto'});
  await happened(video, 'loadedmetadata');
  if (!video.videoWidth || !video.videoHeight) fail(tr('这个视频浏览器读不了，请换一个文件。', 'This browser cannot read this video. Choose another file.'));
  return video;
}

// The length of a clip. A clip that was recorded in the browser has no length written in it until it has
// been played to the end once, so that is done when needed.
async function lengthOf(video) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise(resolve => {
    const check = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.removeEventListener('durationchange', check);
        resolve();
      }
    };
    video.addEventListener('durationchange', check);
    video.currentTime = 1e9;
    setTimeout(resolve, 4000);
  });
  return Number.isFinite(video.duration) ? video.duration : 0;
}

async function seekTo(video, time) {
  const target = between(time, 0, Math.max(0, (await lengthOf(video)) - 0.05));
  if (Math.abs(video.currentTime - target) < 0.001) return;
  const waited = happened(video, 'seeked');
  video.currentTime = target;
  await waited;
}

// Grey pictures of the clip at a small size, spread over its first 45 seconds, for finding the watermark.
async function greyFrames(video, count = 24, width = 320) {
  const w = Math.max(64, 2 * Math.round(width / 2)), h = Math.max(2, Math.round(video.videoHeight * w / video.videoWidth));
  const small = canvas(w, h), x = small.getContext('2d', {willReadFrequently: true});
  const span = Math.min(await lengthOf(video), 45), frames = [];
  for (let i = 0; i < count; i++) {
    await seekTo(video, span * (0.02 + 0.96 * i / (count - 1)));
    x.drawImage(video, 0, 0, w, h);
    const data = x.getImageData(0, 0, w, h).data, grey = new Uint8Array(w * h);
    for (let p = 0, at = 0; p < grey.length; p++, at += 4) grey[p] = data[at] * 0.299 + data[at + 1] * 0.587 + data[at + 2] * 0.114;
    frames.push(grey);
  }
  return {frames, w, h};
}

// The kind of recording this browser writes: WebM in Chrome, Edge and Firefox, MP4 in Safari.
function recordingType() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  return ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type)) || null;
}

// Draws a frame of the clip on the canvas with the watermark cleared. The watermark is read from the
// frame on show before the clip plays, and so is the shape of the mark; both are kept for the whole clip.
function frameFixer(clip, view, rect, options, model) {
  const x = view.getContext('2d'), [w, h] = [view.width, view.height];
  // One object for every frame, so that what is worked out once is kept from frame to frame.
  const perFrame = {...options, mask: options.mask || null, depth: null};
  return () => {
    x.drawImage(clip, 0, 0, w, h);
    const inner = pixelRect(rect, w, h), outer = withMargin(inner, w, h);
    const frame = x.getImageData(outer.x, outer.y, outer.w, outer.h);
    model = fixRegion(frame, {x: inner.x - outer.x, y: inner.y - outer.y, w: inner.w, h: inner.h}, perFrame, model).model || model;
    if (options.whole) perFrame.mask = null;
    x.putImageData(frame, outer.x, outer.y);
  };
}

// Plays the clip once at its own speed and records the canvas while it goes. "report" is told how far
// the clip has got, from 0 to 1, and the work stops without a file when "cancelled" says so.
async function recordClean(url, view, rect, options, model, report, cancelled) {
  const type = recordingType();
  if (!type) fail(tr('这个浏览器不能录制画面，请改用较新的 Chrome、Edge 或 Firefox。', 'This browser cannot record a canvas. Use a recent Chrome, Edge or Firefox.'));
  const clip = await openVideo(url), seconds = await lengthOf(clip);
  const [w, h] = outputSize(clip.videoWidth, clip.videoHeight);
  view.width = w;
  view.height = h;
  // captureStream may queue the canvas immediately. Start with a decoded, cleaned frame,
  // even for an MP4 already at time zero whose metadata arrived before its pixels.
  const draw = frameFixer(clip, view, rect, options, model);
  await seekTo(clip, 0);
  if (clip.readyState < 2) await happened(clip, 'loadeddata');
  draw();
  const stream = view.captureStream();
  // The sound of the clip goes into the recording and nowhere else: the clip is silent until its sound
  // has been routed away from the speakers.
  let sound;
  try {
    sound = new AudioContext();
    const sink = sound.createMediaStreamDestination();
    sound.createMediaElementSource(clip).connect(sink);
    for (const track of sink.stream.getAudioTracks()) stream.addTrack(track);
    clip.muted = false;
    await sound.resume();
  } catch {
    clip.muted = true;
    if (sound) sound.close().catch(() => {});
    sound = null;
  }
  const recorder = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: Math.min(6e6, Math.round(w * h * 30 * 0.12)), audioBitsPerSecond: 128000});
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  const stopped = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, {type: type.split(';')[0]}));
    recorder.onerror = () => reject(new Error(tr('录制中途出错，请再试一次。', 'The recording failed part way. Try it once more.')));
  });
  let cancelledYet = false, silent = false;
  try {
    recorder.start(500);
    // Sound needs a fresh click to be allowed; without one the clip plays silently and the recording is silent.
    try { await clip.play(); }
    catch (error) {
      if (error?.name !== 'NotAllowedError') throw error;
      clip.muted = true;
      silent = true;
      await clip.play();
    }
    await new Promise((resolve, reject) => {
      clip.addEventListener('ended', resolve, {once: true});
      clip.addEventListener('error', () => reject(new Error(tr('视频播放到一半出错，请再试一次。', 'The clip failed part way. Try it once more.'))), {once: true});
      const step = () => {
        cancelledYet = cancelled();
        if (cancelledYet || clip.ended) return resolve();
        draw();
        report(clip.currentTime / seconds);
        // Each new frame of the clip, when the browser tells of them; otherwise each refresh of the screen.
        if (clip.requestVideoFrameCallback) clip.requestVideoFrameCallback(step);
        else requestAnimationFrame(step);
      };
      if (clip.requestVideoFrameCallback) clip.requestVideoFrameCallback(step);
      else requestAnimationFrame(step);
    });
  } finally {
    clip.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    if (sound) sound.close().catch(() => {});
    clip.removeAttribute('src');
    clip.load();
  }
  const blob = await stopped;
  return {blob, width: w, height: h, seconds, cancelled: cancelledYet, silent, type: blob.type};
}

// A short clip made on a canvas: a dark scene that moves, with a still half-transparent white caption in
// the top right corner, the way a platform watermark looks, and a quiet tone for sound.
const SAMPLE_SECONDS = 2;
function drawSampleScene(x, t, w, h, marked) {
  const sky = x.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#12304a');
  sky.addColorStop(1, '#2a6f7a');
  x.fillStyle = sky;
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#f3c04a';
  x.beginPath();
  x.arc(w * (0.12 + 0.5 * t / SAMPLE_SECONDS), h * 0.32, h * 0.08, 0, 2 * Math.PI);
  x.fill();
  for (const [colour, base, pace] of [['#2f7a63', 0.6, 0.9], ['#1f5a4d', 0.74, -1.3], ['#133d36', 0.87, 1.7]]) {
    x.fillStyle = colour;
    x.beginPath();
    x.moveTo(0, h);
    for (let px = 0; px <= w; px += 8) x.lineTo(px, h * (base + Math.sin(px / w * 7 + t * pace) * 0.05));
    x.lineTo(w, h);
    x.fill();
  }
  if (!marked) return;
  x.globalAlpha = 0.5;
  x.fillStyle = '#fff';
  x.font = `700 ${Math.round(h * 0.085)}px system-ui, sans-serif`;
  x.textAlign = 'right';
  x.fillText('小件工坊 · Little Workshop', w * 0.96, h * 0.14);
  x.globalAlpha = 1;
}

async function sampleVideo() {
  const type = recordingType();
  if (!type) fail(tr('这个浏览器不能录制画面，生成不了样例视频。', 'This browser cannot record a canvas, so the sample video cannot be made here.'));
  const w = 640, h = 360, c = canvas(w, h), x = c.getContext('2d'), stream = c.captureStream(30);
  let sound;
  try {
    sound = new AudioContext();
    const tone = sound.createOscillator(), gain = sound.createGain(), sink = sound.createMediaStreamDestination();
    tone.frequency.value = 440;
    gain.gain.value = 0.06;
    tone.connect(gain).connect(sink);
    tone.start();
    for (const track of sink.stream.getAudioTracks()) stream.addTrack(track);
    await sound.resume();
  } catch {
    if (sound) sound.close().catch(() => {});
  }
  const recorder = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: 900000});
  const chunks = [];
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  const stopped = new Promise(resolve => { recorder.onstop = () => resolve(new Blob(chunks, {type: type.split(';')[0]})); });
  const start = performance.now();
  drawSampleScene(x, 0, w, h, true);
  recorder.start(250);
  await new Promise(resolve => {
    const step = now => {
      const t = (now - start) / 1000;
      if (t >= SAMPLE_SECONDS) return resolve();
      drawSampleScene(x, t, w, h, true);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  recorder.stop();
  const blob = await stopped;
  if (sound) sound.close().catch(() => {});
  if (!blob.size) fail(tr('样例视频没有录出来，请再点一次。', 'The sample video was not recorded. Try once more.'));
  return blob;
}

// ---- The picture on a canvas with one rectangle on it ----------------------------------------
// The rectangle is dragged with a pointer or set with four number fields of the form, and each keeps the
// other up to date. The canvas shows what the tool would make of the picture as it is now, so there is
// nothing to wait for when the result is asked for.

let ED = null;
const FIELD = ['left', 'top', 'width', 'height'];

function editorFor(kind) {
  if (ED) return ED;
  const view = canvas(16, 9);
  view.className = 'mark-canvas';
  view.tabIndex = 0;
  view.setAttribute('role', 'application');
  view.setAttribute('aria-label', tr('画面，在上面拖出一个框', 'The picture. Drag a rectangle on it'));
  const note = text('p', '');
  note.className = 'mark-caption';
  const tools = document.createElement('div');
  tools.className = 'mark-tools';
  const box = document.createElement('div');
  box.className = 'mark-editor';
  box.append(view, note, tools);
  // Outside the form's fields, so that it stays usable while they are locked for the work.
  const bar = document.createElement('div');
  bar.className = 'mark-progress';
  bar.hidden = true;
  const meter = Object.assign(document.createElement('progress'), {max: 100, value: 0});
  const words = text('span', '');
  const cancel = Object.assign(document.createElement('button'), {type: 'button', className: 'ghost', textContent: tr('取消', 'Cancel')});
  bar.append(meter, words, cancel);
  const editor = {kind, box, view, x: view.getContext('2d'), tools, note, bar, meter, words, cancel, image: null, video: null, url: null,
    width: 0, height: 0, rect: null, drag: null, timer: 0, scrub: null, cancelled: false, preset: false};
  cancel.onclick = () => { editor.cancelled = true; };
  ED = editor;
  return editor;
}

// The size of the canvas on the screen: as wide as there is room for and no taller than most of the
// window, so that a portrait picture fits as well; behind it, in device pixels, at most twice that.
function fit(editor) {
  const room = editor.box.clientWidth || 640, dpr = Math.min(2, window.devicePixelRatio || 1), ratio = editor.height / editor.width || 9 / 16;
  const wide = Math.max(2, Math.min(room, Math.max(window.innerHeight * 0.7, 260) / ratio));
  const tall = wide * ratio, w = Math.round(wide * dpr), h = Math.round(tall * dpr);
  if (editor.view.style.width !== wide + 'px') {
    editor.view.style.width = wide + 'px';
    editor.view.style.height = tall + 'px';
  }
  if (editor.view.width !== w || editor.view.height !== h) {
    editor.view.width = w;
    editor.view.height = h;
  }
  return [w, h];
}

// What the form asks for at this moment.
function optionsNow() {
  return {method: $('#method').value, side: $('#side').value, strength: Number($('#strength').value) / 100,
    tolerance: Number($('#tolerance').value) / 100, whole: $('#whole').checked};
}

// The rectangle the form names, as fractions of the picture, or null when it has no size.
function rectFromForm() {
  const [left, top, width, height] = FIELD.map(id => Number($('#' + id).value));
  if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  return {x: between(left / 100, 0, 1), y: between(top / 100, 0, 1), w: Math.min(width / 100, 1 - between(left / 100, 0, 1)), h: Math.min(height / 100, 1 - between(top / 100, 0, 1))};
}

// Writes the rectangle into the four fields. What is being typed is not overwritten.
function syncFields(editor) {
  const r = editor.rect;
  for (const [at, id] of FIELD.entries()) {
    const input = $('#' + id), value = r ? [r.x, r.y, r.w, r.h][at] * 100 : 0, shown = String(Math.round(value * 10) / 10);
    if (document.activeElement === input || input.value === shown) continue;
    input.value = shown;
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }
}

// Clears one rectangle of what is on the canvas, the way the tool would, and puts it back.
function clearOnCanvas(editor, w, h, options) {
  const inner = pixelRect(editor.rect, w, h), outer = withMargin(inner, w, h);
  const frame = editor.x.getImageData(outer.x, outer.y, outer.w, outer.h);
  fixRegion(frame, {x: inner.x - outer.x, y: inner.y - outer.y, w: inner.w, h: inner.h}, options);
  editor.x.putImageData(frame, outer.x, outer.y);
}

function outline(editor, w, h) {
  const r = editor.rect, x = editor.x, edge = v => Math.round(v) + 0.5;
  const left = edge(r.x * w), top = edge(r.y * h), right = edge((r.x + r.w) * w), bottom = edge((r.y + r.h) * h);
  x.save();
  x.lineWidth = Math.max(2, w / 450);
  for (const [colour, dash] of [['rgba(0,0,0,.6)', []], ['#fff', [6, 4]]]) {
    x.strokeStyle = colour;
    x.setLineDash(dash);
    x.strokeRect(left, top, right - left, bottom - top);
  }
  x.setLineDash([]);
  x.fillStyle = '#fff';
  x.strokeStyle = 'rgba(0,0,0,.6)';
  for (const [cx, cy] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
    x.beginPath();
    x.arc(cx, cy, Math.max(4, w / 200), 0, 2 * Math.PI);
    x.fill();
    x.stroke();
  }
  x.restore();
}

// The picture, with the watermark cleared in the rectangle unless "quick" is set, which is used while
// the rectangle is being dragged, and with the rectangle drawn over it.
function draw(editor, quick) {
  clearTimeout(editor.timer);
  const [w, h] = fit(editor), source = editor.image || editor.video;
  if (!source || !editor.width) {
    // Nothing is loaded: an empty frame that says what to do.
    editor.x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--sunken').trim() || '#eee';
    editor.x.fillRect(0, 0, w, h);
    editor.x.fillStyle = '#777';
    editor.x.font = `${Math.max(14, w / 40)}px system-ui, sans-serif`;
    editor.x.textAlign = 'center';
    editor.x.fillText(tr('选择文件后，在这里框住水印', 'Choose a file, then draw a box over the watermark here'), w / 2, h / 2);
    return;
  }
  editor.x.drawImage(source, 0, 0, w, h);
  if (editor.rect && !quick && !$('#original').checked)
    clearOnCanvas(editor, w, h, {...optionsNow(), video: editor.kind === 'video'});
  if (editor.rect) outline(editor, w, h);
}

// ---- Dragging the rectangle -----------------------------------------------------------------------
function pointOf(editor, event) {
  const box = editor.view.getBoundingClientRect();
  return {x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height, px: 12 / box.width, py: 12 / box.height};
}

// What the pointer is on: a corner of the rectangle, its inside, or nothing.
function gripAt(editor, p) {
  const r = editor.rect;
  if (!r) return null;
  for (const [name, cx, cy] of [['nw', r.x, r.y], ['ne', r.x + r.w, r.y], ['sw', r.x, r.y + r.h], ['se', r.x + r.w, r.y + r.h]])
    if (Math.abs(p.x - cx) <= p.px && Math.abs(p.y - cy) <= p.py) return name;
  return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h ? 'move' : null;
}

function draggedTo(drag, p) {
  const r = drag.origin;
  if (drag.mode === 'move')
    return {x: between(r.x + p.x - drag.start.x, 0, 1 - r.w), y: between(r.y + p.y - drag.start.y, 0, 1 - r.h), w: r.w, h: r.h};
  let [x0, y0, x1, y1] = drag.mode === 'new' ? [drag.start.x, drag.start.y, p.x, p.y] : [r.x, r.y, r.x + r.w, r.y + r.h];
  if (drag.mode !== 'new') {
    if (drag.mode.includes('w')) x0 = p.x;
    else x1 = p.x;
    if (drag.mode.includes('n')) y0 = p.y;
    else y1 = p.y;
  }
  return {x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0)};
}

function wireDragging(editor) {
  const view = editor.view;
  view.addEventListener('pointerdown', event => {
    if (!editor.width || editor.working || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const p = pointOf(editor, event), grip = gripAt(editor, p);
    editor.drag = {mode: grip || 'new', start: p, origin: editor.rect ? {...editor.rect} : null};
    if (!grip) editor.rect = {x: p.x, y: p.y, w: 0, h: 0};
    view.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  view.addEventListener('pointermove', event => {
    const p = pointOf(editor, event);
    if (editor.drag) {
      editor.rect = draggedTo(editor.drag, p);
      syncFields(editor);
      draw(editor, true);
    } else if (editor.width) view.style.cursor = ({nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', move: 'move'})[gripAt(editor, p)] || 'crosshair';
  });
  const release = () => {
    if (!editor.drag) return;
    editor.drag = null;
    if (editor.rect.w < 0.004 || editor.rect.h < 0.004) editor.rect = null;
    syncFields(editor);
    draw(editor);
  };
  view.addEventListener('pointerup', release);
  view.addEventListener('pointercancel', release);
  // The arrow keys move the rectangle, a step at a time, for whoever does not use a pointer.
  view.addEventListener('keydown', event => {
    if (!editor.rect || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const step = 0.002, r = editor.rect;
    editor.rect = {...r, x: between(r.x + (event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0), 0, 1 - r.w),
      y: between(r.y + (event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0), 0, 1 - r.h)};
    syncFields(editor);
    draw(editor);
    event.preventDefault();
  });
}

// ---- Loading a picture or a clip ------------------------------------------------------------------
async function showImage(editor, file) {
  const image = await decode(file, false);
  if (editor.image) editor.image.close();
  dropClip(editor);
  editor.image = image;
  editor.width = image.width;
  editor.height = image.height;
  editor.note.textContent = tr('在图上拖出一个框，罩住水印。拖框的角可以调整大小，拖框里面可以移动。', 'Drag a rectangle over the watermark. Drag a corner to resize it, or the middle to move it.');
  draw(editor);
}

function dropClip(editor) {
  if (editor.url) URL.revokeObjectURL(editor.url);
  editor.url = null;
  editor.video = null;
}

async function showClip(editor, file) {
  const url = URL.createObjectURL(file), video = await openVideo(url), seconds = await lengthOf(video);
  if (seconds > VIDEO_LIMITS.seconds)
    fail(tr(`视频长 ${Math.round(seconds)} 秒，超过 ${VIDEO_LIMITS.seconds} 秒的上限，请先剪短。`, `The clip is ${Math.round(seconds)} seconds long, over the limit of ${VIDEO_LIMITS.seconds}. Cut it shorter first.`));
  dropClip(editor);
  editor.url = url;
  editor.video = video;
  editor.width = video.videoWidth;
  editor.height = video.videoHeight;
  await seekTo(video, Math.min(0.5, seconds / 2));
  editor.scrub.max = String(seconds);
  editor.scrub.value = String(video.currentTime);
  editor.note.textContent = tr('拖出一个框，罩住水印。水印在整段视频里必须位置不变；拖动下面的时间，可以查看别的时间点。', 'Drag a rectangle over the watermark. It must stay in the same place for the whole clip; move the time below to check other moments.');
  draw(editor);
}

// Looks for a still, light watermark in the clip and puts the rectangle around it.
async function findWatermark(editor) {
  message(tr('正在抽取画面，查找水印…', 'Looking through the clip for the watermark…'));
  const {frames, w, h} = await greyFrames(editor.video);
  const found = stillWatermark(frames, w, h);
  if (!found)
    fail(tr('没有找到位置固定、颜色浅的水印。可以自己拖一个框，罩住水印。', 'No still, light watermark was found. Drag a rectangle over the watermark yourself.'));
  editor.rect = found;
  syncFields(editor);
  draw(editor);
}

function progress(editor, share) {
  editor.meter.value = Math.round(share * 100);
  editor.words.textContent = tr(`正在处理 ${Math.round(share * 100)}%。视频要按原速播放一遍，请保持这个页面在前台。`,
    `Working, ${Math.round(share * 100)}% done. The clip plays through once at its own speed; keep this page in front.`);
}

// ---- A photograph-like picture with a watermark in the corner, made on a canvas ---------------
async function sampleImage() {
  const c = canvas(1200, 800), x = c.getContext('2d');
  const sky = x.createLinearGradient(0, 0, 0, 800);
  sky.addColorStop(0, '#6fa8d0');
  sky.addColorStop(0.55, '#f2cf9a');
  sky.addColorStop(1, '#e98f55');
  x.fillStyle = sky;
  x.fillRect(0, 0, 1200, 800);
  x.fillStyle = '#ffe9b0';
  x.beginPath();
  x.arc(300, 250, 110, 0, 2 * Math.PI);
  x.fill();
  for (const [colour, base, swell] of [['#4f8a72', 480, 70], ['#356b5a', 570, 55], ['#224f45', 650, 40], ['#153830', 720, 30]]) {
    x.fillStyle = colour;
    x.beginPath();
    x.moveTo(0, 800);
    for (let px = 0; px <= 1200; px += 20) x.lineTo(px, base + Math.sin(px / 150 + base) * swell);
    x.lineTo(1200, 800);
    x.fill();
  }
  // Fine grain over everything, as a photograph has.
  const grain = x.getImageData(0, 0, 1200, 800), d = grain.data;
  let seed = 7;
  for (let i = 0; i < d.length; i += 4) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    d[i] ^= seed & 15;
    d[i + 1] ^= seed >> 4 & 15;
    d[i + 2] ^= seed >> 8 & 15;
  }
  x.putImageData(grain, 0, 0);
  // The watermark: white writing at half opacity, bottom right.
  x.globalAlpha = 0.5;
  x.fillStyle = '#fff';
  x.font = '700 46px system-ui, sans-serif';
  x.textAlign = 'right';
  x.fillText('小件工坊 · Little Workshop', 1160, 738);
  x.globalAlpha = 1;
  return new File([await encode(c, 'image/png')], tr('样例-带水印.png', 'sample-watermarked.png'), {type: 'image/png'});
}

// The frame on show at the size the clip would be written at, for reading the watermark once.
function modelFrame(editor, rect, options) {
  const [w, h] = outputSize(editor.width, editor.height), c = canvas(w, h), x = c.getContext('2d');
  x.drawImage(editor.video, 0, 0, w, h);
  const frame = x.getImageData(0, 0, w, h);
  return {frame, box: pixelRect(rect, w, h), width: w, height: h};
}

// ---- The tools: a picture and a clip -------------------------------------------------------
const SPECS = {};

// Where the rectangle is, in percent of the picture, for whoever does not drag.
const RECTANGLE = () => [
  count('left', ['选框左边（%）', 'Left edge (%)'], 0, 0, 100),
  count('top', ['选框上边（%）', 'Top edge (%)'], 0, 0, 100),
  count('width', ['选框宽度（%）', 'Width (%)'], 0, 0, 100),
  count('height', ['选框高度（%）', 'Height (%)'], 0, 0, 100)
];

// How the watermark is taken out. "Restore" undoes a blend of one colour and needs the shade of the mark
// and, as a first guess that it corrects from the picture, the opacity; "fill" covers the strokes of the
// mark with the picture around them. The tolerance says how faint a pixel may be and still count as the
// mark; with the whole rectangle chosen it is not used.
const HOW = (video = false) => [
  pick('method', ['去除方式', 'How to take it out'], [['restore', '还原：颜色统一的半透明水印', 'Restore: a see-through mark of one colour'],
    ['fill', '修补：用周围画面盖平', 'Fill: cover it with the picture around it']], 'restore'),
  pick('side', ['水印深浅', 'Shade of the mark'], [['auto', '自动判断', 'Found automatically'], ['light', '浅色', 'Light'], ['dark', '深色', 'Dark']], 'auto'),
  count('strength', ['水印不透明度（%）', 'How opaque the mark is (%)'], 50, 10, 90),
  count('tolerance', ['容差（%）', 'Tolerance (%)'], 100, 10, 100),
  check('whole', video ? ['用「修补」覆盖整个选框', 'Use Fill on the entire rectangle'] :
    ['处理整个选框，而不只是水印的笔画', 'Work on the whole rectangle, not only the strokes of the mark']),
  check('original', ['暂时显示原图', 'Show the original for now'])
];

// The rectangle the form names, checked against the picture, or a message saying what is missing.
function checkedRect(v) {
  // Nothing drawn yet comes first, before any quibble about the numbers: it is what a visitor who has not
  // drawn a box needs to hear.
  if (['left', 'top', 'width', 'height'].some(id => !String(v[id] ?? '').trim()) || Number(v.width) < 0.5 || Number(v.height) < 0.5)
    fail(tr('请先在画面上拖出一个框，罩住水印。', 'Drag a rectangle over the watermark on the picture first.'));
  const left = number(v.left, '选框左边', 'Left edge', 0, 100), top = number(v.top, '选框上边', 'Top edge', 0, 100);
  const width = number(v.width, '选框宽度', 'Width', 0.5, 100), height = number(v.height, '选框高度', 'Height', 0.5, 100);
  if (left + width > 100.01 || top + height > 100.01) fail(tr('选框超出了画面，请把它挪回来。', 'The rectangle runs past the picture. Move it back.'));
  return {x: left / 100, y: top / 100, w: width / 100, h: height / 100};
}

// Only the fields that matter for the chosen way are shown.
function showFields() {
  for (const id of ['side', 'strength']) $('#' + id).closest('.field').hidden = $('#method').value !== 'restore';
  $('#tolerance').closest('.field').hidden = $('#whole').checked;
}

// Puts the canvas into the form, keeps the fields and the canvas in step, and keeps the preview fresh.
function mount(kind) {
  const editor = editorFor(kind);
  $('#inputs').insertBefore(editor.box, $('.f-drop').nextSibling);
  $('#inputs').after(editor.bar);
  wireDragging(editor);
  if (kind === 'video') wireClipTools(editor);
  // Whole-box repair has no individual strokes from which to infer an opacity.
  $('#method').addEventListener('change', () => {
    if (kind === 'video' && $('#method').value === 'restore') $('#whole').checked = false;
    showFields();
  });
  $('#whole').addEventListener('change', () => {
    if (kind === 'video' && $('#whole').checked) $('#method').value = 'fill';
    showFields();
  });
  showFields();
  // A change in the fields moves the rectangle; the preview follows a moment after the last change.
  $('#inputs').addEventListener('input', () => {
    editor.rect = rectFromForm();
    clearTimeout(editor.timer);
    editor.timer = setTimeout(() => draw(editor), 140);
  });
  new ResizeObserver(() => { if (!editor.drag && !editor.working) draw(editor); }).observe(editor.box);
  draw(editor);
}

// For a clip: a button that looks for the watermark, and the moment of the clip that is on show.
function wireClipTools(editor) {
  const find = Object.assign(document.createElement('button'), {type: 'button', className: 'ghost', textContent: tr('自动查找水印', 'Find the watermark')});
  find.onclick = () => busy(async () => {
    if (!editor.video) fail(tr('请先选择视频，或点击「试用样例」。', 'Choose a video or try the example first.'));
    await findWatermark(editor);
  });
  const scrub = Object.assign(document.createElement('input'), {type: 'range', className: 'mark-scrub', min: '0', max: '0', step: '0.01'});
  scrub.setAttribute('aria-label', tr('预览时刻（秒）', 'Moment to preview, in seconds'));
  const clock = text('output', '');
  scrub.addEventListener('input', () => {
    clock.textContent = Number(scrub.value).toFixed(1) + tr(' 秒', ' s');
    clearTimeout(editor.timer);
    editor.timer = setTimeout(async () => {
      await seekTo(editor.video, Number(scrub.value));
      draw(editor);
    }, 80);
  });
  const line = document.createElement('label');
  line.className = 'mark-time';
  line.append(text('span', tr('预览时刻', 'Preview at')), scrub, clock);
  editor.tools.append(find, line);
  editor.scrub = scrub;
}

// The message when the rectangle holds nothing that can be taken out.
const NOTHING = () => fail(tr('选框里没有找到可以去掉的水印。可以把选框拉大一点，或把方式换成「修补」。', 'No watermark was found in the rectangle. Make the rectangle a little larger, or choose Fill.'));

const EXAMPLE = {method: 'restore', side: 'auto', strength: '50', tolerance: '100', whole: false, original: false};

SPECS['image-unwatermark'] = {
  action: ['去掉水印', 'Remove watermark'],
  files: {mb: 24, picked: async (state, files) => {
    // The example comes with its rectangle; a file of one's own starts without one.
    const preset = ED.preset;
    ED.preset = false;
    await showImage(ED, files[0]);
    if (!preset) {
      ED.rect = null;
      syncFields(ED);
    }
  }},
  form: () => [
    drop(['选择带水印的图片', 'Choose a picture with a watermark'], '.jpg,.jpeg,.png,.webp', ['JPG、PNG、WebP，最大 24 MB', 'JPG, PNG or WebP · up to 24 MB']),
    ...RECTANGLE(), ...HOW()
  ],
  wire: () => mount('image'),
  sample: () => {
    ED.preset = true;
    return {values: {left: '50', top: '86', width: '48', height: '9', ...EXAMPLE}, file: sampleImage};
  },
  run: async (v, state) => {
    needFiles(state.files[0]);
    if (!ED.image) fail(tr('图片还没有读出来，请重新选择。', 'The picture has not been read yet. Choose it again.'));
    const rect = checkedRect(v), options = optionsNow();
    // A picture with a very long side is written at 5000 pixels, so that the work stays within reach.
    const scale = Math.min(1, 5000 / Math.max(ED.width, ED.height)), w = Math.max(1, Math.round(ED.width * scale)), h = Math.max(1, Math.round(ED.height * scale));
    const c = canvas(w, h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(ED.image, 0, 0, w, h);
    const frame = x.getImageData(0, 0, w, h), result = fixRegion(frame, pixelRect(rect, w, h), options);
    if (!result.changed) NOTHING();
    x.putImageData(frame, 0, 0);
    const blob = await encode(c, 'image/png');
    return {blob, name: 'cleaned.png', label: tr('下载图片', 'Download image'),
      title: tr(`${w} × ${h} 像素 · ${bytes(blob.size)}`, `${w} × ${h} px · ${bytes(blob.size)}`),
      // When restoring, the opacity the picture itself gave is shown, so that the visitor can see how far
      // their guess was off.
      view: table([tr('去除方式', 'How'), ...(options.method === 'restore' ? [tr('读到的不透明度', 'Opacity read')] : []), tr('改动的像素', 'Pixels changed'), tr('输出格式', 'Output')],
        [[options.method === 'restore' ? tr('还原', 'Restore') : tr('修补', 'Fill'),
          ...(options.method === 'restore' ? [tr(`约 ${Math.round(result.model.opacity * 100)}%`, `about ${Math.round(result.model.opacity * 100)}%`)] : []),
          tr(`${result.changed} 个，占画面 ${(result.changed / (w * h) * 100).toFixed(1)}%`, `${result.changed}, ${(result.changed / (w * h) * 100).toFixed(1)}% of the picture`), 'PNG']])};
  }
};

SPECS['video-unwatermark'] = {
  action: ['去掉水印', 'Remove watermark'],
  files: {mb: VIDEO_LIMITS.mb, picked: async (state, files) => {
    const preset = ED.preset;
    ED.preset = false;
    await showClip(ED, files[0]);
    if (!preset) {
      ED.rect = null;
      syncFields(ED);
    }
  }},
  form: () => [
    drop(['选择带水印的视频', 'Choose a video with a watermark'], 'video/*,.mp4,.webm,.mov,.m4v,.mkv', ['浏览器能播放的视频，最大 300 MB、5 分钟', 'Any video this browser plays · up to 300 MB and 5 minutes']),
    ...RECTANGLE(), ...HOW(true)
  ],
  wire: () => mount('video'),
  sample: () => {
    ED.preset = true;
    return {values: {left: '36', top: '5', width: '61', height: '13', ...EXAMPLE}, file: async () => {
      const blob = await sampleVideo();
      return new File([blob], tr('样例-带水印视频.', 'sample-watermarked.') + (blob.type.includes('mp4') ? 'mp4' : 'webm'), {type: blob.type});
    }};
  },
  run: async (v, state) => {
    needFiles(state.files[0]);
    if (!ED.video) fail(tr('视频还没有读出来，请重新选择。', 'The video has not been read yet. Choose it again.'));
    if (!recordingType()) fail(tr('这个浏览器不能录制画面，请改用较新的 Chrome、Edge 或 Firefox。', 'This browser cannot record a canvas. Use a recent Chrome, Edge or Firefox.'));
    const rect = checkedRect(v), options = {...optionsNow(), video: true, rounds: 4};
    // The watermark is read from the frame on show and kept for the whole clip, before anything is recorded.
    const onShow = modelFrame(ED, rect, options), first = fixRegion(onShow.frame, onShow.box, options);
    if (!first.changed) NOTHING();
    ED.cancelled = false;
    ED.working = true;
    ED.bar.hidden = false;
    progress(ED, 0);
    try {
      const out = await recordClean(ED.url, ED.view, rect, options, first.model, share => progress(ED, share), () => ED.cancelled);
      if (out.cancelled) fail(tr('已取消，没有生成视频。', 'Cancelled. No video was made.'));
      const extension = out.type.includes('mp4') ? 'mp4' : 'webm', view = document.createDocumentFragment();
      view.append(Object.assign(document.createElement('video'), {src: URL.createObjectURL(out.blob), controls: true, playsInline: true, className: 'mark-result'}));
      view.append(table([tr('输出格式', 'Format'), tr('画面', 'Picture'), tr('时长', 'Length')],
        [[extension.toUpperCase(), `${out.width} × ${out.height}`, tr(`${Math.round(out.seconds)} 秒`, `${Math.round(out.seconds)} s`)]]));
      return {blob: out.blob, name: 'cleaned.' + extension, label: tr('下载视频', 'Download video'),
        title: tr(`${out.width} × ${out.height} · ${Math.round(out.seconds)} 秒 · ${extension.toUpperCase()} · ${bytes(out.blob.size)}`,
          `${out.width} × ${out.height} · ${Math.round(out.seconds)} s · ${extension.toUpperCase()} · ${bytes(out.blob.size)}`), view};
    } finally {
      ED.working = false;
      ED.bar.hidden = true;
      draw(ED);
    }
  }
};

return SPECS;
};
})();
