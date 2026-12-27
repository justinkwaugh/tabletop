// Lists every picture in src/lib/images as an import, since the UI bundle does not resolve
// import.meta.glob. Run it after adding or removing a picture:
//   node scripts/list-art.mjs
import { readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { format, resolveConfig } from 'prettier'

const IMAGES = fileURLToPath(new URL('../src/lib/images/', import.meta.url))

function identifierOf(folder, name) {
    return `${folder}-${name}`.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
}

function namesIn(folder) {
    return readdirSync(IMAGES + folder)
        .filter((file) => file.endsWith('.webp'))
        .map((file) => file.slice(0, -'.webp'.length))
        .toSorted()
}

async function write(file, folders) {
    const listed = folders.map((folder) => ({ folder, names: namesIn(folder) }))
    const imports = listed.flatMap(({ folder, names }) =>
        names.map((name) => `import ${identifierOf(folder, name)} from './${folder}/${name}.webp'`)
    )
    const tables = listed.map(({ folder, names }) => {
        const entries = names.map((name) => `['${name}', ${identifierOf(folder, name)}]`)
        return `export const ${folder.toUpperCase()}: ReadonlyMap<string, string> = new Map([${entries}])`
    })
    const path = `${IMAGES}${file}`
    const text = [
        '// Written by scripts/list-art.mjs. Every picture is imported one by one because the UI bundle',
        '// does not resolve import.meta.glob.',
        ...imports,
        '',
        tables.join('\n\n')
    ].join('\n')
    writeFileSync(path, await format(text, { ...(await resolveConfig(path)), filepath: path }))
}

await write('artFiles.ts', ['hexes', 'grounds', 'buildings', 'goods', 'loose', 'research'])
// Apart from the rest, because the site loads this list with the title's entry.
await write('mapFiles.ts', ['maps'])
