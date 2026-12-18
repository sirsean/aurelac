import {
  BOARD, TUNING, between, clamp, closestSeam, layoutFor, mix, openingLip, openings, point, randomFrom,
} from './geometry.js';
import { createLiquidSplash } from './liquid-splash.js';
import { loadIllustration } from './illustrations.js';
import { drawBlisters, drawLiftedBlisters, drawPearlBench, drawRuptureGas, rupturePose } from './harvest-render.js';
import { nodeFor } from './nodes.js';
import { loadPearlIllustration } from './pearl-render.js';
import { STONE } from './blade.js';
import { exposed, peelFront, peelHandle } from './specimen.js';
import { CONDITIONS } from './career/content.js';

export const PEARL_REVEAL_DURATION = 960;

const shell = new Path2D(
  'M66 139C64 124 73 108 78 97C79 81 92 73 101 69C109 54 126 53 142 58C157 49 178 51 192 62C207 59 220 64 231 72C247 72 256 78 264 91C276 91 284 98 290 109C305 115 310 126 310 145C327 157 326 171 327 187C346 203 344 220 338 235C346 249 336 269 324 276C325 290 311 303 300 307C295 323 276 328 261 330C251 345 230 348 218 342C205 354 184 352 169 342C148 347 134 336 127 326C109 330 91 317 88 300C72 295 62 282 63 263C50 251 49 233 58 218C47 204 49 188 57 177C47 161 54 148 66 139Z',
);

// These three folds provide a traceable husk while the illustration loads.
const shellFolds = [
  'M73 133C122 88 141 132 180 87C214 54 264 91 264 120C267 142 237 155 216 136C193 115 227 100 242 116C249 124 239 134 232 129',
  'M54 207C91 164 131 179 164 151C192 132 192 166 238 172C282 172 282 144 308 151',
  'M71 271C122 236 141 259 176 225C209 195 231 217 259 200C287 182 301 197 328 183',
].map((path) => new Path2D(path));

const lobeArt = [
  [171, 145, 'M150 152C153 130 179 125 200 133C221 140 230 156 218 174C205 193 181 196 164 183C152 175 145 165 150 152Z'],
  [223, 171, 'M198 178C204 155 225 149 248 158C272 168 284 189 270 207C258 225 232 228 215 215C206 208 194 195 198 178Z'],
  [270, 205, 'M243 210C250 190 270 180 291 192C308 202 314 222 303 240C292 254 267 254 252 242C241 233 239 222 243 210Z'],
  [133, 150, 'M108 174C110 150 130 131 150 132C163 130 182 141 188 155C193 176 181 193 155 206C141 215 111 202 108 174Z'],
  [168, 170, 'M136 207C129 186 157 159 180 158C198 154 215 165 222 180C231 201 212 222 189 227C166 236 145 228 136 207Z'],
  [203, 190, 'M172 225C176 203 196 176 221 177C247 176 263 198 257 215C251 238 235 250 210 249C192 250 176 243 172 225Z'],
  [238, 210, 'M211 244C217 223 232 199 253 200C275 202 291 223 280 244C269 265 247 268 233 266C223 266 211 257 211 244Z'],
  [273, 230, 'M247 260C248 247 265 230 283 229C298 231 307 249 296 260C285 276 256 278 247 260Z'],
].map(([x, y, outline]) => ({ x, y, path: new Path2D(outline) }));

const ink = '#352e27';
const materials = {
  flesh: ['#d99258', '#b66b42', '#704333'],
  membrane: ['#e2a0af', '#b96a7d', '#763b4e'],
};

function smoothLine(ctx, points, connected = false) {
  if (connected) ctx.lineTo(points[0].x, points[0].y);
  else ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length - 1; index++) {
    const next = between(points[index], points[index + 1], 0.5);
    ctx.quadraticCurveTo(points[index].x, points[index].y, next.x, next.y);
  }
  const last = points.at(-1);
  ctx.lineTo(last.x, last.y);
}

function line(ctx, path, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(path);
}

function fill(ctx, path, color) {
  ctx.fillStyle = color;
  ctx.fill(path);
}

function radial(ctx, x, y, radius, colors) {
  const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
  const positions = [0, 0.61, 1];
  colors.forEach((color, index) => gradient.addColorStop(positions[index], color));
  return gradient;
}

function patina(ctx, random, amount, colors, bounds, size = 1.9) {
  for (let index = 0; index < amount; index++) {
    const x = bounds.x + random() * bounds.width;
    const y = bounds.y + random() * bounds.height;
    const length = 0.4 + random() * size;
    const shade = colors[index % colors.length];
    const mark = new Path2D();
    mark.moveTo(x, y);
    mark.quadraticCurveTo(x + length, y - length * 0.55, x + length * 1.7, y - length * 0.5);
    line(ctx, mark, shade, 0.38 + random() * 0.65);
  }
}

function createShellLayer(appearance, image) {
  const layer = document.createElement('canvas');
  const scale = 2;
  layer.width = BOARD.width * scale;
  layer.height = BOARD.height * scale;
  const ctx = layer.getContext('2d');
  ctx.scale(scale, scale);

  if (image.naturalWidth) {
    // Every plate is trimmed to its silhouette. Keep the crease and all hit regions
    // in board coordinates, with the husk centered on the same work area at every stage.
    const width = 312 * appearance.width;
    const height = 301 * appearance.height;
    ctx.drawImage(image, 198 - width / 2, 196 - height / 2, width, height);
    return layer;
  }

  ctx.translate(197, 196);
  ctx.scale(appearance.width, appearance.height);
  ctx.translate(-197, -196);
  fill(ctx, shell, radial(ctx, 142, 124, 220, appearance.colors));
  line(ctx, shell, ink, 1.8);
  for (const fold of shellFolds) line(ctx, fold, '#715449', 1);
  return layer;
}

function createShellShadow(body) {
  const layer = document.createElement('canvas');
  layer.width = body.width;
  layer.height = body.height;
  const ctx = layer.getContext('2d');
  ctx.shadowColor = '#302d2059';
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 12;
  ctx.shadowBlur = 18;
  ctx.drawImage(body, 0, 0);
  ctx.shadowColor = 'transparent';
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(body, 0, 0);
  return layer;
}

function trayLine(ctx, x, y, dx, dy) {
  const path = new Path2D();
  path.moveTo(x, y + 12 * dy);
  path.lineTo(x, y);
  path.lineTo(x + 12 * dx, y);
  line(ctx, path, '#30382b78', 0.9);
}

function createTrayLayer() {
  const layer = document.createElement('canvas');
  layer.width = BOARD.width * 2;
  layer.height = BOARD.height * 2;
  const ctx = layer.getContext('2d');
  ctx.scale(2, 2);
  const background = radial(ctx, 168, 128, 292, ['#949881', '#888f76', '#79836c']);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, BOARD.width, BOARD.height);
  const random = randomFrom(49582);
  patina(ctx, random, 3300, ['#e4ddaf1c', '#3d432d26', '#bab88f34'],
    { x: 0, y: 0, width: BOARD.width, height: BOARD.height }, 1.9);

  for (const [x, y, dx, dy] of [[14, 15, 1, 1], [386, 15, -1, 1], [14, 359, 1, -1], [386, 359, -1, -1]]) {
    trayLine(ctx, x, y, dx, dy);
  }
  ctx.strokeStyle = '#30382b65';
  ctx.lineWidth = 0.8;
  for (let x = 27; x < 98; x += 7) {
    ctx.beginPath();
    ctx.moveTo(x, 344);
    ctx.lineTo(x, (x - 27) % 35 === 0 ? 353 : 349);
    ctx.stroke();
  }
  return layer;
}

function cavityRim(seam, range) {
  const top = [];
  const bottom = [];
  for (let index = range.start; index <= range.end; index++) {
    const taper = Math.sin(Math.PI * (index - range.start) / (range.end - range.start));
    const { normal } = seam[index];
    const upperLip = openingLip(seam, range, index, -1);
    const lowerLip = openingLip(seam, range, index, 1);
    // Keep the playable opening geometry underneath this shallow torn edge.
    const upperGrain = taper * (2.1 * Math.sin(index * 0.66) + 0.9 * Math.cos(index * 1.91));
    const lowerGrain = taper * (2.9 * Math.cos(index * 0.52) + Math.sin(index * 1.73));
    top.push(point(upperLip.x + normal.x * upperGrain, upperLip.y + normal.y * upperGrain));
    bottom.push(point(lowerLip.x + normal.x * lowerGrain, lowerLip.y + normal.y * lowerGrain));
  }
  const path = new Path2D();
  const lip = new Path2D();
  smoothLine(path, top);
  smoothLine(lip, bottom);
  smoothLine(path, bottom.reverse(), true);
  path.closePath();
  return { path, lip };
}

function createLobeLayer(image) {
  const layer = document.createElement('canvas');
  layer.width = BOARD.width * 2;
  layer.height = BOARD.height * 2;
  const ctx = layer.getContext('2d');
  ctx.scale(2, 2);
  if (image?.naturalWidth) {
    ctx.drawImage(image, 66, 63, 270, 250);
    return layer;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const random = randomFrom(1223);
  for (const { x, y, path: lobe } of lobeArt) {
    fill(ctx, lobe, radial(ctx, x, y, 68, materials.flesh));
    ctx.save();
    ctx.clip(lobe);
    patina(ctx, random, 110, ['#f8c6946e', '#50322d66', '#ffce9470'],
      { x: x - 29, y: y - 22, width: 84, height: 100 }, 2.6);
    const lobeSheen = new Path2D();
    lobeSheen.moveTo(x - 11, y + 11);
    lobeSheen.quadraticCurveTo(x + 5, y - 8, x + 30, y + 2);
    line(ctx, lobeSheen, '#ffd7a677', 1.1);
    ctx.restore();
    line(ctx, lobe, '#4a3029', 1.35);
  }
  return layer;
}

function createMembraneGrain(image) {
  const layer = document.createElement('canvas');
  layer.width = BOARD.width * 2;
  layer.height = BOARD.height * 2;
  const ctx = layer.getContext('2d');
  ctx.scale(2, 2);
  if (image?.naturalWidth) {
    ctx.drawImage(image, 71, 66, 267, 244);
    return layer;
  }
  ctx.lineCap = 'round';
  patina(ctx, randomFrom(1578), 430, ['#6c403a47', '#fed0bd75', '#ecafa88f'],
    { x: 65, y: 80, width: 285, height: 220 });
  return layer;
}

function drawMembrane(ctx, specimen, pose, grain) {
  const front = peelFront(specimen);
  if (front < 0) return;

  const { anchors } = layoutFor(specimen);
  const base = anchors[front];
  const unstretched = peelHandle(specimen, front);
  const bend = pose?.catch === 'angle' ? 0 : (pose?.load ?? 0);
  const loadPoint = pose?.anchor ?? base;
  const target = pose?.target ?? unstretched;
  const cover = new Path2D();
  const spread = front / anchors.length;
  const edgeX = mix(355, base.x - 22, spread);
  const foldX = mix(base.x + 29 - 40 * spread, loadPoint.x, bend);
  cover.moveTo(edgeX, 61);
  cover.bezierCurveTo(edgeX - 32, 112, foldX + 19, loadPoint.y - 24, foldX, loadPoint.y);
  cover.bezierCurveTo(foldX - 7, loadPoint.y + 21, edgeX - 30, 248, edgeX - 23, 311);
  cover.lineTo(0, 331);
  cover.lineTo(0, 57);
  cover.closePath();

  fill(ctx, cover, radial(ctx, 179, 137, 199, materials.membrane));
  ctx.save();
  ctx.clip(cover);
  ctx.drawImage(grain, 0, 0, BOARD.width, BOARD.height);
  const stretch = distanceSquared(target, unstretched);
  for (let index = 0; index < 10; index++) {
    const width = index * 19;
    const fold = new Path2D();
    fold.moveTo(82 + width, 112);
    fold.bezierCurveTo(104 + width, 145, 176 + width / 2, 186, loadPoint.x + 8, loadPoint.y + bend * 10);
    line(ctx, fold, bend > 0.2 ? '#74433e84' : '#814e494d', 0.72);
  }
  if (stretch < 90) {
    const looseFold = new Path2D('M110 152Q130 175 156 172T197 190T234 198');
    line(ctx, looseFold, '#f3b5a482', 1.5);
  }
  drawSectionFolds(ctx, anchors, front);
  drawWetness(ctx, specimen, anchors);
  ctx.restore();
}

function drawSectionFolds(ctx, anchors, front) {
  for (let boundary = anchors[0].end; boundary < anchors.length; boundary = anchors[boundary].end) {
    if (boundary <= front) continue;
    const { x, y } = between(anchors[boundary - 1], anchors[boundary], 0.5);
    const fold = new Path2D();
    fold.moveTo(x + 21, y - 37);
    fold.bezierCurveTo(x - 1, y - 18, x + 9, y + 9, x - 21, y + 35);
    line(ctx, fold, '#76433d70', 2.8);
    ctx.save();
    ctx.translate(1, 1.7);
    line(ctx, fold, '#efb2a3a8', 1.2);
    ctx.restore();
  }
}

function distanceSquared(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

function drawWetness(ctx, specimen, anchors) {
  for (const [index, attachment] of specimen.attachments.entries()) {
    if (attachment.state !== 'attached' || attachment.wetness <= 0) continue;
    const { x, y, direction } = anchors[index];
    const { wetness } = attachment;
    const reach = mix(6, 32, Math.sqrt(wetness));
    ctx.save();
    ctx.translate(x + direction.x * 4, y + 6);
    ctx.rotate(Math.atan2(direction.y, direction.x));
    ctx.scale(1, 0.69);
    const wash = ctx.createRadialGradient(0, 0, 1, 0, 0, reach);
    wash.addColorStop(0, '#804153aa');
    wash.addColorStop(0.52, '#7d425070');
    wash.addColorStop(1, '#7d425000');
    ctx.globalAlpha = wetness;
    ctx.fillStyle = wash;
    ctx.fillRect(-reach, -reach, reach * 2, reach * 2);

    if (index % 2 === 0) {
      const glint = new Path2D();
      const length = reach * (index % 3 === 0 ? 0.72 : 0.47);
      glint.moveTo(-length * 0.58, 0);
      glint.quadraticCurveTo(0, -3.8 * wetness, length * 0.42, 0);
      ctx.globalAlpha = wetness ** 1.8 * (CONDITIONS[specimen.condition]?.gloss ?? 1);
      line(ctx, glint, '#ffe3d2', 1.6 + wetness * 1.8);
    }
    ctx.restore();
  }
}

function drawDiffuserContact(ctx, gesture) {
  if (!gesture?.diffusing) return;
  const { x, y } = gesture.contact;
  const sheen = new Path2D();
  sheen.moveTo(x - 13, y - 6);
  sheen.quadraticCurveTo(x - 6, y - 13, x + 6, y - 8);
  sheen.moveTo(x - 5, y + 9);
  sheen.quadraticCurveTo(x + 5, y + 8, x + 11, y + 2);
  line(ctx, sheen, '#65443d', 4);
  line(ctx, sheen, '#ffedd0', 2.3);
}

function drawFlap(ctx, specimen, ranges, pose, fibers) {
  const front = peelFront(specimen);
  if (front === -1) return;
  const attachment = layoutFor(specimen).anchors[front];
  const segment = attachment.seamT * specimen.cut.length;
  const range = ranges.find(({ start, end }) =>
    start <= segment && end >= segment);
  if (!range) return;
  const wet = specimen.attachments[front].wetness;

  const tip = pose?.target ?? peelHandle(specimen, front);
  const base = pose?.anchor ?? attachment;
  const tension = pose?.load ?? 0;
  const bunch = pose?.catch === 'angle' ? tension : 0;
  const facing = Math.sign(attachment.direction.x);
  const dx = (tip.x - base.x) * facing;
  const dy = tip.y - base.y;
  const direction = Math.atan2(attachment.direction.y, Math.abs(attachment.direction.x));
  const turn = clamp(Math.atan2(dy, dx) - direction, -0.48, 0.48);
  const angle = direction + turn * (1 - bunch * 0.65);
  const length = Math.max(8, dx * Math.cos(angle) + dy * Math.sin(angle) - bunch * 7);
  const width = mix((7 + 7 * wet) * (0.6 + 0.1 * attachment.size), 19, tension) + 4 * bunch;
  const rim = mix(5, 14, wet) * (1 - 0.55 * bunch);

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(facing, 1);
  ctx.rotate(angle);

  const flap = new Path2D();
  flap.moveTo(-9, -3);
  flap.bezierCurveTo(length * 0.18, -width * 0.28, length * 0.57, -width, length, -width);
  flap.bezierCurveTo(length + rim * 0.45, -width * 1.02, length + rim, -width * 0.6, length + rim, -width * 0.12);
  flap.bezierCurveTo(length + rim * 0.75, width * 0.3, length * 0.71, width * 0.88, length * 0.51, width * 0.61);
  flap.quadraticCurveTo(length * 0.22, width * 0.39, -9, 3);
  flap.closePath();

  ctx.save();
  ctx.translate(1, 4 + wet * 3);
  fill(ctx, flap, '#3d251d82');
  ctx.restore();
  fill(ctx, flap, radial(ctx, length - 5, -width / 2, Math.max(29, length * 0.85), materials.membrane));
  if (fibers.naturalWidth) {
    ctx.save();
    ctx.clip(flap);
    ctx.drawImage(fibers, -9, -width * 1.3, length + rim + 14, width * 2.4);
    ctx.restore();
  }
  line(ctx, flap, '#67423c', 1.18);

  for (const crease of [-0.67, -0.16, 0.27]) {
    const fold = new Path2D();
    fold.moveTo(-3, crease * 4);
    fold.quadraticCurveTo(length * 0.39, crease * width - 1, length * 0.90, crease * width);
    line(ctx, fold, '#774349ba', 0.9 + tension * 0.65);
  }

  if (bunch > 0) {
    const wrinkles = new Path2D();
    for (const mark of [0, 1, 2, 3]) {
      const x = -12 + mark * mix(9, 5, bunch);
      const depth = (10 + 10 * bunch) * (1 - mark * 0.09);
      wrinkles.moveTo(x + 4, -depth);
      wrinkles.quadraticCurveTo(x - 6, -2, x + 3, depth);
    }
    ctx.globalAlpha = bunch;
    line(ctx, wrinkles, '#533035', 3.4);
    ctx.save();
    ctx.translate(-1.8, -0.3);
    line(ctx, wrinkles, '#ffc5ad', 1.8);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // The free end overhangs the grip point, with the darker underside facing the pull.
  const underside = new Path2D();
  underside.moveTo(length - rim * 0.3, -width * 0.71);
  underside.quadraticCurveTo(length + rim * 0.62, -width * 0.96, length + rim, -width * 0.12);
  underside.quadraticCurveTo(length + rim * 0.65, width * 0.23, length - rim * 0.76, width * 0.53);
  underside.quadraticCurveTo(length + rim * 0.04, -width * 0.13, length - rim * 0.3, -width * 0.71);
  fill(ctx, underside, '#66353e');
  const edge = new Path2D();
  edge.moveTo(length * 0.55, -width * 0.72);
  edge.quadraticCurveTo(length + rim * 0.63, -width * 1.34, length + rim, -width * 0.12);
  line(ctx, edge, '#dfa0a0', 0.95);
  ctx.globalAlpha = wet ** 1.7 * (CONDITIONS[specimen.condition]?.gloss ?? 1);
  line(ctx, edge, '#fff0d6', 1.2 + wet * 1.75);
  ctx.restore();

  if (pose?.catch && tension > 0.15) {
    const angle = Math.atan2(tip.y - base.y, tip.x - base.x);
    const contact = new Path2D();
    contact.ellipse(base.x, base.y, 3.5 + tension * 4, 1.9 + tension, angle + Math.PI / 2, 0, 2 * Math.PI);
    line(ctx, contact, '#52312db9', 3.1);
    line(ctx, contact, pose.catch === 'dry' ? '#c5907e' : '#fbe1c3', 1.5 + tension * 0.4);
  }
}

function drawDetachedFlap(ctx, { tip, direction, torn }, progress) {
  const curl = new Path2D(torn
    ? 'M-16 19L-8 11L-12 7L1 4L-2-3L11-3L10-9C23-16 39-8 35 3C31 14 14 18 3 15L-1 23L-7 19L-18 27Z'
    : 'M-16 19C-12 3 2-13 23-12C39-11 40 8 24 13C11 17 7 8 1 14C-4 19-9 28-18 27Z');
  const edge = new Path2D(torn
    ? 'M12-8C28-15 38-3 30 5C26 9 21 11 18 10'
    : 'M-13 20C-7 2 9-11 27-7C35-5 35 5 28 7C15 10 11 0 3 8');
  ctx.save();
  const travel = 1 - (1 - progress) ** 3;
  ctx.translate(tip.x + direction.x * 74 * travel, tip.y + direction.y * 74 * travel);
  ctx.scale(Math.sign(direction.x) || 1, 1);
  ctx.rotate((torn ? -1.5 : 0.8) * travel);
  ctx.scale(1 - 0.48 * travel, 1 - 0.25 * travel);
  ctx.globalAlpha = 1 - clamp((progress - 0.12) / 0.88);
  fill(ctx, curl, radial(ctx, 13, 2, 36, materials.membrane));
  line(ctx, curl, '#623e36', 1.5);
  line(ctx, edge, '#ffe0c9c0', 1.5);
  ctx.restore();
}

function drawDamage(ctx, specimen) {
  const { anchors } = layoutFor(specimen);
  for (const [index, attachment] of specimen.attachments.entries()) {
    if (!attachment.tearAt) continue;
    const { x, y } = attachment.tearAt;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.sign(anchors[index].direction.x), 1);
    const remnant = new Path2D();
    remnant.moveTo(0, 0);
    remnant.bezierCurveTo(7, -3, 12, -24, 35, -24);
    remnant.quadraticCurveTo(34, -17, 45, -16);
    remnant.lineTo(33, -13);
    remnant.quadraticCurveTo(29, -13, 32, -7);
    remnant.lineTo(21, -8);
    remnant.quadraticCurveTo(16, -6, 18, 1);
    remnant.quadraticCurveTo(8, 3, 0, 0);
    remnant.closePath();
    fill(ctx, remnant, radial(ctx, 18, -13, 32, materials.membrane));
    line(ctx, remnant, '#623f36', 1.3);
    ctx.restore();
  }
  for (const nick of specimen.nicks) {
    const mark = new Path2D();
    mark.moveTo(nick.x - 4, nick.y - 5);
    mark.lineTo(nick.x + 1, nick.y - 1);
    mark.lineTo(nick.x - 1, nick.y + 2);
    mark.lineTo(nick.x + 4, nick.y + 6);
    line(ctx, mark, '#723b37', 1.65);
  }
}

function drawSeam(ctx, specimen, lobes) {
  const { seam } = layoutFor(specimen);
  // The same seam samples determine the playable cut and its visible lips.
  const lip = new Path2D();
  smoothLine(lip, seam);
  line(ctx, lip, '#fbe6c4b0', 4.2);
  line(ctx, lip, '#51362e', 1.95);

  const ranges = openings(specimen.cut).map((range) => ({ ...range, ...cavityRim(seam, range) }));
  for (const range of ranges) {
    fill(ctx, range.path, radial(ctx, 215, 171, 135, ['#785542', '#52382e', '#312322']));
    ctx.save();
    ctx.clip(range.path);
    ctx.drawImage(lobes, 0, -1, BOARD.width, BOARD.height);
    ctx.restore();
  }
  return ranges;
}

function drawOpening(ctx, specimen, ranges, pose, gesture, grain, drawInterior) {
  for (const { path, lip } of ranges) {
    ctx.save();
    ctx.clip(path);
    drawMembrane(ctx, specimen, pose, grain);
    drawDamage(ctx, specimen);
    // A torn remnant lies behind the exposed blisters and their cutting cues.
    drawInterior?.();
    drawDiffuserContact(ctx, gesture);
    line(ctx, path, '#46261f65', 10);
    line(ctx, lip, '#af664e73', 5.8);
    ctx.restore();
    line(ctx, path, '#4f352bd9', 1.6);
    ctx.save();
    ctx.translate(0, 2.2);
    line(ctx, lip, '#ffe0bd9b', 1.05);
    ctx.restore();
  }
}

function drawContact(ctx, gesture, seam) {
  if (gesture?.tool !== 'blade') return;
  const { x, y } = gesture.contact;
  ctx.save();
  const depression = ctx.createRadialGradient(x, y, 0, x, y, 21);
  depression.addColorStop(0, '#4f342943');
  depression.addColorStop(1, '#00000000');
  ctx.fillStyle = depression;
  ctx.fillRect(x - 21, y - 21, 42, 42);
  if (gesture.bunch) {
    const { normal } = closestSeam(seam, gesture.contact).sample;
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(-normal.x, normal.y));
    ctx.scale(gesture.bunchDirection, 1);
    for (let index = 0; index < 3; index++) {
      const rim = 9 + 6 * index + gesture.bunch * 4;
      const height = 18 - 2 * index;
      const bend = new Path2D();
      bend.moveTo(rim, -height);
      bend.quadraticCurveTo(rim - 11 * gesture.bunch, 0, rim, height);
      line(ctx, bend, '#5b40379e', 2.5 + gesture.bunch);
      ctx.save();
      ctx.translate(1.7, 0);
      line(ctx, bend, '#f0d6b5a9', 1.2);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawStone(ctx, gesture) {
  const { left, right, top, bottom } = STONE;
  const stone = new Path2D();
  stone.roundRect(left, top, right - left, bottom - top, 9);
  ctx.save();
  ctx.translate(2, 5);
  fill(ctx, stone, '#252c2270');
  ctx.restore();
  const face = ctx.createLinearGradient(0, top, 0, bottom);
  face.addColorStop(0, '#a6a79a');
  face.addColorStop(0.46, '#818677');
  face.addColorStop(1, '#616653');
  fill(ctx, stone, face);
  line(ctx, stone, '#484d40', 2);
  const travel = new Path2D();
  travel.moveTo(left + 22, (top + bottom) / 2);
  travel.lineTo(right - 22, (top + bottom) / 2);
  line(ctx, travel, '#c3c3a98a', 1);
  if (gesture?.tool !== 'stone') return;
  const { x, y } = gesture.contact;
  const blade = new Path2D();
  blade.moveTo(x - 19, y + 4);
  blade.lineTo(x + 17, y - 7);
  blade.lineTo(x + 12, y + 1);
  blade.closePath();
  fill(ctx, blade, '#e4dfc9');
  line(ctx, blade, '#46463d', 1.4);
}

function drawDebug(ctx, specimen, pose) {
  const { seam, anchors } = layoutFor(specimen);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#fff4d9';
  ctx.fillRect(10, 13, 170, 37);
  ctx.fillStyle = '#1b211a';
  ctx.fillText(`Opening ${openings(specimen.cut).map(({ fraction }) => fraction.toFixed(2)).join(' ') || '0.00'}`, 15, 26);
  ctx.fillText(`Load ${(pose?.load ?? 0).toFixed(2)} ${pose?.catch ?? ''}`, 15, 42);
  for (const sample of seam) {
    ctx.fillStyle = '#8ee6f2';
    ctx.fillRect(sample.x, sample.y, 1.5, 1.5);
  }
  for (const [index, base] of anchors.entries()) {
    const { state, wetness } = specimen.attachments[index];
    ctx.fillStyle = state === 'attached' ? `rgba(112,197,225,${0.3 + wetness * 0.7})` : '#eef585';
    ctx.fillRect(base.x - 2, base.y - 2, 4, 4);
  }
  const handle = peelHandle(specimen);
  if (!handle) return;
  const region = new Path2D();
  region.arc(handle.x, handle.y, TUNING.gripRadius, 0, Math.PI * 2);
  line(ctx, region, '#fff4d9a9', 0.8);
}

export function createRenderer(canvas, { debug = false, reducedMotion = false, onArtReady = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  const tray = createTrayLayer();
  const anatomy = document.createElement('canvas');
  anatomy.width = tray.width;
  anatomy.height = tray.height;
  const tissueCtx = anatomy.getContext('2d');
  tissueCtx.scale(2, 2);
  tissueCtx.lineCap = 'round';
  tissueCtx.lineJoin = 'round';
  const husks = new Map();
  let lobes = createLobeLayer();
  const tissue = loadIllustration('carrom-tissue', () => {
    lobes = createLobeLayer(tissue);
    onArtReady();
  });
  loadPearlIllustration(onArtReady);
  let grain = createMembraneGrain();
  const fibers = loadIllustration('membrane-fibers', () => {
    grain = createMembraneGrain(fibers);
    onArtReady();
  });
  const splash = createLiquidSplash(reducedMotion);
  let body;
  let shadow;
  let seed;
  let pose = null;
  let recoil = null;
  let release = null;

  function draw(specimen, harvest, gesture, time, tool, revealStart) {
    if (!body || seed !== specimen.seed) {
      seed = specimen.seed;
      const appearance = nodeFor(seed).shell;
      if (!husks.has(appearance.art)) {
        const image = loadIllustration(`husk-${appearance.art}`, () => {
          body = undefined;
          onArtReady();
        });
        husks.set(appearance.art, image);
      }
      body = createShellLayer(appearance, husks.get(appearance.art));
      shadow = createShellShadow(body);
    }
    const pull = gesture?.pull;
    const handle = peelHandle(specimen);
    const finished = exposed(specimen);
    const { seam, anchors } = layoutFor(specimen);

    if (finished || gesture?.finished) {
      pose = null;
      recoil = null;
    } else if (pull) {
      pose = pull;
      recoil = null;
    } else if (pose && handle && !reducedMotion) {
      recoil ??= { start: time, pose };
      const elapsed = time - recoil.start;
      const remaining = Math.exp(-elapsed / 59);
      const spring = Math.cos(elapsed / 46) * remaining;
      pose = elapsed < 260 ? {
        target: between(handle, recoil.pose.target, spring),
        anchor: between(anchors[peelFront(specimen)], recoil.pose.anchor, remaining),
        load: recoil.pose.load * remaining,
        catch: elapsed < 68 ? recoil.pose.catch : null,
        pinned: recoil.pose.pinned,
      } : null;
    } else {
      pose = null;
      recoil = null;
    }

    ctx.setTransform(canvas.width / BOARD.width, 0, 0, canvas.height / BOARD.height, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.drawImage(tray, 0, 0, BOARD.width, BOARD.height);
    const failure = harvest.rupture ? rupturePose(harvest, time, reducedMotion) : null;
    const revealing = revealStart !== null;
    if (!failure && !revealing && (harvest.stage === 'pearl' || harvest.stage === 'stored')) {
      drawPearlBench(ctx, harvest, gesture);
      return splash.draw(ctx, time);
    }
    const travel = revealing ? clamp((time - revealStart - 410) / (PEARL_REVEAL_DURATION - 410)) : 0;
    const transfer = travel * travel * (3 - 2 * travel);
    const workingBlisters = harvest.stage === 'blisters' || failure || revealing;
    ctx.save();
    ctx.globalAlpha = 1 - transfer;
    ctx.save();
    if (pose && !pose.pinned && !reducedMotion) {
      ctx.translate(clamp(pose.target.x - pose.anchor.x, -100, 100) * pose.load * 0.027,
        clamp(pose.target.y - pose.anchor.y, -100, 100) * pose.load * 0.027);
    }
    // Keep widening incision lips inside the illustrated silhouette. A free flap
    // and a lifted blister are drawn separately so they can cross the rim.
    tissueCtx.clearRect(0, 0, BOARD.width, BOARD.height);
    tissueCtx.drawImage(body, 0, 0, BOARD.width, BOARD.height);
    tissueCtx.save();
    tissueCtx.globalCompositeOperation = 'source-atop';
    const ranges = drawSeam(tissueCtx, specimen, lobes);
    let pulsing = false;
    drawOpening(tissueCtx, specimen, ranges, pose, gesture, grain, workingBlisters
      ? () => { pulsing = drawBlisters(tissueCtx, harvest, gesture, time, reducedMotion, debug, failure, transfer); }
      : null);
    if (!workingBlisters) drawContact(tissueCtx, gesture, seam);
    tissueCtx.restore();
    ctx.drawImage(shadow, 0, 0, BOARD.width, BOARD.height);
    ctx.drawImage(anatomy, 0, 0, BOARD.width, BOARD.height);
    if (!finished && ranges.length) drawFlap(ctx, specimen, ranges, pose, fibers);
    ctx.restore();
    if (workingBlisters) drawLiftedBlisters(ctx, harvest, gesture, failure?.frozenAt ?? time, reducedMotion);
    ctx.restore();
    if (transfer) drawPearlBench(ctx, harvest, null, transfer);
    if (failure) drawRuptureGas(ctx, harvest.pocket, failure);
    if (tool === 'stone') drawStone(ctx, gesture);
    if (release) {
      release.start ??= time;
      const progress = clamp((time - release.start) / 240);
      if (progress < 1) drawDetachedFlap(ctx, release, progress);
      else release = null;
    }
    const splashing = splash.draw(ctx, time);
    if (debug) drawDebug(ctx, specimen, pose);
    return revealing || pulsing || splashing || Boolean(release || (pose && !pull));
  }

  return {
    draw,
    splash: splash.add,
    detach(pull, torn = false) {
      pose = null;
      recoil = null;
      if (!reducedMotion) release = { tip: pull.target, direction: pull.direction, torn, start: null };
    },
    clearMotion() {
      pose = null;
      recoil = null;
      release = null;
      splash.clear();
    },
  };
}
