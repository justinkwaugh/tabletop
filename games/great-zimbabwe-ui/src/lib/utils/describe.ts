import type { GameAction } from '@tabletop/common'
import {
    ANYANWU_LEVEL,
    CRAFTSMAN_TYPES,
    CRAFTSMEN,
    GODS,
    GodId,
    RESOURCE_NAMES,
    SPECIALISTS,
    SpecialistId,
    craftsmanCells,
    isBid,
    isBuildMonument,
    isChooseGod,
    isChooseSpecialist,
    isCollectRevenues,
    isCompareMythologies,
    isEndTurn,
    isPassBid,
    isPlaceCraftsman,
    isPlaceFirstMonument,
    isRaiseMonument,
    isSetPrices,
    isUseSpecialist,
    technologyCard,
    type CellId,
    type ChooseSpecialist,
    type CraftsmanType,
    type RitualGood,
    type UseSpecialist
} from '@tabletop/great-zimbabwe'
import {
    craftsmanArt,
    godArt,
    resourceArt,
    shadipinyiPlaqueArt,
    specialistArt,
    waterArt
} from './art.js'

export type NameOf = (playerId: string | undefined) => string

export function cattle(count: number): string {
    return `${count} cattle`
}

export function ordinal(place: number): string {
    return ['first', 'second', 'third', 'fourth', 'fifth'][place - 1] ?? `${place}th`
}

export function list(parts: readonly string[]): string {
    if (parts.length <= 1) return parts.join('')
    return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

export function signed(change: number): string {
    return change < 0 ? `−${-change}` : `+${change}`
}

export function isCraftsmanType(value: string | undefined): value is CraftsmanType {
    return CRAFTSMAN_TYPES.some((type) => type === value)
}

export type Picture =
    | { kind: 'card'; art: string; name: string }
    | { kind: 'tile'; art: string; name: string; width: number; height: number }
    | { kind: 'level'; level: number; playerId: string }

export enum PlayerForm {
    Named = 'named',
    Possessive = 'possessive',
    Plaque = 'plaque'
}

export type StoryPart =
    | { kind: 'text'; text: string; strong?: boolean }
    | { kind: 'cattle'; count: number }
    | { kind: 'picture'; picture: Picture }
    | { kind: 'requirement'; from: number; to: number }
    | { kind: 'player'; playerId: string; form: PlayerForm }
    | { kind: 'plaque'; art: string; name: string }

export type Share = {
    playerId: string
    cattle: number
    income: number
    fromCards: number
    fromEngai: number
}

export type Story = {
    playerId?: string
    lead?: Picture
    parts: StoryPart[]
    details: StoryPart[][]
    shares?: Share[]
}

function text(value: string): StoryPart {
    return { kind: 'text', text: value }
}

function strong(value: string): StoryPart {
    return { kind: 'text', text: value, strong: true }
}

function paid(count: number): StoryPart {
    return { kind: 'cattle', count }
}

function player(playerId: string, form = PlayerForm.Named): StoryPart {
    return { kind: 'player', playerId, form }
}

function shown(picture: Picture): StoryPart {
    return { kind: 'picture', picture }
}

const SHADIPINYI_PLAQUE: StoryPart = {
    kind: 'plaque',
    art: shadipinyiPlaqueArt(),
    name: `${GODS[GodId.Shadipinyi].name}’s plaque`
}

function craftsmanTile(type: CraftsmanType, name = CRAFTSMEN[type].name): Picture {
    const { width, height } = CRAFTSMEN[type]
    return { kind: 'tile', art: craftsmanArt(type, false), name, width, height }
}

function goodTile(type: string): StoryPart {
    return isCraftsmanType(type)
        ? shown(craftsmanTile(type, CRAFTSMEN[type].good.toLowerCase()))
        : text(type)
}

function requirementParts(change: { from: number; to: number } | undefined): StoryPart[] {
    return change && change.from !== change.to
        ? [{ kind: 'requirement', from: change.from, to: change.to }]
        : []
}

function specialistWork(action: ChooseSpecialist | UseSpecialist): StoryPart[] {
    const { cost } = SPECIALISTS[action.specialistId]
    switch (action.specialistId) {
        case SpecialistId.Shaman: {
            if (!action.resource) return [text('paid'), paid(cost)]
            const name = RESOURCE_NAMES[action.resource].toLowerCase()
            const tile: Picture = {
                kind: 'tile',
                art: resourceArt(action.resource),
                name: '',
                width: 1,
                height: 1
            }
            return [text('laid'), shown(tile), text(`${name} for`), paid(cost)]
        }
        case SpecialistId.RainCeremony: {
            const tile: Picture = {
                kind: 'tile',
                art: waterArt(false),
                name: '',
                width: 1,
                height: 2
            }
            return [text('laid'), shown(tile), text('water for'), paid(cost)]
        }
        case SpecialistId.Herd:
            return [text('paid'), paid(cost), text('to the herd, which grew by 1')]
        case SpecialistId.Builder:
            return [
                text('paid'),
                paid(cost),
                text('· 2 of each craftsman’s cost go to the Builder’s card this turn')
            ]
        case SpecialistId.Nomads:
            return [text('paid'), paid(cost), text('· monuments may stand beside others this turn')]
    }
}

// The history passes over an End turn, but a list of steps to undo or redo has a line for it.
export function stepStory(action: GameAction): Story | undefined {
    return (
        actionStory(action) ??
        (isEndTurn(action)
            ? { playerId: action.playerId, parts: [text('ended the turn')], details: [] }
            : undefined)
    )
}

export function actionStory(action: GameAction): Story | undefined {
    const playerId = action.playerId
    if (isPlaceFirstMonument(action)) {
        return { playerId, parts: [text('raised a first monument')], details: [] }
    }
    if (isBid(action)) return { playerId, parts: [text('gave'), paid(action.amount)], details: [] }
    if (isPassBid(action)) {
        const metadata = action.metadata
        const place = metadata ? [text(`· plays ${ordinal(metadata.place)}`)] : []
        const payouts = (metadata?.payouts ?? []).filter((payout) => payout.cattle > 0)
        return {
            playerId,
            parts: [text(action.metadata?.forced ? 'could not give more' : 'passed'), ...place],
            details: [
                ...(metadata?.playOrder
                    ? [
                          [
                              text('Order of play'),
                              ...metadata.playOrder.map((id) => player(id, PlayerForm.Plaque))
                          ]
                      ]
                    : []),
                ...(payouts.length > 0
                    ? [
                          [
                              text('Plaques'),
                              ...payouts.flatMap((payout) => [
                                  payout.shadipinyiPlaque
                                      ? SHADIPINYI_PLAQUE
                                      : player(payout.playerId, PlayerForm.Plaque),
                                  paid(payout.cattle)
                              ])
                          ]
                      ]
                    : [])
            ]
        }
    }
    if (isChooseGod(action)) {
        const metadata = action.metadata
        const god = GODS[action.godId].name
        const card = metadata?.cardId ? technologyCard(metadata.cardId).type : undefined
        const others = metadata?.others ?? []
        return {
            playerId,
            lead: { kind: 'card', art: godArt(action.godId), name: '' },
            parts: [text('adores'), strong(god), ...requirementParts(metadata?.requirement)],
            details: [
                ...(metadata?.raised
                    ? [
                          [
                              text(
                                  `A monument rose from level ${metadata.raised.from} to ${ANYANWU_LEVEL}`
                              )
                          ]
                      ]
                    : []),
                ...(card
                    ? [
                          [
                              shown(craftsmanTile(card, '')),
                              text(`The ${CRAFTSMEN[card].name} technology came with him`),
                              ...(action.price !== undefined
                                  ? [text('· goods at'), paid(action.price)]
                                  : [])
                          ]
                      ]
                    : []),
                ...others.map((change) => [player(change.playerId), ...requirementParts(change)])
            ]
        }
    }
    if (isChooseSpecialist(action)) {
        const specialist = SPECIALISTS[action.specialistId].name
        return {
            playerId,
            lead: { kind: 'card', art: specialistArt(action.specialistId), name: '' },
            parts: [
                text('took the'),
                strong(specialist),
                ...requirementParts(action.metadata?.requirement)
            ],
            details: [specialistWork(action)]
        }
    }
    if (isUseSpecialist(action)) {
        return {
            playerId,
            lead: {
                kind: 'card',
                art: specialistArt(action.specialistId),
                name: SPECIALISTS[action.specialistId].name
            },
            parts: specialistWork(action),
            details: []
        }
    }
    if (isSetPrices(action)) {
        const changes = action.metadata?.changes ?? []
        return {
            playerId,
            parts: [text('set prices')],
            details: changes.map((change) => {
                const type = technologyCard(change.cardId).type
                return [
                    shown(craftsmanTile(type, '')),
                    text(CRAFTSMEN[type].good),
                    text(`${change.from} →`),
                    paid(change.to)
                ]
            })
        }
    }
    if (isBuildMonument(action)) {
        return {
            playerId,
            lead: playerId ? { kind: 'level', level: 1, playerId } : undefined,
            parts: [text('built a monument')],
            details: []
        }
    }
    if (isPlaceCraftsman(action)) {
        const metadata = action.metadata
        const craftsman = CRAFTSMEN[action.craftsmanType].name.toLowerCase()
        return {
            playerId,
            lead: craftsmanTile(action.craftsmanType, ''),
            parts: [
                text(/^[aeiou]/.test(craftsman) ? 'placed an' : 'placed a'),
                strong(craftsman),
                ...(metadata ? [text('for'), paid(metadata.cost)] : []),
                ...requirementParts(metadata?.requirement)
            ],
            details: action.price !== undefined ? [[text('Its goods at'), paid(action.price)]] : []
        }
    }
    if (isRaiseMonument(action)) {
        const metadata = action.metadata
        if (!metadata) return { playerId, parts: [text('raised a monument')], details: [] }
        const ownerId = metadata.ownerId ?? playerId
        return {
            playerId,
            lead: ownerId ? { kind: 'level', level: metadata.level, playerId: ownerId } : undefined,
            parts: [
                text('raised'),
                ...(metadata.ownerId
                    ? [player(metadata.ownerId, PlayerForm.Possessive), text('monument')]
                    : []),
                text(`to level ${metadata.level} with`),
                ...metadata.deliveries.map((delivery) => goodTile(delivery.type)),
                text('for'),
                paid(metadata.cost - (metadata.fromPlaque ?? 0))
            ],
            details:
                metadata.hubFees > 0 && metadata.hubFeesToPlayerId === undefined
                    ? [[paid(metadata.hubFees), text('of it in hub fees')]]
                    : []
        }
    }
    if (isCollectRevenues(action)) {
        return {
            parts: [text('Revenues')],
            details: [],
            shares: (action.metadata?.revenues ?? []).map((revenue) => ({
                playerId: revenue.playerId,
                cattle: revenue.fromCards + revenue.income,
                income: revenue.income,
                fromCards: revenue.fromCards,
                fromEngai: revenue.fromEngai ?? 0
            }))
        }
    }
    if (isCompareMythologies(action)) {
        const winnerId = action.metadata?.winnerId
        return winnerId
            ? { playerId: winnerId, parts: [text('has met their VR and wins')], details: [] }
            : undefined
    }
    return undefined
}

function partText(part: StoryPart, nameOf: NameOf): string {
    switch (part.kind) {
        case 'text':
            return part.text
        case 'cattle':
            return cattle(part.count)
        case 'picture':
            return part.picture.kind === 'level' ? '' : part.picture.name
        case 'requirement':
            return `VR ${part.from} → ${part.to}`
        case 'plaque':
            return part.name
        case 'player':
            return part.form === PlayerForm.Possessive
                ? `${nameOf(part.playerId)}’s`
                : nameOf(part.playerId)
    }
}

function rowText(parts: readonly StoryPart[], nameOf: NameOf): string {
    return parts
        .map((part) => partText(part, nameOf))
        .filter((value) => value !== '')
        .join(' ')
}

export function storyText(story: Story, nameOf: NameOf): string {
    const subject = story.playerId !== undefined ? `${nameOf(story.playerId)} ` : ''
    const shares = (story.shares ?? []).map((share) => `${nameOf(share.playerId)} ${share.cattle}`)
    return [
        `${subject}${rowText(story.parts, nameOf)}${shares.length > 0 ? `: ${list(shares)}` : ''}`,
        ...story.details.map((row) => rowText(row, nameOf))
    ].join('. ')
}

// Whether an action set down, raised or used pieces on the map.
export function isTracedOnMap(action: GameAction): boolean {
    return tracedPieces(action, () => []).length > 0
}

export function goodPieces(
    good: RitualGood,
    craftsmanSquares: (craftsmanId: string) => readonly CellId[]
): CellId[][] {
    return [
        [...craftsmanSquares(good.craftsmanId)],
        [good.resourceCell],
        ...(good.secondResourceCell !== undefined ? [[good.secondResourceCell]] : []),
        ...(good.input
            ? [[...craftsmanSquares(good.input.craftsmanId)], [good.input.resourceCell]]
            : [])
    ]
}

// The pieces an action happened on, each as the squares it covers, to outline on the map
// while history is shown. `craftsmanSquares` gives the squares a standing craftsman covers.
export function tracedPieces(
    action: GameAction,
    craftsmanSquares: (craftsmanId: string) => readonly CellId[]
): CellId[][] {
    if (isPlaceFirstMonument(action) || isBuildMonument(action)) return [[action.cell]]
    if (isPlaceCraftsman(action)) {
        return [craftsmanCells(action.craftsmanType, action.cell, action.turned)]
    }
    if (isRaiseMonument(action)) {
        const used = action.goods.flatMap((good) => goodPieces(good, craftsmanSquares))
        const pieces = new Map([[action.cell], ...used].map((cells) => [cells.join(), cells]))
        return [...pieces.values()]
    }
    if (isChooseGod(action)) return action.cell !== undefined ? [[action.cell]] : []
    if (isChooseSpecialist(action) || isUseSpecialist(action)) {
        return action.cells && action.cells.length > 0 ? [[...action.cells]] : []
    }
    return []
}
