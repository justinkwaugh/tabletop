import { Goods, sum, type GuildActionPreview, type HydratedFeudumGameState } from '@tabletop/feudum'
import { paymentTotal } from './benchOffer.js'
import { changedCopy } from './stateCopy.js'

export type PlateChanges = ReadonlyMap<string, number>

export const NoPlateChanges: PlateChanges = new Map()

/** R-4.5.2 The markers a seat keeps of these: one short of a marker ranks as it takes some. */
function markersKept(state: HydratedFeudumGameState, playerId: string, taken: number): number {
    const supplyIn = (table: HydratedFeudumGameState) =>
        table.getPlayerState(playerId).influenceSupply
    const after = changedCopy(state, (copy) => {
        copy.getPlayerState(playerId).influenceSupply += taken
        copy.recomputeRanks(playerId)
    })
    return supplyIn(after) - supplyIn(state)
}

/** R-4.6.2, R-4.6.3 `sulfurHeld` of its sulfurs are not bound for the supply (R-4.10.2). */
export function tradeOnPlate(
    state: HydratedFeudumGameState,
    playerId: string,
    { payment, details }: Pick<GuildActionPreview, 'payment' | 'details'>,
    sulfurHeld: number
): PlateChanges {
    const share = sum(
        (payment?.members ?? [])
            .filter((member) => member.playerId === playerId)
            .map(({ amount }) => amount)
    )
    const bought = details?.kind === 'merchant-trade' ? details.bought : []
    const changes: readonly (readonly [string, number])[] = [
        ...Goods.map((good) => {
            const all = bought.filter((one) => one.good === good).length
            return [`good:${good}`, all - (good === 'sulfur' ? sulfurHeld : 0)] as const
        }),
        ['shillings', share - (payment ? paymentTotal(payment) : 0)],
        [
            'markers',
            details?.kind === 'knight-trade' ? markersKept(state, playerId, details.kept) : 0
        ]
    ]
    return new Map(changes.filter(([, by]) => by !== 0))
}
