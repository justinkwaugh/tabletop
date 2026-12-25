import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'

/** The site's stylesheet, compiled as the site compiles it. */
export async function siteCss() {
    const file = fileURLToPath(new URL('../../src/app.css', import.meta.url))
    return (await postcss([tailwind()]).process(await readFile(file, 'utf8'), { from: file })).css
}
