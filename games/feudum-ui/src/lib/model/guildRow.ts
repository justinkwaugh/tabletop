import {
    AlchemistCartSpaces,
    type CompletionCount,
    type GoodCounts,
    type GuildFunctionDetails,
    type GuildFunctionOutcome,
    type GuildFunctionParams,
    isFeast,
    isGuildAction,
    type KnightRowId,
    type KnightRowLeft,
    MarketSpaces,
    MonkCoffer
} from '@tabletop/feudum'
import type { Looker } from './perspective.js'
import {
    Arrow,
    beads,
    cardOfPlay,
    counted,
    type Drawer,
    type Drawn,
    gained,
    goodsAt,
    goodsListed,
    goodsRow,
    guildSign,
    type Part,
    picture,
    points,
    ranks,
    type Row,
    row,
    rowMarker,
    space,
    spent,
    toBarrel,
    writsMoved
} from './rowParts.js'

function price(amount: number): Drawn {
    return amount > 0 ? { kind: 'shillings', tally: spent(amount) } : undefined
}

function bars(lines: CompletionCount, finished: number): Drawn {
    return finished > 0 ? { kind: 'bars', lines, finished } : undefined
}

/** R-4.6.5 A push counts its rows or its columns; a pull has a use for both. */
function linesFinished({
    rows,
    columns,
    count
}: {
    readonly rows: number
    readonly columns: number
    readonly count?: CompletionCount
}): Drawn {
    return [
        count === 'columns' ? undefined : bars('rows', rows),
        count === 'rows' ? undefined : bars('columns', columns)
    ]
}

/** R-4.6.3 */
function movedOn(counts: Readonly<GoodCounts>, to: Part): Drawn {
    const moved = row(goodsRow(counts, counted))
    return moved.length > 0 ? [moved, Arrow, to] : undefined
}

/** R-4.6.5 */
function markersLeft(markers: readonly KnightRowLeft[]): Drawn {
    const rows = new Map<KnightRowId, KnightRowLeft[]>()
    for (const marker of markers) {
        rows.set(marker.rowId, [...(rows.get(marker.rowId) ?? []), marker])
    }
    return [...rows.values()].map((left) => rowMarker(left[0], spent(left.length)))
}

/** R-4.6.5, R-4.6.6 */
function invented(
    inventions: GuildFunctionParams['inventions'] = [],
    barrels: Extract<GuildFunctionDetails, { readonly barrels: unknown }>['barrels']
): Drawn {
    let barrel = 0
    return inventions.map((invention): Drawn => {
        if (invention !== 'krud-barrel') {
            return { kind: 'vessel', vessel: invention }
        }
        const fills = barrels.at(barrel) ?? []
        barrel += 1
        return [{ kind: 'krud-barrel' }, fills.map((fill) => rowMarker(fill, gained(fill.added)))]
    })
}

function functionRows(
    playerId: string,
    details: GuildFunctionDetails,
    params: GuildFunctionParams
): readonly [Drawn, ...Drawn[]] {
    switch (details.kind) {
        case 'farmer-trade':
            return [
                [
                    goodsRow(details.sent, spent),
                    Arrow,
                    goodsListed(Array.from({ length: details.food }, () => 'food' as const)),
                    details.shillings > 0
                        ? { kind: 'shillings', tally: gained(details.shillings) }
                        : undefined
                ],
                [
                    movedOn(details.toBarn, guildSign('farmer')),
                    movedOn(details.toMarket, guildSign('merchant')),
                    movedOn(details.toCarts, guildSign('alchemist')),
                    movedOn(details.toHaversack, { kind: 'haversack' })
                ]
            ]
        case 'farmer-pull':
        case 'monk-push':
            return [
                [
                    beads([details.bead]),
                    Arrow,
                    { kind: 'guild', guild: 'farmer', number: details.chickenSum }
                ]
            ]
        case 'farmer-push':
        case 'merchant-pull':
            return [
                [
                    goodsListed(goodsAt(MarketSpaces, details.spaces), counted),
                    Arrow,
                    guildSign('merchant'),
                    linesFinished(details)
                ]
            ]
        case 'merchant-trade':
            return [
                [price(details.price), goodsListed(details.bought.map(({ good }) => good))],
                params.sulfurToBarrel
                    ? [
                          { kind: 'good', good: 'sulfur', tally: counted(params.sulfurToBarrel) },
                          toBarrel(playerId, params.sulfurToBarrel)
                      ]
                    : undefined
            ]
        case 'merchant-push':
        case 'alchemist-pull':
            return [
                [
                    goodsListed(
                        goodsAt(
                            AlchemistCartSpaces,
                            details.moves.map(({ to }) => to)
                        ),
                        counted
                    ),
                    Arrow,
                    guildSign('alchemist'),
                    bars('columns', details.completed.length)
                ]
            ]
        case 'alchemist-trade':
            return [
                [
                    price(details.price),
                    params.vesselType
                        ? { kind: 'vessel', vessel: params.vesselType, tally: gained(1) }
                        : undefined
                ]
            ]
        case 'alchemist-push':
        case 'knight-pull':
            return [
                [
                    // R-4.6.4 A Knight pull invents with the goods on the Alchemist's carts.
                    details.kind === 'knight-pull' ? guildSign('alchemist') : undefined,
                    goodsRow(details.goodsUsed, spent),
                    Arrow,
                    invented(params.inventions, details.barrels)
                ]
            ]
        case 'knight-trade':
            return [
                [
                    price(details.price),
                    details.kept > 0
                        ? { kind: 'marker', playerId, tally: gained(details.kept) }
                        : undefined,
                    params.monster
                        ? { kind: 'monster', monster: params.monster, playerId }
                        : undefined,
                    params.deploySpaceId ? [Arrow, space(params.deploySpaceId)] : undefined
                ]
            ]
        case 'knight-push':
        case 'noble-pull':
            return [
                [
                    markersLeft(details.markers),
                    Arrow,
                    // R-4.6.5 A seal comes to the scrolls for every marker that left.
                    { kind: 'seal', tally: counted(details.markers.length) },
                    guildSign('noble'),
                    linesFinished(details)
                ]
            ]
        case 'noble-trade':
            return [
                [
                    price(details.price),
                    { kind: 'seal', tally: gained(params.scrollSpaces?.length ?? 0) }
                ]
            ]
        case 'noble-push':
        case 'monk-pull':
            return [
                [
                    { kind: 'seal', tally: spent(details.sealIds.length) },
                    Arrow,
                    beads(details.sealIds),
                    { kind: 'guild', guild: 'monk', number: details.rosaryTotal }
                ]
            ]
        case 'monk-trade':
            return [[price(details.price), beads([details.bead])]]
    }
}

type Shares = readonly { readonly playerId: string; readonly amount: number }[]

function shareRow(shares: Shares): Drawn {
    return shares
        .filter(({ amount }) => amount > 0)
        .map(({ playerId, amount }) => [
            { kind: 'seat', playerId },
            { kind: 'shillings', tally: gained(amount) }
        ])
}

/** R-4.6.2, R-4.6.4 */
function paidRow({ payment, split }: GuildFunctionOutcome): Row {
    if (payment) {
        return row(shareRow(payment.members))
    }
    const shared = row(split ? shareRow(split.shares) : undefined)
    return shared.length > 0
        ? row(guildSign(split?.pot === MonkCoffer.id ? 'monk' : 'farmer'), shared)
        : []
}

function outcomeRows(
    looker: Looker,
    playerId: string,
    outcome: GuildFunctionOutcome,
    feastPoints = 0
): Row[] {
    const { reevePoints, drawnCount } = outcome
    return [
        row(
            points(outcome.points),
            reevePoints > 0
                ? [{ kind: 'disc', disc: 'reeve', playerId }, points(reevePoints)]
                : undefined,
            feastPoints > 0 ? [{ kind: 'pawn', playerId }, points(feastPoints)] : undefined,
            writsMoved(looker, playerId, drawnCount, () => outcome.drawnWritIds)
        ),
        paidRow(outcome),
        ranks(outcome.rankChanges)
    ]
}

export const guildPicture: Drawer = (action, looker) => {
    if (!isGuildAction(action) || !action.metadata) {
        return undefined
    }
    const { playerId, guildId, fn, params, metadata } = action
    const [first, ...rest] = functionRows(playerId, metadata.details, params)
    return picture(
        cardOfPlay('guild', action),
        row(guildSign(guildId, fn), first),
        ...rest.map((drawn) => row(drawn)),
        ...outcomeRows(looker, playerId, metadata)
    )
}

/** R-3.16.3 A feast is with a pawn or at a feudum, and the record says not which: the row tells of neither. */
export const feastPicture: Drawer = (action, looker) => {
    if (!isFeast(action) || !action.metadata) {
        return undefined
    }
    const { playerId, opponentId, spaceId, guildId, params, metadata } = action
    return picture(
        cardOfPlay('guild', action),
        row(
            { kind: 'seat', playerId: opponentId },
            space(spaceId),
            guildSign(guildId, metadata.fn)
        ),
        ...functionRows(playerId, metadata.details, params).map((drawn) => row(drawn)),
        ...outcomeRows(looker, playerId, metadata, metadata.feastPoints)
    )
}
