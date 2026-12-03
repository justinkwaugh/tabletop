import { afterEach, describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { HydratedDelegateBuild, MachineState } from '@tabletop/prairie-railroads'
import {
    disposeSessions,
    hydrated,
    scriptedTableWhere,
    westernBuildTable
} from '$lib/testing/sessionHarness.js'
import { buildPrices, linkChips, linkName } from './build.js'

afterEach(() => disposeSessions())

// A railroad the turn player builds with on a personal card that may lay one segment, two, or
// make a Western Build, in a scripted game, which reaches the west edge.
const table = scriptedTableWhere(
    (state) =>
        state.machineState === MachineState.ConstructingTrack &&
        state.isReadyToBuild() &&
        state.cardInPlay?.drawn === false &&
        !HydratedDelegateBuild.canDelegate(state, state.turnPlayerId()) &&
        state
            .builderRailroads(state.turnPlayerId(), false)
            .some(
                (railroadId) =>
                    state.doubleBuilds(railroadId).length > 0 &&
                    state.westernBuildOptions(railroadId).length > 0
            )
)
const state = hydrated(table)
const railroadId = state
    .builderRailroads(state.turnPlayerId(), false)
    .find(
        (option) =>
            state.doubleBuilds(option).length > 0 && state.westernBuildOptions(option).length > 0
    )
assertExists(railroadId, 'Some railroad may lay two segments or make a Western Build')

describe('the build price chips', () => {
    it('price one segment $5, two $15 and a Western Build when the railroad may make each', () => {
        expect(buildPrices(state, railroadId, false)).toEqual([
            { label: '1 segment', cost: 5 },
            { label: '2 segments', cost: 15 },
            { label: 'Western Build', cost: 15 + 5 * state.westernBuilds.length }
        ])
    })

    it('price a single segment only for a drawn Construct Track', () => {
        expect(buildPrices(state, railroadId, true)).toEqual([{ label: '1 segment', cost: 5 }])
    })

    // The scripted game that reaches the west edge takes a few seconds to find under load.
    it(
        'price a Western Build $5 dearer for each one already on the board',
        { timeout: 30_000 },
        () => {
            const position = hydrated(westernBuildTable())
            const choice = position.westernBuildChoices(position.turnPlayerId())[0]
            const otherBox = position.map.westernBuildBoxes.find((box) => box.id !== choice.boxId)
            const otherRailroad = position.railroads.find(
                (railroad) =>
                    railroad.id !== choice.railroadId &&
                    !position.westernBuilds.some((built) => built.railroadId === railroad.id)
            )
            assertExists(otherBox, 'The map has a second Western Build box')
            assertExists(otherRailroad, 'Another railroad has no Western Build')
            position.westernBuilds = position.westernBuilds.filter(
                (built) => built.boxId !== otherBox.id
            )
            position.railroad(choice.railroadId).treasury = 100
            const westernPrice = () =>
                buildPrices(position, choice.railroadId, false).find(
                    (price) => price.label === 'Western Build'
                )?.cost
            const built = position.westernBuilds.length
            expect(westernPrice()).toBe(15 + 5 * built)
            position.westernBuilds.push({ boxId: otherBox.id, railroadId: otherRailroad.id })
            expect(westernPrice()).toBe(15 + 5 * (built + 1))
        }
    )
})

describe('the income chips', () => {
    it('show what each lit segment would add to the railroad’s income', () => {
        const singles = state.singleBuilds(railroadId)
        const chips = linkChips(state, singles)
        expect(chips.map((chip) => chip.linkId)).toEqual(singles)
        for (const chip of chips) {
            const [a, b] = state.map.link(chip.linkId).ends
            expect(chip.gain).toBe(state.cityIncome(a) + state.cityIncome(b))
        }
    })
})

describe('a segment’s name', () => {
    it('joins its two cities’ names with a dash', () => {
        const trackLink = state.map.links[0]
        const [a, b] = trackLink.ends
        expect(linkName(state.map, trackLink.id)).toBe(
            `${state.map.city(a).name}–${state.map.city(b).name}`
        )
    })
})
