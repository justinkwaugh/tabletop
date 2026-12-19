import { EMPLOYEES, EmployeeType, type EmployeeDefinition } from '../components/employees.js'
import { assert } from '@tabletop/common'
import { TileSet, mapTilesOf } from '../components/map.js'
import { Module } from '../components/modules.js'
import { RESERVE_CARDS, RESERVE_PRICES, limitedCopies } from '../components/setup.js'
import { Scenario, uses, type Rules } from './gameConfig.js'

// The modules that each come with another luxuries manager; one is added however many are used.
const LUXURY_MODULES: readonly Module[] = [
    Module.Coffee,
    Module.Kimchi,
    Module.Sushi,
    Module.Noodles
]

export function cardsInPlay(rules: Rules, playerCount: number): EmployeeDefinition[] {
    return EMPLOYEES.filter(
        (card) =>
            (card.module === undefined || uses(rules, card.module)) &&
            (card.fromPlayers === undefined || playerCount >= card.fromPlayers)
    )
}

function copiesOf(card: EmployeeDefinition, rules: Rules, playerCount: number): number {
    if (card.unique) return 1
    if (!card.limited) return card.copies
    const extra =
        card.type === EmployeeType.LuxuriesManager &&
        LUXURY_MODULES.some((module) => uses(rules, module))
            ? 1
            : 0
    return limitedCopies(playerCount) + extra
}

export function startingStock(rules: Rules, playerCount: number): Record<string, number> {
    return Object.fromEntries(
        cardsInPlay(rules, playerCount).map((card) => [
            card.type,
            copiesOf(card, rules, playerCount)
        ])
    )
}

// The numbers of the reserve cards a player chooses between.
export function reserveChoices(rules: Rules): number[] {
    return uses(rules, Module.ReservePrices)
        ? [...RESERVE_PRICES]
        : RESERVE_CARDS.map((card) => card.amount)
}

const PLAYERS_NEEDING_NEW_TILES = 5
const PLAYERS_NEEDING_EVERY_TILE = 6

// Six players need the new districts for their map, and five or six need them for a lobbyist's
// extra tile; the tile with the two parks is only for games with lobbyists, and for the upmarket
// area, which is played around it.
export function tileSetsFor(rules: Rules, playerCount: number): TileSet[] {
    const lobbyists = uses(rules, Module.Lobbyists)
    const newDistricts =
        uses(rules, Module.NewDistricts) ||
        playerCount >= PLAYERS_NEEDING_EVERY_TILE ||
        (lobbyists && playerCount >= PLAYERS_NEEDING_NEW_TILES)
    const parks = (newDistricts && lobbyists) || rules.scenario === Scenario.UpmarketArea
    return [
        TileSet.Base,
        ...(newDistricts ? [TileSet.NewDistricts] : []),
        ...(parks ? [TileSet.Parks] : [])
    ]
}

// The tiles a scenario wants in the city, as groups of which one tile is enough: an apartment
// building for the Korean city and the two parks for the upmarket area.
export function tilesWantedInCity(rules: Rules): number[][] {
    if (rules.scenario === Scenario.KoreanCity) {
        return [
            mapTilesOf([TileSet.NewDistricts])
                .filter((tile) => tile.houses.some((house) => house.apartment))
                .map((tile) => tile.id)
        ]
    }
    if (rules.scenario === Scenario.UpmarketArea) {
        return [mapTilesOf([TileSet.Parks]).map((tile) => tile.id)]
    }
    return []
}

// The shuffled tiles with one of every wanted group among the first citySize, which make up the
// city: a group the shuffle left out changes places with a tile dealt at random.
export function withTilesInCity(
    shuffled: readonly number[],
    citySize: number,
    wanted: readonly (readonly number[])[],
    randInt: (below: number) => number
): number[] {
    const tiles = [...shuffled]
    const kept = new Set<number>()
    for (const group of wanted) {
        let at = tiles.findIndex((id) => group.includes(id))
        assert(at >= 0, 'A tile wanted in the city is not among the tiles in play')
        if (at >= citySize) {
            const free = Array.from({ length: citySize }, (_, index) => index).filter(
                (index) => !kept.has(index)
            )
            const to = free[randInt(free.length)]
            ;[tiles[at], tiles[to]] = [tiles[to], tiles[at]]
            at = to
        }
        kept.add(at)
    }
    return tiles
}
