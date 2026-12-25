// Draws the icon of the site as PNG for phones: npm run icons
// The shapes are those of client/public/favicon.svg, on its field of 64 by 64.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const FOLDER = join('client', 'public', 'icons');
const FIELD = 64;
const DARK = [0x0b, 0x0d, 0x0c];
const LAMP = [0xff, 0xb3, 0x47];
const BOLT = [
  [36, 6],
  [14, 36],
  [28, 36],
  [24, 58],
  [50, 26],
  [35, 26],
];
/** Every pixel is looked at in this many places each way, for smooth edges. */
const SAMPLES = 4;

function isInBolt(x, y) {
  let inside = false;
  BOLT.forEach(([ax, ay], index) => {
    const [bx, by] = BOLT[(index + 1) % BOLT.length];
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
  });
  return inside;
}

function isInSquare(x, y, corner) {
  const dx = Math.max(corner - x, x - (FIELD - corner), 0);
  const dy = Math.max(corner - y, y - (FIELD - corner), 0);
  return Math.hypot(dx, dy) <= corner;
}

/** `bolt` is how large the bolt is, and `corner` how round the square behind it is. */
function draw(size, { bolt, corner }) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  const middle = FIELD / 2;
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let square = 0;
      let lit = 0;
      for (let sample = 0; sample < SAMPLES ** 2; sample += 1) {
        const x = ((column + ((sample % SAMPLES) + 0.5) / SAMPLES) / size) * FIELD;
        const y = ((row + (Math.floor(sample / SAMPLES) + 0.5) / SAMPLES) / size) * FIELD;
        if (corner > 0 && !isInSquare(x, y, corner)) continue;
        square += 1;
        if (isInBolt(middle + (x - middle) / bolt, middle + (y - middle) / bolt)) lit += 1;
      }
      const share = square > 0 ? lit / square : 0;
      const at = row * (size * 4 + 1) + 1 + column * 4;
      DARK.forEach((dark, channel) => {
        pixels[at + channel] = Math.round(dark + (LAMP[channel] - dark) * share);
      });
      pixels[at + 3] = Math.round((square / SAMPLES ** 2) * 255);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, check]);
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const PICTURES = {
  'icon-192.png': [192, { bolt: 1, corner: 12 }],
  'icon-512.png': [512, { bolt: 1, corner: 12 }],
  // Android cuts this one into a shape of its own and only promises to keep the middle.
  'icon-maskable-512.png': [512, { bolt: 0.85, corner: 0 }],
};

mkdirSync(FOLDER, { recursive: true });
for (const [name, [size, look]] of Object.entries(PICTURES)) {
  const picture = png(size, draw(size, look));
  writeFileSync(join(FOLDER, name), picture);
  console.log(`${name}: ${(picture.length / 1024).toFixed(1)} KB`);
}
