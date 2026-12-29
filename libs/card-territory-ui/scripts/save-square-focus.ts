// The dev server's end of the /crop page: a POST to /__square-focus with the square tiles' zoom and
// each card's cut rewrites board/squareFocus.ts. Served in development only.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as prettier from 'prettier'
import type { Plugin } from 'vite'
import { isRecord } from './isRecord.js'

const target = fileURLToPath(new URL('../src/lib/board/squareFocus.ts', import.meta.url))
const CARDS = 78
const GROUPS = [
    { title: 'Major arcana, 0 to XXI', count: 22 },
    { title: 'Cups, ace to king', count: 14 },
    { title: 'Discs, ace to king', count: 14 },
    { title: 'Swords, ace to king', count: 14 },
    { title: 'Rods, ace to king', count: 14 }
]

type Cut = { zoom: number; focus: number[]; across: number[] }

function isCut(value: unknown): value is Cut {
    if (!isRecord(value)) return false
    const { zoom, focus, across } = value
    const numbers = (list: unknown) =>
        Array.isArray(list) &&
        list.length === CARDS &&
        list.every((n) => typeof n === 'number' && Number.isFinite(n))
    return typeof zoom === 'number' && zoom >= 1 && zoom <= 3 && numbers(focus) && numbers(across)
}

const round = (value: number) => String(Math.round(value * 1000) / 1000)

function grouped(values: readonly number[]): string {
    let start = 0
    return GROUPS.map(({ title, count }) => {
        const line = values
            .slice(start, start + count)
            .map(round)
            .join(', ')
        start += count
        return `    // ${title}\n    ${line}`
    }).join(',\n')
}

function source({ zoom, focus, across }: Cut): string {
    return `// Where each card's square tile is cut from its art (board drawn with square tiles), set by eye
// on the library's /crop page, which writes this file.
// How far the art is blown up, the same for every card: at 1 the inside of its black frame
// (board/squareCut.ts) is as wide as the tile.
export const SQUARE_ZOOM = ${round(zoom)}
// The tile's centre, as a fraction of the art's height from its top, by card id: a lower number
// shows more of the top.
export const SQUARE_FOCUS: readonly number[] = [
${grouped(focus)}
]
// The tile's centre, as a fraction of the art's width from its left, by card id.
export const SQUARE_ACROSS: readonly number[] = [
${grouped(across)}
]
`
}

export function saveSquareFocus(): Plugin {
    return {
        name: 'card-territory-save-square-focus',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use('/__square-focus', (request, response) => {
                if (request.method !== 'POST') {
                    response.statusCode = 405
                    response.end()
                    return
                }
                let body = ''
                request.on('data', (chunk) => (body += chunk))
                request.on('end', async () => {
                    try {
                        const cut: unknown = JSON.parse(body)
                        if (!isCut(cut)) throw Error('Expected a zoom and 78 cuts across and down')
                        const options = (await prettier.resolveConfig(target)) ?? {}
                        const text = await prettier.format(source(cut), {
                            ...options,
                            filepath: target
                        })
                        writeFileSync(target, text)
                        response.end('saved')
                    } catch (error) {
                        response.statusCode = 400
                        response.end(String(error))
                    }
                })
            })
        }
    }
}
