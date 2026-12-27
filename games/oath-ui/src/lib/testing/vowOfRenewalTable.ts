import { ActionSource, Color, createAction } from '@tabletop/common'
import {
    CURRENT_OATH_REVISION,
    MachineState,
    PlayerStatus,
    PowerTiming,
    Region,
    UseActionPower,
    allMapSlots,
    mapSlotsFor,
    powerIndexOf
} from '@tabletop/oath'
import { openTurn, testPlayer, testState } from '@tabletop/oath/testing'
import { played, tableOf, type PlayedTable } from './sessionHarness.js'

export const VOW_OF_RENEWAL = 'denizen.discord.vow-of-renewal'
export const DOWSING_STICKS = 'relic.dowsing-sticks'

/**
 * Vow of Renewal ("Whenever any player burns [favor], you take the [favor] instead") — Dana, on
 * turn at the Plains, which Dana rules, holds Dowsing Sticks and uses it, paying its cost: a secret placed on it and
 * 2 favor burned. The Vow is a faceup adviser on `holder`'s board: Dana's own (Dana takes the 2
 * favor back) or Rhys's (Rhys takes them). Ann is the Chancellor.
 */
export function vowOfRenewalTable(holder: 'Dana' | 'Rhys'): PlayedTable {
    const [plains, river] = mapSlotsFor(Region.Cradle)
    const vow = [{ cardId: VOW_OF_RENEWAL, faceUp: true }]
    const state = testState(
        [
            testPlayer({
                playerId: 'Dana',
                color: Color.Blue,
                siteId: plains,
                favor: 4,
                secrets: 3,
                supply: 6,
                warbandsOnBoard: { Dana: 3 },
                relicIds: [DOWSING_STICKS],
                advisers: holder === 'Dana' ? vow : []
            }),
            testPlayer({
                playerId: 'Rhys',
                color: Color.Red,
                siteId: river,
                favor: 3,
                secrets: 2,
                warbandsOnBoard: { Rhys: 3 },
                advisers: holder === 'Rhys' ? vow : []
            }),
            testPlayer({
                playerId: 'Ann',
                color: Color.Purple,
                status: PlayerStatus.Chancellor,
                siteId: river,
                favor: 2,
                secrets: 1
            })
        ],
        {
            machineState: MachineState.ActPhase,
            chancellorPlayerId: 'Ann',
            // Dana already leads the Oath, so the History holds only the power's row.
            oathkeeperPlayerId: 'Dana',
            oathRevision: CURRENT_OATH_REVISION,
            map: allMapSlots(),
            siteCards: { [plains]: 'site.plains', [river]: 'site.river' },
            denizensBySite: { [plains]: [], [river]: [] },
            warbandsBySite: { [plains]: { Dana: 1 } }
        }
    )
    state.requireVault().relicDeck = ['relic.cup-of-plenty']
    openTurn(state, 'Dana')
    state.activePlayerIds = ['Dana']
    const table = tableOf(state)
    return played(table, [
        createAction(UseActionPower, {
            gameId: table.state.gameId,
            source: ActionSource.User,
            playerId: 'Dana',
            cardId: DOWSING_STICKS,
            powerIndex: powerIndexOf(DOWSING_STICKS, PowerTiming.Action)
        })
    ])
}
