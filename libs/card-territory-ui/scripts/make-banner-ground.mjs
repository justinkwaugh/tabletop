/**
 * Cuts the ground of the tarot art's name banner, a warm grey printed in a fine halftone, from an
 * empty stretch of a scan's banner (Death's, beyond its name), and mirrors it into a tile that
 * repeats without a seam: src/lib/images/banner-ground.webp, which CardDrawing lays under the
 * banner it draws on a square tile in place of the art's own.
 *
 * Prerequisites: ImageMagick 7 (`magick`), built with WebP, on the PATH.
 *
 * Run: node libs/card-territory-ui/scripts/make-banner-ground.mjs
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../src/lib/images/cards/major-13.webp', import.meta.url))
const target = fileURLToPath(new URL('../src/lib/images/banner-ground.webp', import.meta.url))
// Beyond the name and its stop, inside the banner's rules, in the art's 400 pixels across.
const CUT = '56x32+326+634'

execFileSync('magick', [
    source,
    '-crop',
    CUT,
    '+repage',
    '(',
    '+clone',
    '-flop',
    ')',
    '+append',
    '(',
    '+clone',
    '-flip',
    ')',
    '-append',
    '-quality',
    '90',
    target
])
console.log(`Wrote ${target}`)
