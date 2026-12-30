// @vitest-environment node
import { render } from 'svelte/server'
import { describe, expect, it, vi } from 'vitest'
import { GuildById, GuildIds, RoyalWrits } from '@tabletop/feudum'
import GuildAreas from '$lib/components/guilds/GuildAreas.svelte'
import { PlainChrome, type BoardChrome } from '$lib/model/boardChrome.js'
import { guildTarget } from '$lib/model/boardOffer.js'
import { readNameOf } from '$lib/model/readName.js'
import { rulesNoteOf } from '$lib/model/rulesText.js'
import type { EnlargedFace } from '$lib/model/tableLayers.svelte.js'
import GuildAreasOnTable from '$lib/testing/GuildAreasOnTable.svelte'
import { nameOf } from '$lib/testing/fakePaint.js'
import { stateAtCards } from '$lib/testing/sessionSteps.js'

const paint = {
    fill: '#336699',
    ink: 'var(--feudum-text)',
    edge: 'var(--feudum-map-ink)',
    owner: "Ana's"
}

const Faces: readonly EnlargedFace[] = [
    { kind: 'card', faceShown: true, card: 'conquer', paint, number: 3 },
    { kind: 'card', faceShown: false, paint },
    { kind: 'writ', faceShown: true, writId: RoyalWrits[0].id },
    { kind: 'tile', faceShown: true, epoch: 2, landscape: 'orchard' },
    { kind: 'bead', faceShown: true, beadValue: 4 }
]

describe('A read piece is named (contract: Card preview)', () => {
    it('R-3.5, R-4.4 a face by its card or its writ, a tile and a bead by their kind', () => {
        expect(Faces.map(readNameOf)).toEqual([
            "Ana's Conquer card",
            'The card',
            'Mandate',
            'The orchard tile',
            'The bead'
        ])
    })

    it("R-3.1, R-4.4.4 a back is a card, a writ or a tile and no more, whatever its owner's props hold", () => {
        const writId = RoyalWrits[0].id
        const backs: readonly EnlargedFace[] = [
            { kind: 'card', faceShown: false, card: 'conquer', paint, number: 3 },
            { kind: 'writ', faceShown: false, writId, sealed: true },
            { kind: 'tile', faceShown: false, epoch: 2, landscape: 'orchard' }
        ]
        expect(backs.map(readNameOf)).toEqual(['The card', 'The writ', 'The tile'])
        expect(backs.map(rulesNoteOf)).toEqual([undefined, undefined, undefined])
    })
})

describe('Reading a guild (contract: Reading a guild)', () => {
    const paintOf = () => paint

    it('R-1.3 on a table each guild board is one press that reads it, its beads within it; alone, a plain area', async () => {
        const state = await stateAtCards()
        const onTable = render(GuildAreasOnTable, {
            props: { state, paintOf, colourPaintOf: paintOf }
        }).body
        for (const guild of GuildIds) {
            expect(onTable).toContain(`aria-label="Read the ${GuildById[guild].name} guild"`)
            expect(onTable).toContain(`data-guild-board="${guild}"`)
        }
        expect(onTable).not.toContain('data-enlarge=')
        expect(onTable).not.toContain('data-guild-lens')
        const alone = render(GuildAreas, {
            props: { state, paintOf, colourPaintOf: paintOf, nameOf }
        }).body
        expect(alone).not.toContain('Read the')
    })

    it('R-4.6 a guild lit for a pick is picked by the press, a ⌕ in its corner reads it; a press on a dimmed one reads it', async () => {
        const state = await stateAtCards()
        const chrome: BoardChrome = {
            ...PlainChrome,
            offer: { targets: new Map([[guildTarget('monk'), { role: 'lit' }]]), dimsRest: true },
            press: vi.fn()
        }
        const markup = render(GuildAreasOnTable, {
            props: { state, paintOf, colourPaintOf: paintOf, chrome }
        }).body
        expect(markup).toContain('data-guild-lens="monk"')
        expect(markup).not.toContain('data-guild-lens="farmer"')
        expect(markup.match(/aria-label="Read the Monk guild"/g)).toHaveLength(1)
        expect(markup).toMatch(/<g[^>]*aria-label="Read the Monk guild"[^>]*data-guild-lens="monk"/)
        expect(markup).toMatch(
            /<rect[^>]*aria-label="Read the Farmer guild"[^>]*data-guild-board="farmer"/
        )
        expect(markup).not.toContain('data-refuse-press')
    })
})
