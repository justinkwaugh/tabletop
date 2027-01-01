import { gameCallOf, type GameAction } from '@tabletop/common'
import {
    ActionType,
    beadValue,
    type GoodCounts,
    isChooseFavours,
    isChooseStartingGoods,
    isDiscardWrit,
    isExplore,
    isFinaliseHand,
    isForfeitCard,
    isHarvest,
    isImprove,
    isInfluence,
    isKeepWrits,
    isMigrate,
    isMove,
    isPlaceDisc,
    isPlaceStartingPawn,
    isPlaceVessel,
    isPlayDefend,
    isPlayMandate,
    isReclaimImmunitySeal,
    isRevealPouches,
    isSpendRegionTile,
    isStoreSulfur,
    isTax,
    isTendLandscape,
    type MilitarySpaceId,
    type Move,
    type MoveStepRecord,
    type PlayMandate,
    printedSpaceNumber,
    regionOf,
    type SpaceId,
    type VoyageSpaceId
} from '@tabletop/feudum'
import {
    answerAttackPicture,
    answerStarvePicture,
    commitAttackPicture,
    conquerPicture,
    starvePicture
} from './fightRow.js'
import { feastPicture, guildPicture } from './guildRow.js'
import { seesHand, type Looker } from './perspective.js'
import {
    collectPicture,
    dawnPicture,
    diePicture,
    gameCallPicture,
    gameEndPicture,
    guildsRefilledPicture,
    mapGoodsPicture,
    nourishPawnsPicture,
    nourishPicture,
    roundEndPicture
} from './roundRow.js'
import {
    type ActionPicture,
    Arrow,
    cardOfPlay,
    counted,
    type Drawer,
    type Drawn,
    gained,
    goodsListed,
    goodsRow,
    Nothing,
    type Part,
    picture,
    points,
    ranks,
    type Row,
    row,
    sharesOf,
    space,
    spent,
    tilesSpent,
    toBarrel,
    writsMoved,
    writsUnder
} from './rowParts.js'

function hop(
    step: { readonly to: SpaceId; readonly vessel?: 'board' | 'place'; readonly ferry?: true },
    record: MoveStepRecord | undefined
): Drawn {
    const { vessel, left, fare } = record ?? {}
    return [
        left ? { kind: 'vessel', vessel: left, lost: true } : undefined,
        vessel && step.vessel
            ? {
                  kind: 'vessel',
                  vessel,
                  // R-4.2 One left on the map is boarded; one of the seat's own is placed.
                  tally: step.vessel === 'board' ? gained(1) : spent(1)
              }
            : undefined,
        { kind: 'way', way: step.ferry ? 'ferry' : (vessel ?? 'road') },
        fare ? { kind: 'shillings', tally: spent(fare) } : undefined,
        space(step.to)
    ]
}

/** R-3.7 */
function moveRows({ playerId, steps }: Move, records: readonly MoveStepRecord[]): Row[] {
    const rows: Part[][] = []
    let last: string | undefined
    steps.forEach((step, index) => {
        const record = records.at(index)
        const { piece } = step
        const key = JSON.stringify(piece)
        if (key !== last) {
            last = key
            rows.push([
                ...row(
                    piece.kind === 'monster'
                        ? { kind: 'monster', monster: piece.monsterId, playerId }
                        : {
                              kind: 'pawn',
                              playerId: piece.playerId,
                              character: record?.character
                          },
                    record ? space(record.from) : undefined
                )
            ])
        }
        rows.at(-1)?.push(...row(hop(step, record)))
    })
    return rows
}

function pilfered({ playerId, pilfer, metadata }: Move): Row {
    const taken = metadata?.pilfer
    if (!pilfer || !taken) {
        return []
    }
    const { resource } = pilfer
    const what: Part =
        resource === 'shillings'
            ? { kind: 'shillings', tally: gained(1) }
            : resource === 'targets'
              ? // R-4.3.4 A target turns into a marker, while the seat has one.
                taken.marker
                  ? { kind: 'marker', playerId, tally: gained(1) }
                  : { kind: 'target', tally: gained(1) }
              : { kind: 'good', good: resource, tally: gained(1) }
    return row(space(taken.spaceId), Arrow, what, toBarrel(playerId, pilfer.sulfurToBarrel))
}

function received(
    playerId: string,
    reward: NonNullable<PlayMandate['metadata']>['received']
): Drawn {
    switch (reward.kind) {
        case 'shillings':
            return { kind: 'shillings', tally: gained(reward.amount) }
        case 'goods':
            return goodsListed(reward.goods)
        case 'vessel':
            return { kind: 'vessel', vessel: reward.vessel, tally: gained(1) }
        case 'influence':
            return { kind: 'marker', playerId, tally: gained(reward.amount) }
        case 'seal':
            return { kind: 'seal', tally: gained(reward.amount) }
        case 'bead':
            return reward.sealIds.map((sealId) => ({ kind: 'bead', value: beadValue(sealId) }))
    }
}

/** R-3.7.5, R-4.9.1 */
function trackSpace(id: VoyageSpaceId | MilitarySpaceId | undefined): number | undefined {
    return id ? printedSpaceNumber(id) : undefined
}

const InWords: Drawer = () => undefined

/**
 * A record too old or too bare for its picture gives none, and its sentence stands in its place.
 */
const Drawers: Readonly<Record<ActionType, Drawer>> = {
    [ActionType.ChooseStartingGoods]: (action) =>
        isChooseStartingGoods(action)
            ? picture(
                  undefined,
                  row(
                      goodsListed(action.goods),
                      action.sulfurToBarrel
                          ? [{ kind: 'good', good: 'sulfur' }, toBarrel(action.playerId, true)]
                          : undefined
                  )
              )
            : undefined,
    [ActionType.PlaceStartingPawn]: (action) =>
        isPlaceStartingPawn(action) && action.metadata
            ? picture(
                  undefined,
                  row(
                      { kind: 'pawn', playerId: action.playerId, character: action.character },
                      Arrow,
                      space(action.spaceId)
                  ),
                  ranks(action.metadata.rankChanges)
              )
            : undefined,
    [ActionType.FinaliseHand]: (action, looker) => {
        if (!isFinaliseHand(action)) {
            return undefined
        }
        const { playerId } = action
        const cards = seesHand(looker, playerId) ? action.cards : undefined
        if (!cards || cards.length === 0) {
            return picture(undefined, [{ kind: 'hand', playerId }])
        }
        return picture(
            undefined,
            row(
                cards.map((card) => ({ kind: 'card', card, playerId })),
                action.pouchGood ? { kind: 'good', good: action.pouchGood } : undefined
            )
        )
    },
    [ActionType.RevealPouches]: (action) =>
        isRevealPouches(action) && action.metadata && action.metadata.pouches.length > 0
            ? picture(
                  undefined,
                  row(
                      action.metadata.pouches.map(({ playerId, good }) => [
                          { kind: 'seat' as const, playerId },
                          { kind: 'good' as const, good, endsPair: true as const }
                      ])
                  )
              )
            : undefined,
    [ActionType.KeepWrits]: (action, looker) => {
        if (!isKeepWrits(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata } = action
        return picture(
            undefined,
            row(
                writsMoved(looker, playerId, metadata.keptCount, () => action.keep),
                writsUnder(looker, playerId, metadata.returnedCount, () =>
                    metadata.returned?.map(({ writId }) => writId)
                )
            ),
            row(
                action.shovelsAndSwords
                    ? [{ kind: 'good', good: 'iron', tally: spent(1) }, Arrow]
                    : undefined,
                writsMoved(looker, playerId, metadata.drawnCount, () => metadata.drawnWritIds)
            ),
            tilesSpent(playerId, action.wildTiles)
        )
    },
    [ActionType.Migrate]: (action) => {
        if (!isMigrate(action) || !action.metadata) {
            return undefined
        }
        const { playerId, onto, metadata } = action
        const { left, rankChanges } = metadata
        return picture(
            cardOfPlay('migrate', action),
            row(
                left
                    ? [
                          { kind: 'pawn', playerId, character: left.character, lost: true },
                          space(left.spaceId),
                          // R-4.2
                          left.vessel
                              ? { kind: 'vessel', vessel: left.vessel, lost: true }
                              : undefined
                      ]
                    : undefined,
                onto === 'off'
                    ? undefined
                    : [
                          { kind: 'pawn', playerId, character: onto.character },
                          Arrow,
                          space(onto.spaceId),
                          { kind: 'good', good: 'food', tally: spent(1) }
                      ]
            ),
            left?.wine ? row({ kind: 'good', good: 'sulfur' }, Arrow, { kind: 'haversack' }) : [],
            tilesSpent(playerId, action.wildTiles),
            ranks(rankChanges)
        )
    },
    [ActionType.Move]: (action) => {
        if (!isMove(action) || !action.metadata) {
            return undefined
        }
        const { playerId, godspeed, metadata } = action
        const record = metadata.godspeed
        return picture(
            cardOfPlay('move', action),
            ...moveRows(action, metadata.steps),
            godspeed
                ? row(
                      { kind: 'pawn', playerId, character: record?.character ?? 'monk' },
                      record ? space(record.from) : undefined,
                      hop(godspeed, record)
                  )
                : [],
            pilfered(action),
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.Influence]: (action) => {
        if (!isInfluence(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata, moneyIsInfluence } = action
        return picture(
            cardOfPlay('influence', action),
            row(
                metadata.placements.map(({ spaceId, role }): Drawn => [
                    { kind: 'marker', playerId, ...(role === 'ruler' ? { ruler: true } : {}) },
                    space(spaceId)
                ])
            ),
            row(
                moneyIsInfluence
                    ? [{ kind: 'shillings', tally: spent(1) }, Arrow, space(moneyIsInfluence)]
                    : undefined
            ),
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.Improve]: (action) => {
        if (!isImprove(action) || !action.metadata) {
            return undefined
        }
        const { metadata, spaceId, feudumGuild } = action
        const { tile, goodsToHaversack } = metadata
        const packed = row(goodsRow(goodsToHaversack, counted))
        return picture(
            cardOfPlay('improve', action),
            row(space(spaceId), { kind: 'location', location: metadata.from }, Arrow, {
                kind: 'location',
                location: metadata.to,
                ...(feudumGuild ? { guild: feudumGuild } : {})
            }),
            row(
                tile
                    ? { kind: 'tile', tileId: tile.tileId, landscape: tile.landscape }
                    : { kind: 'no-tile', region: regionOf(spaceId), lost: true },
                points(tile?.vp)
            ),
            packed.length > 0 ? row(packed, Arrow, { kind: 'haversack' }) : [],
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.TendLandscape]: (action) => {
        if (!isTendLandscape(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata, spaceId } = action
        const { landscape, collected } = metadata
        return picture(
            cardOfPlay('improve', action),
            row({ kind: 'landscape', landscape }, space(spaceId), points(metadata.vp)),
            row(
                collected ? sharesOf(playerId, landscape, collected) : undefined,
                toBarrel(playerId, action.sulfurToBarrel)
            ),
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.Harvest]: (action) => {
        if (!isHarvest(action) || !action.metadata) {
            return undefined
        }
        const { metadata, spaceId } = action
        return picture(
            cardOfPlay('harvest', action),
            row(space(spaceId), goodsRow(metadata.drawn), points(metadata.vp)),
            favoursRow(metadata.favours, metadata.beadsFlipped)
        )
    },
    [ActionType.ChooseFavours]: (action) => {
        if (!isChooseFavours(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata, sulfurToBarrel } = action
        const taken = favoursRow(metadata.favours, metadata.beadsFlipped)
        return picture(
            undefined,
            taken.length > 0 ? row(taken, toBarrel(playerId, sulfurToBarrel)) : [Nothing]
        )
    },
    /** R-4.10.2 Sulfur kept in the supply has gone nowhere, so its sentence says it. */
    [ActionType.StoreSulfur]: (action) =>
        isStoreSulfur(action) && action.metadata && action.toBarrel > 0
            ? picture(
                  undefined,
                  row(
                      { kind: 'good', good: 'sulfur', tally: counted(action.toBarrel) },
                      toBarrel(action.playerId, action.toBarrel)
                  )
              )
            : undefined,
    [ActionType.Tax]: (action) => {
        if (!isTax(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata, collect } = action
        const { reinforcements } = metadata
        return picture(
            cardOfPlay('tax', action),
            row(
                { kind: 'shillings', tally: gained(metadata.shillings) },
                reinforcements
                    ? { kind: 'marker', playerId, tally: gained(1) }
                    : collect === false
                      ? { kind: 'marker', playerId, lost: true }
                      : undefined,
                reinforcements === 'knight-row' ? { kind: 'guild', guild: 'knight' } : undefined
            ),
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.Explore]: (action, looker) => {
        if (!isExplore(action) || !action.metadata) {
            return undefined
        }
        const { playerId, metadata } = action
        return picture(
            cardOfPlay('explore', action),
            // R-4.4-H2 An empty deck gives nothing to draw.
            metadata.drawnCount > 0
                ? row(
                      writsMoved(looker, playerId, metadata.drawnCount, () => metadata.drawnWritIds)
                  )
                : [{ kind: 'writ', lost: true }]
        )
    },
    [ActionType.PlaceDisc]: (action, looker) => {
        if (!isPlaceDisc(action)) {
            return undefined
        }
        const { playerId, metadata, place } = action
        if (!place) {
            return picture(undefined, [{ kind: 'disc', disc: 'player', playerId }, Nothing])
        }
        if (!metadata) {
            return undefined
        }
        const { disc, guildId } = metadata
        const placed = row(
            { kind: 'disc', disc: disc === 'reeve' ? 'reeve' : 'player', playerId },
            Arrow,
            disc === 'reeve'
                ? guildId
                    ? { kind: 'guild', guild: guildId }
                    : undefined
                : { kind: 'track', track: disc, space: trackSpace(metadata.space) },
            points(metadata.reevePoints)
        )
        return picture(
            undefined,
            row(
                placed,
                writsMoved(looker, playerId, metadata.drawnCount, () => metadata.drawnWritIds)
            )
        )
    },
    [ActionType.PlayMandate]: (action) => {
        if (!isPlayMandate(action) || !action.metadata) {
            return undefined
        }
        const { playerId, writId, rewardGuild, metadata } = action
        return picture(
            undefined,
            row(
                { kind: 'writ', writId },
                Arrow,
                rewardGuild ? { kind: 'guild', guild: rewardGuild } : undefined,
                received(playerId, metadata.received)
            ),
            tilesSpent(playerId, action.wildTiles),
            ranks(metadata.rankChanges)
        )
    },
    [ActionType.DiscardWrit]: (action, looker) =>
        isDiscardWrit(action)
            ? picture(
                  undefined,
                  row(
                      writsUnder(looker, action.playerId, 1, () =>
                          action.writId ? [action.writId] : undefined
                      )
                  )
              )
            : undefined,
    [ActionType.SpendRegionTile]: (action) =>
        isSpendRegionTile(action)
            ? picture(undefined, tilesSpent(action.playerId, [action]))
            : undefined,
    [ActionType.PlaceVessel]: (action) => {
        if (!isPlaceVessel(action) || !action.metadata) {
            return undefined
        }
        const { metadata, vesselType } = action
        return picture(
            undefined,
            row(
                { kind: 'vessel', vessel: vesselType },
                Arrow,
                space(metadata.spaceId),
                metadata.left ? { kind: 'vessel', vessel: metadata.left, lost: true } : undefined
            )
        )
    },
    [ActionType.ReclaimImmunitySeal]: (action) =>
        isReclaimImmunitySeal(action)
            ? picture(
                  undefined,
                  row({ kind: 'marker', playerId: action.playerId }, space(action.spaceId), {
                      kind: 'seal',
                      tally: gained(1)
                  })
              )
            : undefined,
    [ActionType.ForfeitCard]: (action) =>
        isForfeitCard(action)
            ? picture(undefined, [
                  { kind: 'forfeit', card: action.kind, playerId: action.playerId }
              ])
            : undefined,
    [ActionType.PlayDefend]: (action) =>
        isPlayDefend(action) && action.metadata
            ? picture(cardOfPlay('defend', action), row(points(action.metadata.vp)))
            : undefined,

    [ActionType.GuildAction]: guildPicture,
    [ActionType.Feast]: feastPicture,
    [ActionType.Conquer]: conquerPicture,
    [ActionType.AnswerAttack]: answerAttackPicture,
    [ActionType.CommitAttack]: commitAttackPicture,
    [ActionType.StarveThePeople]: starvePicture,
    [ActionType.AnswerStarve]: answerStarvePicture,
    [ActionType.Nourish]: nourishPicture,
    [ActionType.NourishPawns]: nourishPawnsPicture,
    [ActionType.RollProgressDie]: diePicture,
    [ActionType.BeginDawn]: dawnPicture,
    [ActionType.ReplenishMap]: mapGoodsPicture,
    [ActionType.ReplenishGuilds]: guildsRefilledPicture,
    [ActionType.CollectLandscapes]: collectPicture,
    [ActionType.EndRound]: roundEndPicture,
    [ActionType.ScoreGame]: gameEndPicture,
    [ActionType.StartRound]: InWords,
    [ActionType.AdvanceTurn]: InWords
}

/** R-3.10 */
function favoursRow(favours: Readonly<GoodCounts> | undefined, beadsFlipped: number): Row {
    return row(
        goodsRow(favours),
        beadsFlipped > 0
            ? [
                  { kind: 'bead', tally: counted(beadsFlipped) },
                  Arrow,
                  { kind: 'seal', tally: counted(beadsFlipped) }
              ]
            : undefined
    )
}

const DrawerOf: ReadonlyMap<string, Drawer> = new Map(Object.entries(Drawers))

/**
 * docs/hidden-information.md: decided by the Action and who looks, never by what the client holds.
 */
export function pictureOf(action: GameAction, looker: Looker): ActionPicture | undefined {
    const call = gameCallOf(action)
    if (call) {
        return gameCallPicture(call)
    }
    const drawn = DrawerOf.get(action.type)?.(action, looker)
    return drawn && (drawn.card || drawn.rows.length > 0) ? drawn : undefined
}
