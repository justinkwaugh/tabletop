import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { SpaceCentres } from './spaceCentres.js'
import { litVeil } from './litVeil.js'

const View = { x: 0, y: 0, width: 2500, height: 953 }
const Radius = 112

function outlines(path: string): Point[][] {
    return path
        .split('M')
        .slice(1)
        .map((part) => {
            const tokens = part.match(/[a-zA-Z]|-?[\d.]+(?:e-?\d+)?/g) ?? []
            let at = { x: Number(tokens[0]), y: Number(tokens[1]) }
            const points = [at]
            let index = 2
            const take = () => Number(tokens[index++])
            while (index < tokens.length) {
                const command = tokens[index++]
                if (command === 'h' || command === 'v') {
                    const by = take()
                    at = command === 'h' ? { x: at.x + by, y: at.y } : { x: at.x, y: at.y + by }
                    points.push(at)
                } else if (command === 'A' || command === 'a') {
                    const radius = take()
                    index += 2
                    const large = take() === 1
                    index += 1
                    const [x, y] = [take(), take()]
                    const to = command === 'A' ? { x, y } : { x: at.x + x, y: at.y + y }
                    const [dx, dy] = [(at.x - to.x) / 2, (at.y - to.y) / 2]
                    const off = Math.sqrt(Math.max(0, radius ** 2 / (dx ** 2 + dy ** 2) - 1))
                    const side = large ? -1 : 1
                    const centre = {
                        x: (at.x + to.x) / 2 + side * off * dy,
                        y: (at.y + to.y) / 2 - side * off * dx
                    }
                    const from = Math.atan2(at.y - centre.y, at.x - centre.x)
                    const turn =
                        (Math.atan2(to.y - centre.y, to.x - centre.x) - from + 4 * Math.PI) %
                        (2 * Math.PI)
                    for (let step = 1; step <= 90; step += 1) {
                        const angle = from + (turn * step) / 90
                        points.push({
                            x: centre.x + radius * Math.cos(angle),
                            y: centre.y + radius * Math.sin(angle)
                        })
                    }
                    at = to
                }
            }
            return points
        })
}

/** By the even-odd rule, as the veil is filled. */
function dark(shapes: readonly Point[][], { x, y }: Point): boolean {
    let crossings = 0
    for (const shape of shapes) {
        for (const [index, one] of shape.entries()) {
            const other = shape[(index + 1) % shape.length]
            if (
                one.y > y !== other.y > y &&
                x < ((other.x - one.x) * (y - one.y)) / (other.y - one.y) + one.x
            ) {
                crossings += 1
            }
        }
    }
    return crossings % 2 === 1
}

function expectLit(lit: readonly Point[]) {
    const shapes = outlines(litVeil(View, lit, Radius))
    const wrong: Point[] = []
    for (let x = 13.7; x < View.width; x += 17) {
        for (let y = 9.3; y < View.height; y += 17) {
            const nearest = Math.min(...lit.map((one) => Math.hypot(one.x - x, one.y - y)))
            if (Math.abs(nearest - Radius) > 1.5 && dark(shapes, { x, y }) !== nearest > Radius) {
                wrong.push({ x, y })
            }
        }
    }
    expect(wrong).toEqual([])
}

describe('Contract, The moment: the dark round the places lit', () => {
    it('one place, and two apart, are each a round hole', () => {
        expectLit([SpaceCentres['space.forest.1']])
        expectLit([SpaceCentres['space.forest.1'], SpaceCentres['space.forest.2']])
    })

    it('places whose holes overlap are one hole, bright where they do', () => {
        expectLit([SpaceCentres['space.sea.2'], SpaceCentres['space.island.3']])
        expectLit([
            SpaceCentres['space.badlands.3'],
            SpaceCentres['space.badlands.4'],
            SpaceCentres['space.badlands.5']
        ])
    })

    it('every place of the map lit, and holes round a dark middle, leave dark only what is out of reach', () => {
        expectLit(Object.values(SpaceCentres))
        expectLit(
            Array.from({ length: 6 }, (_, at) => ({
                x: 1000 + 200 * Math.cos((at * Math.PI) / 3),
                y: 450 + 200 * Math.sin((at * Math.PI) / 3)
            }))
        )
    })
})
