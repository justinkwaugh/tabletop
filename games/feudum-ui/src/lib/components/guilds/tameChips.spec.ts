// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import type { ChipRoom } from '$lib/model/chipRoom.js'
import type { GrownTame } from '$lib/model/guildDraft.svelte.js'
import { everyAssetSupplied } from '$lib/testing/fakeArt.js'
import { guildSlot } from '$lib/utils/boardGeometry.js'
import TameChips from './TameChips.svelte'

// The boards are the printed ones here, whether or not their pictures are in the folder.
const folder = vi.hoisted(() => {
    const files: Record<string, string> = {}
    return { files }
})
vi.mock('$lib/art/suppliedFiles.js', () => ({
    get suppliedFiles() {
        return folder.files
    }
}))
folder.files = everyAssetSupplied()

const board = { x: 180, y: 10, width: 212, height: 300 }
const view = { x: 0, y: 0, width: 420, height: 330 }

const tameOf = (monster: 'behemoth' | 'sea-serpent'): GrownTame => ({
    monster,
    label: `Tame the ${monster}`,
    at: guildSlot(`guild.knight.monster.${monster}`),
    press: vi.fn(),
    decline: vi.fn()
})

function chipsIn(within: ChipRoom['within']): { x: number; y: number }[] {
    const html = render(TameChips, {
        props: {
            tames: [tameOf('behemoth'), tameOf('sea-serpent')],
            turn: -90,
            board: { box: board, unit: board.width / 354 },
            room: { clear: [], within, step: 4 },
            phone: true,
            sideways: true,
            press: (action: () => void) => action
        }
    }).body
    return [...html.matchAll(/translate\((\S+) (\S+)\)"[^>]*data-tame-chip/g)].map(([, x, y]) => ({
        x: Number(x),
        y: Number(y)
    }))
}

describe('R-4.6.3 Contract, Pick conventions: the Tame chips, held sideways', () => {
    it('stand beside the board where the view has the room, and in a line at its foot where it has not', () => {
        const beside = chipsIn([view])
        expect(beside).toHaveLength(2)
        expect(beside.every(({ x }) => x < 0)).toBe(true)
        const line = chipsIn([{ ...view, x: board.x - 20, width: 240 }])
        expect(line.every(({ x }) => x > 0)).toBe(true)
        expect(line[0].y).toBe(line[1].y)
    })

    it('stand beside it before the view is measured, as they do once it is', () => {
        expect(chipsIn([])).toEqual(chipsIn([view]))
    })
})
