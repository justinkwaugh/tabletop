import { describe, expect, it } from 'vitest'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { edgesOverAsked, edgesWithMore, EdgeShade } from './tableEdges.js'

describe('Contract, Phone layout: the edges with more table past them', () => {
    const size = { width: 929, height: 417 }
    const right = TableArea.x + TableArea.width - size.width
    const foot = TableArea.y + TableArea.height - size.height
    const middle = { x: TableArea.x + 700, y: TableArea.y + 250 }

    it.each([
        ['the table’s middle', middle, ['left', 'right', 'top', 'bottom']],
        ['its top left corner', { x: TableArea.x, y: TableArea.y }, ['right', 'bottom']],
        ['its top right corner', { x: right, y: TableArea.y }, ['left', 'bottom']],
        ['its foot’s left corner', { x: TableArea.x, y: foot }, ['right', 'top']],
        ['its foot’s right corner', { x: right, y: foot }, ['left', 'top']],
        [
            'a hair short of its top',
            { x: middle.x, y: TableArea.y + 7 },
            ['left', 'right', 'bottom']
        ]
    ])('on %s', (_, corner, edges) => {
        expect(edgesWithMore({ ...corner, ...size })).toEqual(edges)
    })

    it('none with the whole table in view, its ends past the table’s', () => {
        expect(edgesWithMore({ ...TableArea })).toEqual([])
        expect(
            edgesWithMore({
                x: TableArea.x - 10,
                y: TableArea.y - 10,
                width: TableArea.width + 20,
                height: TableArea.height + 20
            })
        ).toEqual([])
    })
})

describe('Contract, Phone layout: the edges whose shade would lie over what the pick asks of', () => {
    const scale = 0.5
    const view = { x: 1000, y: 400, width: 800, height: 360, scale }
    const across = EdgeShade.across / scale
    const down = EdgeShade.down / scale
    const size = { width: 40, height: 40 }
    const middle = { x: 1400, y: 560 }

    it('is as deep as the shade is drawn', () => {
        expect(EdgeShade).toEqual({ across: 34, down: 24 })
    })

    it.each([
        ['left', { x: view.x + across - 1, y: middle.y }],
        ['right', { x: view.x + view.width - across - size.width + 1, y: middle.y }],
        ['top', { x: middle.x, y: view.y + down - 1 }],
        ['bottom', { x: middle.x, y: view.y + view.height - down - size.height + 1 }]
    ])('the %s, where a box reaches into its shade', (edge, corner) => {
        expect(edgesOverAsked(view, [{ ...corner, ...size }])).toEqual([edge])
    })

    it.each([
        ['left', { x: view.x + across, y: middle.y }],
        ['right', { x: view.x + view.width - across - size.width, y: middle.y }],
        ['top', { x: middle.x, y: view.y + down }],
        ['bottom', { x: middle.x, y: view.y + view.height - down - size.height }]
    ])('not the %s, where a box only comes up to its shade', (_, corner) => {
        expect(edgesOverAsked(view, [{ ...corner, ...size }])).toEqual([])
    })

    it.each([
        ['left', { x: view.x - 20, y: middle.y }],
        ['right', { x: view.x + view.width - 20, y: middle.y }],
        ['top', { x: middle.x, y: view.y - 20 }],
        ['bottom', { x: middle.x, y: view.y + view.height - 20 }]
    ])('the %s, where it cuts a box', (edge, corner) => {
        expect(edgesOverAsked(view, [{ ...corner, ...size }])).toEqual([edge])
    })

    it.each([
        ['left', { x: view.x - size.width, y: middle.y }],
        ['right', { x: view.x + view.width, y: middle.y }],
        ['top', { x: view.x + 10, y: view.y - size.height }],
        ['bottom', { x: view.x + 10, y: view.y + view.height }]
    ])('none, where a box stands wholly past the %s', (_, corner) => {
        expect(edgesOverAsked(view, [{ ...corner, ...size }])).toEqual([])
    })

    it('two at a corner, each once however many boxes stand there', () => {
        const corner = { x: view.x + 4, y: view.y + 4, ...size }
        expect(edgesOverAsked(view, [corner, { ...corner, x: corner.x + 8 }])).toEqual([
            'left',
            'top'
        ])
    })

    it('none with nothing asked', () => {
        expect(edgesOverAsked(view, [])).toEqual([])
    })
})
