import {
    ARTWORK_POINTS,
    IRRIGATION_BRICK,
    LATER_RESEARCH_COST,
    MODULE_NAMES,
    Module,
    POWER_LINE_COST,
    SMALLEST_SHOW,
    STONES_FOR_MARBLE,
    STRENGTHEN_COST,
    Terrain,
    type HydratedRoadsAndBoatsGameState
} from '@tabletop/roads-and-boats'
import { goodsWords } from '$lib/words/goodWords.js'

export type ExtraRules = { readonly name: string; readonly rules: readonly string[] }

const MODULE_RULES: Record<Module, readonly string[]> = {
    [Module.Electricity]: [
        'A power plant can burn boards or trunks, 1 a turn. Every producer that its power lines reach then makes twice as much.',
        `A power line costs ${goodsWords(POWER_LINE_COST)} and joins two tiles. It can cross the sea, but not a desert.`
    ],
    [Module.Management]: [
        'A business school trains 1 manager a turn for 1 gold. There is one school for each kind of land.',
        'From the next turn on, a manager on your transporter can work on its tile. The factories there can then make twice as much that turn.'
    ],
    [Module.Art]: [
        `Each work of art on your transporters is worth ${ARTWORK_POINTS} points at the end, and ${ARTWORK_POINTS} more for every exhibition of yours that counted.`,
        `Bring an exhibition caravan to another player’s home. The exhibition counts if it has at least ${SMALLEST_SHOW} works and more than every one before it there, but only once for you at each home. The caravan and its works are gone afterward.`,
        'The frame beside a home shows how many works the next exhibition there needs, and the colors of the players who have shown there.',
        `A quarry makes marble in place of stone while ${STONES_FOR_MARBLE} stone and no marble are on its tile.`,
        'A pearl fishery keeps nothing: a boat with room for the pearl must be there.'
    ],
    [Module.Trade]: [
        'Before bricks are laid, players with a transporter at home can trade the goods at their homes.'
    ],
    [Module.FundamentalResearch]: [
        `Once you have done fundamental research, every other subject costs you ${goodsWords(LATER_RESEARCH_COST)}.`
    ],
    [Module.Planes]: [
        'A plane flies once a turn. In the air it can go from tile to tile and drop goods on any land.',
        'It can load only on the ground, before it takes off or after it has landed.',
        'Geese on its tile can fly along. They join only when it takes off.',
        'It lands at an airport, or on a tile with no building and no geese. It can land at sea.',
        'A plane with no goods can taxi one step instead, over a road or from sea to sea.'
    ],
    [Module.Bombs]: [
        'With a bomb you can destroy a building on a tile where you could build.',
        `For ${goodsWords(STRENGTHEN_COST)} you can strengthen a building, and then no bomb can destroy it.`
    ],
    [Module.Jumpstart]: [
        'Players bid points for their starting goods and their place in the order of play. What you bid is taken off your points at the end.'
    ]
}

export function rulesInPlay(state: HydratedRoadsAndBoatsGameState): ExtraRules[] {
    const terrains = new Set(state.tiles.map(({ terrain }) => terrain))
    const turnsInto = state.scenario?.irrigation?.into
    return [
        ...state.modules.map((module) => ({
            name: MODULE_NAMES[module],
            rules: MODULE_RULES[module]
        })),
        ...(terrains.has(Terrain.Polder)
            ? [
                  {
                      name: 'Polders',
                      rules: [
                          'A polder is sea while the last brick of the wonder is in a blue row, and land while it is in a green one.'
                      ]
                  }
              ]
            : []),
        ...(terrains.has(Terrain.City)
            ? [
                  {
                      name: 'River cities',
                      rules: [
                          'A city has room for two buildings. A moat lies around it, so a road into it needs a bridge.'
                      ]
                  }
              ]
            : []),
        ...(state.rails.length > 0
            ? [
                  {
                      name: 'Trains',
                      rules: [
                          'A transporter that can reach the railway can take the train to any other tile on it, in place of its move.',
                          'The fare is 1 good of any kind that was there before the movement phase.'
                      ]
                  }
              ]
            : []),
        ...(turnsInto?.[Terrain.Sea]
            ? [
                  {
                      name: 'The sea dries up',
                      rules: [
                          `When brick ${IRRIGATION_BRICK} is laid, nearly all of the sea becomes desert. Boats left on dry land can be kept or given up.`
                      ]
                  }
              ]
            : []),
        ...(turnsInto?.[Terrain.Pasture]
            ? [
                  {
                      name: 'The land sinks',
                      rules: [
                          `When brick ${IRRIGATION_BRICK} is laid, the old pastures become sea. Each player saves what they can, and the rest is lost.`
                      ]
                  }
              ]
            : [])
    ]
}
