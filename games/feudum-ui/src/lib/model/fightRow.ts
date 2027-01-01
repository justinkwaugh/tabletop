import type { GameAction } from '@tabletop/common'
import {
    type CombatRecord,
    type CombatTarget,
    type Conquer,
    isAnswerAttack,
    isAnswerStarve,
    isCommitAttack,
    isConquer,
    isStarveThePeople,
    LocationDiscs,
    type StarveRecord
} from '@tabletop/feudum'
import {
    Arrow,
    cardOfPlay,
    counted,
    type Drawer,
    type Drawn,
    Nothing,
    type Part,
    picture,
    points,
    ranks,
    type Row,
    row,
    space,
    spent,
    tilesSpent
} from './rowParts.js'

/** R-4.8 */
export function combatOf(action: GameAction): CombatRecord | undefined {
    if (isConquer(action) || isAnswerAttack(action)) {
        return action.metadata?.combat
    }
    return isCommitAttack(action) ? action.metadata : undefined
}

const Swords: Part = { kind: 'swords' }

function attacked(
    target: CombatTarget,
    metadata: NonNullable<Conquer['metadata']>
): readonly Part[] {
    const { defenderId, character } = metadata
    switch (target.kind) {
        case 'pawn':
            return [
                {
                    kind: 'pawn',
                    playerId: target.playerId,
                    ...(character ? { character } : {})
                }
            ]
        case 'monster':
            return [{ kind: 'monster', monster: target.monsterId, playerId: defenderId }]
        case 'feudum':
            return [
                { kind: 'location', location: 'feudum' },
                { kind: 'marker', playerId: defenderId, ruler: true }
            ]
    }
}

/** R-4.8-H2 Only a guild's own disc is a feudum. */
function feudumFallen(discId: string): Part {
    const disc = LocationDiscs.find(({ id }) => id === discId)
    return {
        kind: 'location',
        location: 'feudum',
        ...(disc && 'guild' in disc ? { guild: disc.guild } : {}),
        lost: true
    }
}

function sentHome({ conquered, defenderId }: CombatRecord, where: Drawn): Drawn {
    if (!conquered) {
        return undefined
    }
    switch (conquered.kind) {
        case 'pawn':
            return [
                {
                    kind: 'pawn',
                    playerId: defenderId,
                    character: conquered.character,
                    lost: true
                },
                where,
                conquered.vessel
                    ? { kind: 'vessel', vessel: conquered.vessel, lost: true }
                    : undefined,
                conquered.wine
                    ? [{ kind: 'good', good: 'sulfur' }, Arrow, { kind: 'haversack' }]
                    : undefined
            ]
        case 'monster':
            return [
                {
                    kind: 'monster',
                    monster: conquered.monsterId,
                    playerId: defenderId,
                    lost: true
                },
                where
            ]
        case 'feudum':
            return [
                feudumFallen(conquered.discId),
                where,
                Arrow,
                { kind: 'location', location: 'outpost' },
                conquered.markersHome.map(({ playerId, count }) => ({
                    kind: 'marker',
                    playerId,
                    tally: spent(count)
                })),
                conquered.newRulerId
                    ? { kind: 'marker', playerId: conquered.newRulerId, ruler: true }
                    : undefined
            ]
    }
}

/** R-4.8 */
function fightEnd(
    combat: CombatRecord | undefined,
    { apart, byDefender }: { readonly apart?: true; readonly byDefender?: true } = {}
): Row[] {
    if (!combat) {
        return []
    }
    const { attack, defence, attackerWins, vp, spaceId, rankChanges } = combat
    return [
        [{ kind: 'tally', attack: attack.total, defence: defence.total, won: attackerWins }],
        row(
            sentHome(combat, apart ? space(spaceId) : undefined),
            vp > 0 && byDefender ? Swords : undefined,
            points(vp)
        ),
        ranks(rankChanges)
    ]
}

export const conquerPicture: Drawer = (action) => {
    if (!isConquer(action) || !action.metadata) {
        return undefined
    }
    const { target, spaceId, metadata } = action
    return picture(
        cardOfPlay('conquer', action),
        row(
            attacked(target, metadata),
            space(spaceId),
            metadata.asked ? { kind: 'ask', playerId: metadata.defenderId } : undefined
        ),
        ...fightEnd(metadata.combat)
    )
}

/** R-3.14-H1 The same whether or not the hand held a Defend. */
export const answerAttackPicture: Drawer = (action) => {
    if (!isAnswerAttack(action) || !action.metadata) {
        return undefined
    }
    const { flipDefend, metadata } = action
    return picture(
        flipDefend ? cardOfPlay('defend', action) : undefined,
        flipDefend ? row(points(metadata.vp)) : [Nothing],
        ...fightEnd(metadata.combat, { apart: true, byDefender: true })
    )
}

export const commitAttackPicture: Drawer = (action) => {
    if (!isCommitAttack(action) || !action.metadata) {
        return undefined
    }
    const { playerId, saltpeter, weapons, wildTiles, metadata } = action
    const added = row(
        saltpeter > 0 ? { kind: 'good', good: 'saltpeter', tally: spent(saltpeter) } : undefined,
        weapons.map(({ writId }) => ({ kind: 'writ', writId, tally: spent(1) }))
    )
    return picture(
        undefined,
        row(Swords, added.length > 0 ? added : Nothing),
        tilesSpent(playerId, wildTiles),
        ...fightEnd(metadata, { apart: true })
    )
}

/** R-5-H1 Counted, not told apart. */
function starvedRows(starved: StarveRecord | undefined): Row[] {
    if (!starved) {
        return []
    }
    const { beads, rankChanges } = starved
    return [
        beads.length > 0 ? [{ kind: 'bead', tally: counted(beads.length), lost: true }] : [],
        ranks(rankChanges)
    ]
}

function starvedMarker(playerId: string, starved: StarveRecord | undefined): Part {
    return { kind: 'marker', playerId, ...(starved ? { tally: spent(1) } : {}) }
}

export const starvePicture: Drawer = (action) => {
    if (!isStarveThePeople(action) || !action.metadata) {
        return undefined
    }
    const { targetPlayerId, spaceId, metadata } = action
    return picture(
        cardOfPlay('conquer', action),
        row(
            starvedMarker(targetPlayerId, metadata.starved),
            space(spaceId),
            metadata.asked ? { kind: 'ask', playerId: targetPlayerId } : undefined
        ),
        ...starvedRows(metadata.starved)
    )
}

export const answerStarvePicture: Drawer = (action) => {
    if (!isAnswerStarve(action) || !action.metadata) {
        return undefined
    }
    const { playerId, royalImmunity, wildTiles, metadata } = action
    return picture(
        royalImmunity ? cardOfPlay('defend', action) : undefined,
        row(
            royalImmunity ? { kind: 'seal', tally: counted(1) } : undefined,
            starvedMarker(playerId, metadata.starved),
            space(metadata.spaceId)
        ),
        tilesSpent(playerId, wildTiles),
        ...starvedRows(metadata.starved)
    )
}
