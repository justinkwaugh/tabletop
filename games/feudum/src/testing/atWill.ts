import { assert, assertExists } from '@tabletop/common'
import type { ActionCardKind } from '../data/cards.js'
import { Goods } from '../data/components.js'
import type { TileId } from '../data/regionTiles.js'
import { RegionIds } from '../data/regionTiles.js'
import { Mandates, type MandateAlternativeId, type WritId } from '../data/writs.js'
import { DiscardAnyTime } from '../actions/discardWrit.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { moveConcealedSeal } from '../model/seals.js'
import { collectTopTile } from '../model/regionStacks.js'
import { drawWritsToKeep, queueFollowUp } from '../model/followUps.js'
import { Battlefield, holdWrit } from './combat.js'
import { endCardTurn, type Table, tableAtHandSelection, tableAtPlayingCards } from './table.js'

/** R-4.4-H5 The fields every `DiscardWrit` carries. */
export const AnyTime = DiscardAnyTime

export const Weapon: WritId = 'writ.mandate.1'
export const VesselMandate: WritId = 'writ.mandate.2'
export const ShillingMandate: WritId = 'writ.mandate.5'
export const FarmerMandate: WritId = 'writ.mandate.6'
export const KnightMandate: WritId = 'writ.mandate.8'
export const Charter: WritId = 'writ.charter.monster-defeat'
export const Charters: readonly WritId[] = [
    Charter,
    'writ.charter.sulfur-barrel',
    'writ.charter.eastern-kingdom',
    'writ.charter.western-kingdom'
]

/** R-4.4.2 A turn-in mandate's printed alternative, first or second. */
export function alternativeOf(writId: WritId, printed: 1 | 2): MandateAlternativeId {
    const mandate = Mandates.find(({ id }) => id === writId)
    assert(mandate?.kind === 'turn-in', `${writId} prints no alternatives`)
    return mandate.alternatives[printed - 1].id
}

export function returnAllGoods(state: HydratedFeudumGameState, playerId: string): void {
    const { goods } = state.getPlayerState(playerId)
    for (const good of Goods) {
        state.supply.haversack[good] += goods[good]
        goods[good] = 0
    }
}

export function giveTile(state: HydratedFeudumGameState, playerId: string): TileId {
    const region = RegionIds.find((id) => state.regionStacks[id].length > 0)
    assertExists(region, 'R-4.3.1 A stack has a tile')
    return collectTopTile(state, playerId, region).tile.id
}

/** R-4.4.3 The seat holds this charter sealed, a pile seal on it, as final scoring leaves it. */
export function holdSealedCharter(
    state: HydratedFeudumGameState,
    playerId: string,
    writId: WritId
): void {
    holdWrit(state, playerId, writId)
    const player = state.getPlayerState(playerId)
    const writs = player.requireWrits()
    writs.splice(writs.indexOf(writId), 1)
    player.requireSealedCharters().push(writId)
    moveConcealedSeal(state, { kind: 'pile' }, { kind: 'charter', playerId })
}

/** R-4.4-H1 The four at-will windows, and the state each stays in. */
export type WindowName = 'before a card' | 'hand selection' | 'nourishing' | 'writ limit'

export const WindowStates: Readonly<Record<WindowName, MachineState>> = {
    'before a card': MachineState.PlayingCards,
    'hand selection': MachineState.SelectingHands,
    nourishing: MachineState.Nourishing,
    'writ limit': MachineState.DiscardingWrits
}

const Hand: ActionCardKind[] = ['move', 'tax', 'guild']

/** R-4.4-H1 A table in this window, with the seat it asks; `edit` runs before the handler asks. */
export function tableInWindow(
    name: WindowName,
    edit: (state: HydratedFeudumGameState, playerId: string) => void = () => {}
): { table: Table; playerId: string } {
    const table =
        name === 'hand selection'
            ? tableAtHandSelection()
            : tableAtPlayingCards(() => ({ cards: Hand }))
    const playerId = table.asked
    table.moveTo((state) => {
        edit(state, playerId)
        if (name === 'nourishing') {
            endCardTurn(state)
            state.flow.nourish = { pending: [...state.turnManager.turnOrder] }
        }
        return WindowStates[name]
    })
    return { table, playerId }
}

/** R-4.4-H1 The turn seat's moments between its card and the card's end. */
export type MidCardName =
    'keeping a draw' | 'placing a disc' | 'inspecting a harvest' | 'committing an attack'

export const MidCardStates: Readonly<Record<MidCardName, MachineState>> = {
    'keeping a draw': MachineState.KeepingWrits,
    'placing a disc': MachineState.PlacingDisc,
    'inspecting a harvest': MachineState.InspectingHarvest,
    'committing an attack': MachineState.CommittingAttack
}

/** R-4.4-H1 A table with the turn seat part-way through its card; `edit` runs first. */
export function tableMidCard(
    name: MidCardName,
    edit: (state: HydratedFeudumGameState, playerId: string) => void = () => {}
): { table: Table; playerId: string } {
    const { table, playerId } = tableInWindow('before a card', edit)
    table.moveTo((state) => {
        switch (name) {
            case 'keeping a draw':
                drawWritsToKeep(state, { draw: 2, keep: 1 }, 'pull')
                break
            case 'placing a disc':
                // R-3.7.5 The first placement: a later step is taken unasked (R-3.7-H1).
                queueFollowUp(state, { kind: 'voyage' })
                break
            case 'inspecting a harvest':
                state.supply.haversack.iron -= 1
                state.flow.harvest = {
                    spaceId: Battlefield,
                    drawn: { saltpeter: 0, sulfur: 0, iron: 1, wood: 0, food: 0 },
                    favours: 1
                }
                queueFollowUp(state, { kind: 'inspect-harvest' })
                break
            case 'committing an attack': {
                const defenderId = state.turnManager.turnOrder.find((seat) => seat !== playerId)
                assertExists(defenderId, 'The table seats another player')
                state.flow.combat = {
                    defenderId,
                    spaceId: Battlefield,
                    target: { kind: 'feudum' },
                    defendFlipped: false
                }
                break
            }
        }
        return MidCardStates[name]
    })
    return { table, playerId }
}
