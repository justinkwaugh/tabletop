import type { GameCall } from '@tabletop/common'
import {
    AlchemistCartSpaces,
    type BeginDawn,
    type FedPawns,
    type GuildId,
    isBeginDawn,
    isCollectLandscapes,
    isEndRound,
    isNourish,
    isNourishPawns,
    isReplenishGuilds,
    isReplenishMap,
    isRollProgressDie,
    isScoreGame,
    MarketSpaces,
    sum,
    sunray,
    VesselTypes
} from '@tabletop/feudum'
import { gameEndOf, type GameEndRow } from './gameEnd.js'
import {
    type ActionPicture,
    Arrow,
    beads,
    counted,
    type Drawer,
    type Drawn,
    gained,
    goodsAt,
    goodsListed,
    guildSign,
    Nothing,
    type Part,
    picture,
    ranks,
    type Row,
    row,
    rowMarker,
    type ScoreSource,
    sharesOf,
    space,
    spent,
    tilesSpent,
    toBarrel
} from './rowParts.js'

/** R-4.10.1, R-4.10.2 */
function fed(playerId: string, food: number, wine: number): Drawn {
    return [
        food > 0 ? { kind: 'good', good: 'food', tally: spent(food) } : undefined,
        wine > 0 ? { kind: 'barrel', playerId, tally: spent(wine) } : undefined
    ]
}

/** R-4.10.1 Each pawn that left, and where from; R-4.2 its vessel stays on the map. */
function unfed(playerId: string, returned: FedPawns['returned']): Drawn {
    return returned.map(({ left }): Drawn => [
        { kind: 'pawn', playerId, character: left.character, lost: true },
        space(left.spaceId),
        left.vessel ? { kind: 'vessel', vessel: left.vessel, lost: true } : undefined
    ])
}

export const nourishPicture: Drawer = (action) => {
    if (!isNourish(action) || !action.metadata) {
        return undefined
    }
    const { playerId, wineFed, wildTiles, metadata } = action
    return picture(
        undefined,
        row(fed(playerId, metadata.foodFed.length, wineFed.length)),
        tilesSpent(playerId, wildTiles),
        row(unfed(playerId, metadata.returned)),
        ranks(metadata.rankChanges)
    )
}

export const nourishPawnsPicture: Drawer = (action) => {
    if (!isNourishPawns(action) || !action.metadata) {
        return undefined
    }
    const { metadata } = action
    return picture(
        undefined,
        ...metadata.fed.map(({ playerId, foodFed, wineFed, returned }) =>
            row(
                { kind: 'seat', playerId },
                fed(playerId, foodFed.length, wineFed.length),
                unfed(playerId, returned)
            )
        ),
        ranks(metadata.rankChanges)
    )
}

/** R-6.1-H1 With epoch V met the die is not rolled: a barred ring stands for it. */
export const diePicture: Drawer = (action) => {
    if (!isRollProgressDie(action) || !action.metadata) {
        return undefined
    }
    const { faces, removed, epochTriggered } = action.metadata
    if (faces.length === 0 && !epochTriggered) {
        return undefined
    }
    return picture(
        undefined,
        row(
            faces.length > 0 ? faces.map((region) => ({ kind: 'die', region })) : Nothing,
            removed
                ? {
                      kind: 'tile',
                      tileId: removed.tileId,
                      landscape: removed.landscape,
                      lost: true
                  }
                : undefined,
            epochTriggered
                ? [Arrow, { kind: 'sun', epoch: sunray(epochTriggered).epoch }]
                : undefined
        )
    )
}

function scores(parts: readonly (readonly [ScoreSource, number])[]): Drawn {
    return parts.filter(([, vp]) => vp !== 0).map(([of, vp]) => ({ kind: 'score', of, vp }))
}

function total(vp: number): Part {
    return { kind: 'vp', vp, total: true }
}

type DawnRow = NonNullable<BeginDawn['metadata']>['sheet'][number]

/** R-4.12.1, R-4.9.2 */
function dawnRow({
    playerId,
    ranks: held,
    landscapes,
    activeRegions,
    disloyaltyVp,
    total: gain
}: DawnRow): Row {
    return row(
        { kind: 'seat', playerId },
        total(gain),
        scores([
            ['ranks', sum(held.map(({ vp }) => vp))],
            ['landscapes', landscapes.vp],
            ['regions', activeRegions.vp],
            ['disloyalty', disloyaltyVp]
        ])
    )
}

export const dawnPicture: Drawer = (action) => {
    if (!isBeginDawn(action) || !action.metadata) {
        return undefined
    }
    const { sheet, fills } = action.metadata
    return picture(
        undefined,
        ...sheet.map(dawnRow),
        row(
            fills.map(({ landscape, spaceId }) => [
                { kind: 'landscape', landscape },
                space(spaceId)
            ])
        )
    )
}

export const collectPicture: Drawer = (action) => {
    if (!isCollectLandscapes(action) || !action.metadata) {
        return undefined
    }
    const { playerId, sulfurToBarrel, metadata } = action
    const { collections, rankChanges } = metadata
    return picture(
        undefined,
        ...(collections.length > 0
            ? collections.map(({ landscape, spaceId, collected }) =>
                  row(
                      { kind: 'landscape', landscape },
                      space(spaceId),
                      sharesOf(playerId, landscape, collected)
                  )
              )
            : [[Nothing]]),
        sulfurToBarrel
            ? row(
                  { kind: 'good', good: 'sulfur', tally: counted(sulfurToBarrel) },
                  toBarrel(playerId, sulfurToBarrel)
              )
            : [],
        ranks(rankChanges)
    )
}

export const mapGoodsPicture: Drawer = (action) => {
    if (!isReplenishMap(action) || !action.metadata) {
        return undefined
    }
    const { goods } = action.metadata
    return goods.length > 0
        ? picture(
              undefined,
              row({ kind: 'haversack' }, Arrow, goodsListed(goods.map(({ good }) => good)))
          )
        : undefined
}

/** R-4.12.5 */
function refilled(guild: GuildId, ...drawn: readonly Drawn[]): Row {
    const came = row(...drawn)
    return came.length > 0 ? row(guildSign(guild), came) : []
}

export const guildsRefilledPicture: Drawer = (action) => {
    if (!isReplenishGuilds(action) || !action.metadata) {
        return undefined
    }
    const { market, barn, chickens, carts, vessels, knightRows, scrolls, rosary } = action.metadata
    return picture(
        undefined,
        refilled('merchant', goodsListed(goodsAt(MarketSpaces, market))),
        refilled('farmer', goodsListed(barn), beads(chickens.map(({ bead }) => bead))),
        refilled(
            'alchemist',
            goodsListed(goodsAt(AlchemistCartSpaces, carts)),
            VesselTypes.filter((vessel) => vessels.includes(vessel)).map((vessel) => ({
                kind: 'vessel',
                vessel,
                tally: gained(vessels.filter((one) => one === vessel).length)
            }))
        ),
        refilled(
            'knight',
            knightRows
                .filter(({ added }) => added > 0)
                .map((filled) => rowMarker(filled, gained(filled.added)))
        ),
        refilled(
            'noble',
            scrolls.length > 0 ? { kind: 'seal', tally: gained(scrolls.length) } : undefined
        ),
        refilled('monk', beads(rosary))
    )
}

export const roundEndPicture: Drawer = (action) => {
    if (!isEndRound(action) || !action.metadata) {
        return undefined
    }
    const { startingPlayerId, pouchesPaid, sobered } = action.metadata
    const crown: Part = { kind: 'crown', playerId: startingPlayerId }
    return picture(
        undefined,
        row(
            sobered.map(({ playerId }) => [
                { kind: 'pawn', playerId, drunk: true },
                Arrow,
                { kind: 'pawn', playerId }
            ])
        ),
        row(
            pouchesPaid.map(({ playerId, good }) => [
                { kind: 'seat', playerId },
                { kind: 'good', good, tally: spent(1), endsPair: true }
            ]),
            crown
        )
    )
}

/** R-6.2, R-6.3 A charter is no writ here: the row says what they paid together. */
function endRow({
    playerId,
    winner,
    score,
    voyage,
    largeEmpire,
    shillings,
    charters
}: GameEndRow): Row {
    return row(
        { kind: 'seat', playerId },
        winner ? { kind: 'laurel', playerId, score } : total(score),
        scores([
            ['voyage', voyage.vp],
            ['empire', largeEmpire.vp],
            ['shillings', shillings.vp],
            ['charters', sum(charters.map(({ vp }) => vp))]
        ])
    )
}

export const gameEndPicture: Drawer = (action) => {
    const end = isScoreGame(action) ? gameEndOf([action]) : undefined
    return (
        end &&
        picture(
            undefined,
            ...end.rows.map(endRow),
            row(
                end.tieBreak?.seats.map(({ playerId, barrel }) => ({
                    kind: 'barrel',
                    playerId,
                    held: barrel
                }))
            )
        )
    )
}

export function gameCallPicture(call: GameCall): ActionPicture {
    const winnerId = 'declaredWinnerId' in call ? call.declaredWinnerId : undefined
    return picture(undefined, [{ kind: 'seats', ...(winnerId ? { winnerId } : {}) }])
}
