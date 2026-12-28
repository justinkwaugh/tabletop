import type { Owner, RustedTrain } from '@tabletop/18xx'

/** Who lost trains as they rusted; a company's holding also names it for its token. */
export type RustedTrainHolder = { companyId?: string; name: string; count: number }

/** A kind of train that rusted, with who held it; no holders where the game recorded none. */
export type RustedTrainKind = { definitionId: string; holders: RustedTrainHolder[] }

export type RustedTrainNames = {
    companyName(companyId: string): string
    playerName(playerId: string): string
}

function trainHolder(owner: Owner | undefined, names: RustedTrainNames) {
    switch (owner?.kind) {
        case 'company':
            return { companyId: owner.companyId, name: names.companyName(owner.companyId) }
        case 'player':
            return { name: names.playerName(owner.playerId) }
        default:
            return { name: 'Open market' }
    }
}

export function rustedTrainKinds(
    trains: readonly RustedTrain[],
    names: RustedTrainNames
): RustedTrainKind[] {
    // A game recorded before holders were has none on any train.
    const holdersRecorded = trains.some((train) => train.owner)
    const kinds: RustedTrainKind[] = []
    for (const { definitionId, owner } of trains) {
        let kind = kinds.find((entry) => entry.definitionId === definitionId)
        if (!kind) {
            kind = { definitionId, holders: [] }
            kinds.push(kind)
        }
        if (!holdersRecorded) continue
        const holder = trainHolder(owner, names)
        const known = kind.holders.find(
            (entry) => entry.companyId === holder.companyId && entry.name === holder.name
        )
        if (known) known.count++
        else kind.holders.push({ ...holder, count: 1 })
    }
    return kinds
}
