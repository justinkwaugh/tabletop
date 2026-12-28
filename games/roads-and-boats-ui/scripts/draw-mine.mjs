// Draws the mine as a building like those of the other producers: a derrick on a pale disc, in the
// color of the wooden mines of the printed game. Run it after changing the drawing:
//   node scripts/draw-mine.mjs
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const MINE = fileURLToPath(new URL('../src/lib/images/buildings/mine.webp', import.meta.url))
const SIZE = 224

const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 112 112">
    <path d="M0 0H112V112H0Z" fill="#d79a78"/>
    <circle cx="56" cy="56" r="50" fill="#fbeedd"/>
    <g fill="none" stroke="#1d1713" stroke-width="7.5" stroke-linejoin="round">
        <path d="M45 17 26 95M67 17 86 95M42 17H70M40 41 66 24M72 41 46 24M37 43H75M37 46 82 90M75 46 30 90"/>
        <path d="M56 18V73" stroke-width="4"/>
    </g>
    <path d="M48 72H64L61 86H51Z" fill="#1d1713"/>
</svg>`

await sharp(Buffer.from(drawing)).webp({ quality: 86 }).toFile(MINE)
