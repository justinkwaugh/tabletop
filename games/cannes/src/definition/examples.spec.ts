import { describe, expect, it } from 'vitest'
import { Genre } from '../components/goods.js'
import { linkKey } from '../components/hexes.js'
import { BLACK, placingRods, producing } from '../testing/printedExamples.js'
import { ActionType } from './actions.js'
import { MachineState } from './states.js'

describe('the rulebook’s example of placing rods', () => {
    const { table, allowed } = placingRods()

    it('offers exactly the places the rulebook allows', () => {
        const places = table.hydrated.rodPlaces(BLACK).map(linkKey).toSorted()
        expect(places).toEqual(Object.values(allowed).flat().map(linkKey).toSorted())
    })

    it.each(Object.entries(allowed))('accepts a rod at every %s', (_, links) => {
        for (const link of links) {
            expect(table.accepts(ActionType.PlaceRod, { link })).toBe(true)
        }
    })

    it('uses the agent, whose tile has a rod, but not the reviewer', () => {
        const used = table.hydrated
            .network(BLACK)
            .lots()
            .map(({ tile }) => tile.id)
        expect(used).toContain('for-sale.1')
        expect(used).toContain('studio-action.1')
        expect(used).not.toContain('contract.1')
    })
})

describe('the rulebook’s example of production and scoring', () => {
    it('earns 30 million and leaves a beer and a chip', () => {
        const { table, cigarA, cigarB } = producing()
        const black = () => table.hydrated.getPlayerState(BLACK)

        table.act(ActionType.StartProducing)
        expect(black().schedule).toMatchObject({ people: 4, beer: 1, chip: 1, star: 1, girlie: 1 })

        table.act(ActionType.Make, { tileId: 'computer.1' })
        table.act(ActionType.Make, { tileId: 'script.1' })
        table.act(ActionType.Make, { tileId: 'studio-girlie.1' })
        expect(black().schedule).toMatchObject({ people: 4, beer: 0, star: 0, girlie: 2 })

        const movies = { action: 0, girlie: 2, sciFi: 0 }
        expect(table.accepts(ActionType.ReleaseMovies, { movies })).toBe(false)
        table.act(ActionType.PlaceCigar, { link: cigarB })
        expect(table.accepts(ActionType.ReleaseMovies, { movies })).toBe(true)

        table.act(ActionType.PlaceCigar, { link: cigarA })
        expect(black().schedule).toMatchObject({ people: 0, beer: 3, chip: 1 })

        table.act(ActionType.TreatReviewer, { genre: Genre.Girlie })
        table.act(ActionType.TreatReviewer, { genre: Genre.Girlie })
        expect(table.state.popularity.girlie).toBe(15)
        expect(table.accepts(ActionType.TreatReviewer, { genre: Genre.Girlie })).toBe(false)

        table.act(ActionType.ReleaseMovies, { movies })
        expect(black().score).toBe(30)
        expect(table.state.popularity.girlie).toBe(13)

        table.act(ActionType.EndTurn, { discards: {} })
        expect(black().schedule).toMatchObject({ people: 0, beer: 1, chip: 1, girlie: 0 })
        expect(table.actor).toBe('bob')
        expect(table.state.machineState).toBe(MachineState.LayingTiles)
        expect(table.hydrated.getPlayerState('bob').handCount).toBe(3)
    })
})
