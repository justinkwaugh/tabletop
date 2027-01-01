import type { GameAction } from '@tabletop/common'
import {
    type BarrelTieBreak,
    isBeginDawn,
    isScoreGame,
    LastEpoch,
    plural,
    sum,
    sunray,
    voyageSpace,
    type VoyageSpaceId,
    type WritId
} from '@tabletop/feudum'
import type { DawnRecord } from './dawnScores.js'

export interface GameEndPart {
    readonly vp: number
    readonly label?: string
}

export interface GameEndRow {
    readonly playerId: string
    /** R-6.3 Before the V dawn, so that the row adds up to its total. */
    readonly beforeDawn: number
    /** R-6.1 None where no dawn was recorded for the seat: then it is part of what came before. */
    readonly fifthDawn?: number
    /** R-6.2 */
    readonly voyage: GameEndPart
    readonly largeEmpire: GameEndPart
    readonly shillings: GameEndPart
    /** R-4.4.3, R-6.2 */
    readonly charters: readonly { readonly writId: WritId; readonly vp: number }[]
    /** R-6.3 */
    readonly score: number
    readonly winner: boolean
    /** R-6.3 The winners' is 1; seats level in vp share theirs, whatever their barrels held. */
    readonly place: number
    /** R-6.3 Only where its vp were level with another's at the top. */
    readonly barrel?: number
}

/** R-6.3 The barrel broke the tie only when it left fewer winners than were tied. */
export interface GameEndTie {
    readonly broken: boolean
    readonly seats: readonly { readonly playerId: string; readonly barrel: number }[]
    readonly shared: boolean
}

export interface GameEndView {
    /** R-6.3 In order of place, those that share one in turn order. */
    readonly rows: readonly GameEndRow[]
    /** R-6.3 */
    readonly winners: readonly string[]
    /** R-6.3 Only when the vp were tied: broken by the barrel, or still shared. */
    readonly tieBreak?: GameEndTie
}

function voyageLabel(spaceId: VoyageSpaceId | undefined): string {
    const on = spaceId && voyageSpace(spaceId)
    return on ? `Section ${on.section} · space ${on.space}` : 'No disc'
}

/** R-6.3 */
function tieOf(tie: BarrelTieBreak, winners: readonly string[]): GameEndTie {
    return {
        broken: winners.length < tie.length,
        seats: tie.map(({ playerId, barrel }) => ({ playerId, barrel })),
        shared: winners.length > 1
    }
}

/** R-6.2 */
export function partsOf({
    beforeDawn,
    fifthDawn,
    voyage,
    largeEmpire,
    shillings,
    charters
}: GameEndRow): readonly (GameEndPart | undefined)[] {
    return [
        { vp: beforeDawn },
        fifthDawn === undefined ? undefined : { vp: fifthDawn },
        voyage,
        largeEmpire,
        shillings,
        { vp: sum(charters.map(({ vp }) => vp)) }
    ]
}

type Standing = Pick<GameEndRow, 'playerId' | 'score' | 'winner'>

/** R-6.3 */
function placeOf(seat: Standing, seats: readonly Standing[]): number {
    const before = ({ winner, score }: Standing) => winner || score > seat.score
    return seat.winner ? 1 : 1 + seats.filter(before).length
}

/** R-6.1 */
export function lastDawnOf(actions: readonly GameAction[]): DawnRecord | undefined {
    const dawn = actions.findLast(
        (action) =>
            isBeginDawn(action) &&
            action.metadata !== undefined &&
            sunray(action.metadata.epoch).epoch === LastEpoch
    )
    return isBeginDawn(dawn) ? dawn.metadata : undefined
}

/** R-6.2, R-6.3 */
export function gameEndOf(actions: readonly GameAction[]): GameEndView | undefined {
    const score = actions.findLast((action) => isScoreGame(action))
    const metadata = isScoreGame(score) ? score.metadata : undefined
    if (!metadata) {
        return undefined
    }
    const { sheet, winners, barrelTieBreak } = metadata
    const dawnSheet = lastDawnOf(actions)?.sheet ?? []
    const standings = sheet.map(({ playerId, score: final }) => ({
        playerId,
        score: final,
        winner: winners.includes(playerId)
    }))
    return {
        rows: sheet
            .map(({ playerId, voyage, largeEmpire, shillings, charters, total }, index) => {
                const standing = standings[index]
                const fifthDawn = dawnSheet.find((row) => row.playerId === playerId)?.total
                const barrel = barrelTieBreak?.find((row) => row.playerId === playerId)?.barrel
                return {
                    ...standing,
                    place: placeOf(standing, standings),
                    beforeDawn: standing.score - total - (fifthDawn ?? 0),
                    ...(fifthDawn === undefined ? {} : { fifthDawn }),
                    voyage: { label: voyageLabel(voyage.space), vp: voyage.vp },
                    largeEmpire: {
                        label: `${plural(largeEmpire.sets, 'set')}: ${plural(largeEmpire.outposts, 'outpost')}, ${plural(largeEmpire.farms, 'farm')}, ${plural(largeEmpire.towns, 'town')}, ${plural(largeEmpire.feudums, 'feudum')}`,
                        vp: largeEmpire.vp
                    },
                    shillings: { label: `${shillings.held}s`, vp: shillings.vp },
                    charters,
                    ...(barrel === undefined ? {} : { barrel })
                }
            })
            .toSorted((a, b) => a.place - b.place),
        winners,
        ...(barrelTieBreak ? { tieBreak: tieOf(barrelTieBreak, winners) } : {})
    }
}
