/**
 * Writes each map's terrain atlas ground, src/lib/ground/data/<map>.ts, from the generator in
 * src/lib/ground/generator: the real geography carried onto the board once, ahead of time, so the
 * board only draws paths. A spec runs the generator again and fails if a file differs.
 *
 * Prerequisite: the logic package is built. Run from the UI package:
 *     pnpm run generate:ground
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const load = async (path) =>
    (
        await runnerImport(path, {
            root,
            configFile: false,
            logLevel: 'error',
            resolve: { alias: { $lib: fileURLToPath(new URL('../src/lib', import.meta.url)) } }
        })
    ).module

const { MAP_IDS } = await import('@tabletop/ride-the-rails')
const { generateGround, groundModule, GROUND_FILES } = await load(
    './src/lib/ground/generator/generateGround.ts'
)

for (const mapId of MAP_IDS) {
    const started = performance.now()
    const { data, fit } = generateGround(mapId)
    const source = groundModule(data)
    writeFileSync(new URL(`../${GROUND_FILES[mapId]}`, import.meta.url), source)
    console.log(
        `${mapId}: fit rms ${fit.rms.toFixed(1)}, ${Object.keys(data.terrain).length} hexes coloured,` +
            ` names ${data.names.map((name) => name.text).join(', ')};` +
            ` ${(source.length / 1024).toFixed(1)} KB in ${Math.round(performance.now() - started)} ms`
    )
}
