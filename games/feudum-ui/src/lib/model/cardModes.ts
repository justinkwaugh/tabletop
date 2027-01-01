import {
    ActionType,
    cardOf,
    cardTilesSpent,
    conquerOffers,
    defendVp,
    feastCover,
    feastOffers,
    guildActionOffers,
    harvestOffers,
    improveCovers,
    improveOffers,
    improveShortSpaces,
    influenceOffers,
    migrateOffers,
    moveOffers,
    reasonCardPlayRefused,
    reasonExploreRefused,
    reasonImproveRefused,
    reasonInfluenceRefused,
    reasonMigrateRefused,
    reasonPlayDefendRefused,
    reasonSpecialRefused,
    reasonTaxRefused,
    reinforcementsOffered,
    specialOffered,
    StartingSpaceIds,
    starveOffers,
    taxPreview,
    tendLandscapeCover,
    tendLandscapeOffers,
    type ActionCardKind,
    type CardPlayInput,
    type Good,
    type HydratedFeudumGameState,
    type ImproveOffer,
    type MigrateOffers,
    type TendLandscapeOffers,
    type TileId
} from '@tabletop/feudum'

export type CardAction =
    | ActionType.Migrate
    | ActionType.Move
    | ActionType.Influence
    | ActionType.Improve
    | ActionType.TendLandscape
    | ActionType.Explore
    | ActionType.Harvest
    | ActionType.Tax
    | ActionType.Conquer
    | ActionType.PlayDefend
    | ActionType.GuildAction
    | ActionType.Feast

export interface TurnContext {
    readonly state: HydratedFeudumGameState
    readonly playerId: string
    readonly nameOf: (playerId: string) => string
}

/** R-3.4 */
export type PrintedCost =
    | {
          readonly kind: 'good'
          readonly good: Good
          readonly count: number
          readonly barrel?: true
      }
    | { readonly kind: 'shillings'; readonly count: number }

export interface CardMode {
    readonly action: CardAction
    readonly label: string
    readonly shown?: string
    readonly cost?: PrintedCost
    readonly refusal?: string
    /** R-3.7 */
    readonly stuck?: true
}

/** R-3.4 */
export function printedCost(kind: ActionCardKind): string | undefined {
    const need = cardOf(kind).special.needs.find(
        (row) => row.kind === 'good' || row.kind === 'shillings' || row.kind === 'barrel-sulfur'
    )
    if (need?.kind === 'good') {
        return `1 ${need.good}`
    }
    if (need?.kind === 'barrel-sulfur') {
        return '1 barrel sulfur'
    }
    return need?.kind === 'shillings' ? `${need.shillings}s` : undefined
}

/** R-3.4 */
export function specialCost(kind: ActionCardKind): PrintedCost | undefined {
    const need = cardOf(kind).special.needs.find(
        (row) => row.kind === 'good' || row.kind === 'shillings' || row.kind === 'barrel-sulfur'
    )
    if (need?.kind === 'good') {
        return { kind: 'good', good: need.good, count: 1 }
    }
    if (need?.kind === 'barrel-sulfur') {
        return { kind: 'good', good: 'sulfur', count: 1, barrel: true }
    }
    return need?.kind === 'shillings' ? { kind: 'shillings', count: need.shillings } : undefined
}

function special(action: CardAction, kind: ActionCardKind, refusal: string | undefined): CardMode {
    const cost = printedCost(kind)
    const { name } = cardOf(kind).special
    const art = specialCost(kind)
    return {
        ...mode(action, cost ? `${name} · ${cost}` : name, refusal),
        ...(art ? { shown: name, cost: art } : {})
    }
}

export function migratable(
    { state, playerId }: Pick<TurnContext, 'state' | 'playerId'>,
    input: CardPlayInput
): MigrateOffers {
    return migrateOffers(cardTilesSpent(state, playerId, input), playerId)
}

function reasonMigrateModeRefused(
    { state, playerId }: TurnContext,
    input: CardPlayInput
): string | undefined {
    const { pawnsOff, pawnsOn, spaces, distantKinSpaces } = migratable({ state, playerId }, input)
    if (
        pawnsOn.length > 0 ||
        (pawnsOff.length > 0 && spaces.length + distantKinSpaces.length > 0)
    ) {
        return reasonCardPlayRefused(state, playerId, 'migrate', input)
    }
    return (
        reasonMigrateRefused(state, playerId, {
            ...input,
            pawn: pawnsOff[0],
            onto: { character: 'farmer', spaceId: spaces[0] ?? StartingSpaceIds[0] }
        }) ?? 'No pawn can migrate.'
    )
}

/** R-1.1, R-3.8-H1 */
function reasonInfluenceModeRefused(
    { state, playerId }: TurnContext,
    input: CardPlayInput
): string | undefined {
    const { spaces, markers, short } = influenceOffers(state, playerId)
    return reasonInfluenceRefused(state, playerId, {
        ...input,
        ...(short ? { spaceIds: spaces.slice(0, markers) } : {})
    })
}

/** R-3.9.1, R-4.3-H3 Judged once the input's own tiles are spent. */
export function improvable(
    { state, playerId }: Pick<TurnContext, 'state' | 'playerId'>,
    input: CardPlayInput
): readonly ImproveOffer[] {
    const paid = cardTilesSpent(state, playerId, input)
    return [...improveOffers(paid, playerId), ...improveCovers(paid, playerId)]
}

/** R-3.9.3, R-4.3-H3 */
export function tendable(
    { state, playerId }: Pick<TurnContext, 'state' | 'playerId'>,
    input: CardPlayInput
): TendLandscapeOffers {
    const paid = cardTilesSpent(state, playerId, input)
    return tendLandscapeCover(paid, playerId) ?? tendLandscapeOffers(paid, playerId)
}

function reasonImproveModeRefused(context: TurnContext, input: CardPlayInput): string | undefined {
    const { state, playerId } = context
    const refused = reasonCardPlayRefused(state, playerId, 'improve', input)
    if (refused || improvable(context, input).length > 0) {
        return refused
    }
    const [short] = improveShortSpaces(state, playerId)
    const spaceId = short ?? state.ruledSpaceIds(playerId)[0]
    if (!spaceId) {
        return 'You rule no location to improve.'
    }
    return (
        reasonImproveRefused(state, playerId, { ...input, spaceId }) ??
        'No location can be improved.'
    )
}

/** R-3.4, R-4.3-H3 */
function tendOffered({ state, playerId }: TurnContext, input: CardPlayInput): boolean {
    const paid = cardTilesSpent(state, playerId, input)
    return (
        specialOffered(paid, playerId, 'improve') ||
        tendLandscapeCover(paid, playerId) !== undefined
    )
}

function reasonTendModeRefused(context: TurnContext, input: CardPlayInput): string | undefined {
    const { state, playerId } = context
    const refused = reasonCardPlayRefused(state, playerId, 'improve', input)
    if (refused) {
        return refused
    }
    if (!tendOffered(context, input)) {
        return reasonSpecialRefused(state, playerId, 'improve')
    }
    const { tiles, spaceIds } = tendable(context, input)
    if (tiles.length === 0) {
        return 'You hold no collected tile.'
    }
    return spaceIds.length === 0 ? 'You are serf on no space without a landscape.' : undefined
}

function reasonOfOffers(
    { state, playerId }: TurnContext,
    kind: ActionCardKind,
    input: CardPlayInput,
    none: string,
    hasOffers: () => boolean
): string | undefined {
    return reasonCardPlayRefused(state, playerId, kind, input) ?? (hasOffers() ? undefined : none)
}

/** R-3.7 */
function moveMode({ state, playerId }: TurnContext, input: CardPlayInput): CardMode {
    const { printedName } = cardOf('move')
    const refused = reasonCardPlayRefused(state, playerId, 'move', input)
    const moves = moveOffers(state, playerId).pieces.some(
        ({ pinned, ways }) => !pinned && ways.length > 0
    )
    return refused || moves
        ? mode(ActionType.Move, printedName, refused)
        : { ...mode(ActionType.Move, printedName, 'Nothing of yours can move.'), stuck: true }
}

function firstOfferReason(
    offers: readonly { readonly reason?: string }[],
    none: string
): string | undefined {
    return offers.some(({ reason }) => !reason)
        ? undefined
        : (offers.find(({ reason }) => reason)?.reason ?? none)
}

/** R-3.16, R-4.3-H3 */
export function feastTiles(
    { state, playerId }: Pick<TurnContext, 'state' | 'playerId'>,
    input: CardPlayInput
): readonly TileId[] {
    return feastCover(cardTilesSpent(state, playerId, input), playerId)?.tileIds ?? []
}

/**
 * R-3.16, R-4.3-H3 A tile's sulfur goes into the empty barrel: the tile named or, to judge what a
 * feast could be, any that could.
 */
export function feastInput(
    context: Pick<TurnContext, 'state' | 'playerId'>,
    input: CardPlayInput,
    named?: TileId
): CardPlayInput {
    const tiles = feastTiles(context, input)
    const tileId = named === undefined ? tiles[0] : tiles.find((one) => one === named)
    return tileId
        ? {
              ...input,
              wildTiles: [
                  ...(input.wildTiles ?? []),
                  { tileId, good: 'sulfur', sulfurToBarrel: true }
              ]
          }
        : input
}

/** R-3.4, R-4.3-H3 */
function feastOffered(context: TurnContext, input: CardPlayInput): boolean {
    const { state, playerId } = context
    return specialOffered(
        cardTilesSpent(state, playerId, feastInput(context, input)),
        playerId,
        'guild'
    )
}

function reasonFeastModeRefused(context: TurnContext, input: CardPlayInput): string | undefined {
    const { state, playerId } = context
    const refused = reasonCardPlayRefused(state, playerId, 'guild', input)
    if (refused) {
        return refused
    }
    return feastOffered(context, input)
        ? firstOfferReason(
              feastOffers(state, playerId, feastInput(context, input)),
              'No one to feast with.'
          )
        : reasonSpecialRefused(state, playerId, 'guild')
}

/** R-3.12.1, R-3.12-H1 */
function taxLabel({ state, playerId }: TurnContext): string {
    return `Tax · +${taxPreview(state, playerId, { collect: false }).shillings}s`
}

/** R-3.12-H1 Either answer to Reinforcements opens the mode. */
function reasonTaxModeRefused(
    { state, playerId }: TurnContext,
    input: CardPlayInput
): string | undefined {
    const answered = reinforcementsOffered(state, playerId) ? { ...input, collect: false } : input
    return reasonTaxRefused(state, playerId, answered)
}

type ModeRow = (context: TurnContext, input: CardPlayInput) => CardMode | undefined

function mode(action: CardAction, label: string, refusal: string | undefined): CardMode {
    return { action, label, ...(refusal ? { refusal } : {}) }
}

const Regular =
    (
        action: CardAction,
        kind: ActionCardKind,
        reason: (context: TurnContext, input: CardPlayInput) => string | undefined
    ): ModeRow =>
    (context, input) =>
        mode(action, cardOf(kind).printedName, reason(context, input))

/** R-3.4 */
const Special =
    (
        action: CardAction,
        kind: ActionCardKind,
        reason: (context: TurnContext, input: CardPlayInput) => string | undefined,
        offered: (context: TurnContext, input: CardPlayInput) => boolean = (context) =>
            specialOffered(context.state, context.playerId, kind)
    ): ModeRow =>
    (context, input) =>
        offered(context, input) ? special(action, kind, reason(context, input)) : undefined

/** R-3.5 Repeat has no modes of its own (R-3.15). */
const CardModes: Readonly<Record<ActionCardKind, readonly ModeRow[]>> = {
    migrate: [Regular(ActionType.Migrate, 'migrate', reasonMigrateModeRefused)],
    move: [moveMode],
    influence: [Regular(ActionType.Influence, 'influence', reasonInfluenceModeRefused)],
    improve: [
        Regular(ActionType.Improve, 'improve', reasonImproveModeRefused),
        Special(ActionType.TendLandscape, 'improve', reasonTendModeRefused, tendOffered)
    ],
    explore: [
        Regular(ActionType.Explore, 'explore', ({ state, playerId }, input) =>
            reasonExploreRefused(state, playerId, input)
        )
    ],
    harvest: [
        Regular(ActionType.Harvest, 'harvest', (context, input) =>
            reasonOfOffers(
                context,
                'harvest',
                input,
                'No farm under 10 goods.',
                () => harvestOffers(context.state, context.playerId).farms.length > 0
            )
        )
    ],
    tax: [
        (context, input) =>
            mode(ActionType.Tax, taxLabel(context), reasonTaxModeRefused(context, input))
    ],
    // R-3.13, R-3.13.2 Conquer's targets and Starve's are lit together: the target names the Action.
    conquer: [
        Regular(ActionType.Conquer, 'conquer', (context, input) =>
            reasonOfOffers(
                context,
                'conquer',
                input,
                'No target where you have a pawn or monster, nor a serf or subject where your Noble stands.',
                () =>
                    conquerOffers(context.state, context.playerId, input).length > 0 ||
                    starveOffers(context.state, context.playerId, input).length > 0
            )
        )
    ],
    defend: [
        (context, input) =>
            mode(
                ActionType.PlayDefend,
                `Play Defend · +${defendVp()} vp`,
                reasonPlayDefendRefused(context.state, context.playerId, input)
            )
    ],
    repeat: [],
    guild: [
        Regular(ActionType.GuildAction, 'guild', ({ state, playerId }, input) => {
            return (
                reasonCardPlayRefused(state, playerId, 'guild', input) ??
                firstOfferReason(guildActionOffers(state, playerId), 'No guild function is open.')
            )
        }),
        Special(ActionType.Feast, 'guild', reasonFeastModeRefused, feastOffered)
    ]
}

/** R-3.2, R-3.4 */
export function cardModes(
    context: TurnContext,
    kind: ActionCardKind,
    input: CardPlayInput
): readonly CardMode[] {
    return CardModes[kind].flatMap((row) => row(context, input) ?? [])
}

/** R-3.2 Not an auto stage: Forfeit stays a legal choice, so a press further on still sends. */
export function loneMode(modes: readonly CardMode[]): CardAction | undefined {
    const enabled = modes.filter(({ refusal }) => !refusal)
    return enabled.length === 1 ? enabled[0].action : undefined
}
