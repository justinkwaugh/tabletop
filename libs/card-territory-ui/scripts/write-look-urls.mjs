// Writes the files of the pyramids' looks in images/looks, by name: board/uprightLooks.generated.ts,
// which every title ships; board/blackLooks.generated.ts, only a title with black pyramids
// (src/lib/black.ts); and board/lyingLooks.generated.ts, only one whose pyramids lie down
// (src/lib/lying.ts). render-looks.mjs runs it.
//
// Each file is imported on its own: Vite and the published bundle's rollup both turn such an import
// into the file's URL, where a glob is Vite's alone and fails in the bundle.
import { readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'

const board = new URL('../src/lib/board/', import.meta.url)
const names = readdirSync(fileURLToPath(new URL('../images/looks/', board)))
    .map((file) => file.replace(/\.webp$/, ''))
    .toSorted()
const upright = (name) => name.endsWith('-up')

async function write(file, constant, looks) {
    const target = fileURLToPath(new URL(file, board))
    const variable = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
    const lines = [
        '// Written by scripts/write-look-urls.mjs: the file of each look, by name. Do not edit.',
        ...looks.map((name) => `import ${variable(name)} from '../images/looks/${name}.webp'`),
        '',
        `export const ${constant}: Readonly<Record<string, string>> = {`,
        looks.map((name) => `'${name}': ${variable(name)}`).join(',\n'),
        '}',
        ''
    ]
    const options = await prettier.resolveConfig(target)
    writeFileSync(target, await prettier.format(lines.join('\n'), { ...options, filepath: target }))
}

const black = (name) => name.includes('-black-')

await write(
    'uprightLooks.generated.ts',
    'UPRIGHT_LOOKS',
    names.filter((name) => upright(name) && !black(name))
)
await write(
    'blackLooks.generated.ts',
    'BLACK_LOOKS',
    names.filter((name) => upright(name) && black(name))
)
await write(
    'lyingLooks.generated.ts',
    'LYING_LOOKS',
    names.filter((name) => !upright(name))
)
