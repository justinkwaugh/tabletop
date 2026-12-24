import { isCallGameAction, type GameAction } from '@tabletop/common'
import {
    AskKind,
    EffectKind,
    LossReason,
    PieceKind,
    RupeeReason,
    SpecialAction,
    TargetKind,
    UnitKind,
    bandEmpire,
    cardDefinition,
    isAnswerPlayer,
    isAskPlayer,
    isDeclineOffer,
    isAssassinate,
    isBribe,
    isBuyCard,
    isBuyGift,
    isCampaign,
    isCommerce,
    isCounterEspionage,
    isDeclareLoyalties,
    isDiscardCard,
    isEndTurn,
    isGiveRupees,
    isKeepCards,
    isLoseMinister,
    isPayDebt,
    isCylinder,
    isPlaceUnit,
    leavesUnits,
    isPlayCard,
    isRefreshMarket,
    isResolveTopple,
    isShedHand,
    isTakeRupee,
    isTax,
    isTopple,
    isTravel,
    isTrimTableau,
    type Ask,
    type Connection,
    type Effect,
    type Empire,
    type Mode,
    type Piece,
    type Region,
    type ResolveToppleMetadata,
    type SpyPlace,
    type Taking,
    type Target
} from '@tabletop/pax-pamir'

export type StoryPart =
    | string
    | { card: number }
    | { player: string; possessive?: boolean }
    | { rupees: number }
    | { empire: Empire }
    | { influence: Empire }
    | { region: Region }
    | { road: Connection }
    | { units: UnitKind; count: number; empire?: Empire; playerId?: string }
    | { mode: Mode }
    | { action: SpecialAction }
    | { called: GameAction }

export type StoryRow = StoryPart[]

export type Story = {
    playerId?: string
    main: StoryRow
    details: StoryRow[]
    // Told as a clipping from the newspapers.
    news?: ResolveToppleMetadata
}

const cube = (playerId: string, unit: UnitKind, count = 1): StoryPart => ({
    units: unit,
    count,
    playerId
})
const cylinder = (empire: Empire, unit: UnitKind, count = 1): StoryPart => ({
    units: unit,
    count,
    empire
})

export function listed(rows: readonly StoryRow[]): StoryRow {
    return rows.flatMap((row, index) => {
        if (index === 0) return row
        return [index === rows.length - 1 ? ' and ' : ', ', ...row]
    })
}

export function placeRow(place: SpyPlace): StoryRow {
    const empire = bandEmpire(place.cardId, place.post)
    if (empire === undefined) return [{ card: place.cardId }]
    return [{ card: place.cardId }, ' as ', { influence: empire }]
}

export function pieceRow(piece: Piece, playerId: string, empire?: Empire): StoryRow {
    switch (piece.kind) {
        case PieceKind.Army:
            return [
                empire ? cylinder(empire, UnitKind.Army) : 'an army',
                ' in ',
                { region: piece.region }
            ]
        case PieceKind.Road:
            return [
                empire ? cylinder(empire, UnitKind.Road) : 'a road',
                ' between ',
                { road: piece.connection }
            ]
        case PieceKind.Tribe:
            return [cube(playerId, UnitKind.Tribe), ' in ', { region: piece.region }]
        case PieceKind.Spy:
            return [
                cube(playerId, UnitKind.Spy),
                ' on ',
                ...placeRow({ cardId: piece.cardId, post: piece.post })
            ]
        case PieceKind.Gift:
            return ['the gift of ', { rupees: piece.gift }]
        case PieceKind.Card:
            return [{ card: piece.cardId }]
    }
}

const LOSS_WORDS: Record<LossReason, string> = {
    [LossReason.Loyalty]: ' to the change of loyalty',
    [LossReason.Overthrow]: ' to the overthrow',
    [LossReason.Debt]: ' to debt'
}

// Payments to the market are told with the price of what was bought, so they are left out here.
export function effectRows(effects: readonly Effect[], actorId: string | undefined): StoryRow[] {
    const named = (playerId: string, verb: string, own: string): StoryRow =>
        playerId === actorId ? [own] : [{ player: playerId }, ` ${verb}`]
    return effects.flatMap((effect): StoryRow[] => {
        switch (effect.kind) {
            case EffectKind.MarketRupees:
                return []
            case EffectKind.Regime:
                return [['The regime became ', { mode: effect.regime }]]
            case EffectKind.Loyalty:
                return [
                    [
                        ...named(effect.playerId, 'became loyal to ', 'Became loyal to '),
                        { empire: effect.empire }
                    ]
                ]
            case EffectKind.Rupees:
                return [rupeeRow(effect.playerId, effect.amount, effect.reason, actorId)].filter(
                    (row) => row.length > 0
                )
            case EffectKind.CardLost:
                return [
                    [
                        ...named(effect.playerId, 'lost ', 'Lost '),
                        { card: effect.cardId },
                        LOSS_WORDS[effect.reason]
                    ]
                ]
            case EffectKind.CardTakenBack:
                return [
                    [...named(effect.playerId, 'took back ', 'Took back '), { card: effect.cardId }]
                ]
            case EffectKind.PieceLost:
                return [
                    [
                        ...named(effect.playerId, 'gave up ', 'Gave up '),
                        ...pieceRow(effect.piece, effect.playerId),
                        LOSS_WORDS[effect.reason]
                    ]
                ]
            case EffectKind.Placed: {
                const cylinders = isCylinder(effect.unit)
                return [
                    [
                        'Placed ',
                        cylinders
                            ? cylinder(effect.empire, effect.unit, effect.count)
                            : cube(effect.playerId, effect.unit, effect.count),
                        effect.unit === UnitKind.Spy ? ' on ' : ' in ',
                        effect.unit === UnitKind.Spy
                            ? { card: effect.cardId }
                            : { region: effect.region }
                    ]
                ]
            }
            case EffectKind.Coup:
                return [
                    [
                        'Coup in ',
                        { region: effect.region },
                        ': ',
                        cube(effect.victimId, UnitKind.Tribe, effect.count),
                        ' became ',
                        cube(effect.playerId, UnitKind.Tribe, effect.count)
                    ]
                ]
            case EffectKind.Excused:
                return [
                    [
                        ...named(effect.playerId, 'was forgiven ', 'Was forgiven '),
                        { rupees: effect.rupees }
                    ]
                ]
        }
    })
}

function rupeeRow(
    playerId: string,
    amount: number,
    reason: RupeeReason,
    actorId: string | undefined
): StoryRow {
    const own = playerId === actorId
    const who: StoryRow = own ? [] : [{ player: playerId }, ' ']
    const verb = (word: string) => (own ? word.charAt(0).toUpperCase() + word.slice(1) : word)
    const rupees: StoryPart = { rupees: Math.abs(amount) }
    switch (reason) {
        case RupeeReason.Toll:
            return own ? [] : [...who, 'was paid ', rupees, ' for the tribes there']
        case RupeeReason.Leveraged:
            return [...who, `${verb('gained')} `, rupees, ' for a Leveraged card']
        case RupeeReason.Debt:
            return [...who, `${verb('paid back')} `, rupees, ' for a Leveraged card']
        case RupeeReason.Investment:
            return [...who, `${verb('gained')} `, rupees, ' by the British Favor']
        case RupeeReason.Bargain:
            return own ? [] : [...who, 'was paid ', rupees]
    }
}

function takingRow(takings: readonly Taking[]): StoryRow {
    return listed(
        takings.map(({ cardId, playerId, rupees }): StoryRow => [
            { rupees },
            ' from ',
            ...(playerId !== undefined
                ? [{ player: playerId }]
                : cardId !== undefined
                  ? [{ card: cardId }]
                  : [])
        ])
    )
}

export function askRow(ask: Ask): StoryRow {
    switch (ask.kind) {
        case AskKind.Card:
            return ['to sell ', { card: ask.cardId }, ' for ', { rupees: ask.rupees }]
        case AskKind.Toll:
            return [
                'to charge ',
                { rupees: ask.rupees },
                ' for a card played in ',
                { region: ask.region }
            ]
        case AskKind.Intel:
            return ['to share intel on ', { region: ask.region }]
    }
}

function strikesRow(targets: readonly Target[], defender: Empire, place: Region): StoryRow {
    const groups = new Map<string, { target: Target; count: number }>()
    for (const target of targets) {
        const key = target.kind === TargetKind.Road ? target.kind : JSON.stringify(target)
        const group = groups.get(key)
        if (group) group.count += 1
        else groups.set(key, { target, count: 1 })
    }
    return [
        'Eliminated ',
        ...listed(
            [...groups.values()].map(({ target, count }): StoryRow => {
                switch (target.kind) {
                    case TargetKind.Army:
                        return [cylinder(defender, UnitKind.Army, count)]
                    case TargetKind.Tribe:
                        return [cube(target.playerId, UnitKind.Tribe, count)]
                    case TargetKind.Road:
                        return [cylinder(defender, UnitKind.Road, count)]
                }
            })
        ),
        ' in ',
        { region: place }
    ]
}

function losses(targets: readonly Target[], empire: Empire): StoryRow[] {
    const count = targets.filter((target) => target.kind === TargetKind.Army).length
    return count === 0 ? [] : [['Lost ', cylinder(empire, UnitKind.Army, count), ' in the attack']]
}

export function actionStory(action: GameAction): Story | undefined {
    const playerId = action.playerId
    const story = (main: StoryRow, details: StoryRow[] = []): Story => ({
        ...(playerId ? { playerId } : {}),
        main,
        details
    })
    const effects = (metadata: { effects: Effect[] } | undefined) =>
        effectRows(metadata?.effects ?? [], playerId)

    if (isCallGameAction(action)) return { main: [{ called: action }], details: [] }
    if (isDeclareLoyalties(action)) {
        return {
            main: ['The loyalties were declared'],
            details: (action.metadata?.declared ?? []).map((each) => [
                { player: each.playerId },
                ' is loyal to ',
                { empire: each.empire }
            ])
        }
    }
    if (isBuyCard(action)) {
        const { price = 0, collected = 0 } = action.metadata ?? {}
        return story(
            [
                'Bought ',
                { card: action.cardId },
                ...(price > 0 ? [' for ', { rupees: price }] : [' for nothing'])
            ],
            [
                ...(collected > 0 ? [['Collected ', { rupees: collected }, ' lying on it']] : []),
                ...effects(action.metadata)
            ]
        )
    }
    if (isPlayCard(action)) {
        const toll = (action.metadata?.effects ?? [])
            .filter(
                (effect) =>
                    effect.kind === EffectKind.Rupees &&
                    effect.reason === RupeeReason.Toll &&
                    effect.playerId !== playerId
            )
            .reduce(
                (sum, effect) => (effect.kind === EffectKind.Rupees ? sum + effect.amount : sum),
                0
            )
        return story(
            [
                'Played ',
                { card: action.cardId },
                ' in ',
                { region: cardDefinition(action.cardId).region },
                ...(toll > 0 ? [' for ', { rupees: toll }] : [])
            ],
            effects(action.metadata)
        )
    }
    if (isDiscardCard(action)) {
        return story(['Discarded ', { card: action.cardId }], effects(action.metadata))
    }
    if (isTravel(action)) {
        const { legs } = action
        if (legs.length === 0) return story([{ action: SpecialAction.Travel }, ': no spy moved'])
        return story(
            [{ action: SpecialAction.Travel }, ' with ', { card: action.cardId }],
            legs.map((leg) => [
                ...(playerId ? [cube(playerId, UnitKind.Spy)] : []),
                ' from ',
                ...placeRow(leg.from),
                ' to ',
                ...placeRow(leg.to)
            ])
        )
    }
    if (isCounterEspionage(action)) {
        return story(
            [
                { action: SpecialAction.CounterEspionage },
                ' with ',
                { card: action.cardId },
                ...(action.removed.length === 0 ? [': no spy removed'] : [])
            ],
            action.removed.map((spy) => [
                'Removed ',
                cube(spy.playerId, UnitKind.Spy),
                ' from ',
                ...placeRow(spy)
            ])
        )
    }
    if (isBribe(action)) {
        return story(
            [
                { action: SpecialAction.Bribe },
                ': took ',
                { card: action.targetId },
                ...(action.metadata
                    ? [
                          ' from ',
                          { player: action.metadata.victimId },
                          ' for ',
                          { rupees: action.metadata.cost }
                      ]
                    : [])
            ],
            effects(action.metadata)
        )
    }
    if (isAssassinate(action)) {
        const victimId = action.metadata?.victimId
        return story(
            [
                { action: SpecialAction.Assassinate },
                ': discarded ',
                { card: action.targetId },
                ...(victimId === undefined
                    ? []
                    : victimId === playerId
                      ? [' from their own tableau']
                      : [' from ', { player: victimId, possessive: true }, ' tableau'])
            ],
            [
                ...(action.takePrize ? [['Kept the card as a Loyalty Prize']] : []),
                ...effects(action.metadata)
            ]
        )
    }
    if (isCommerce(action) || isTax(action)) {
        const name = isTax(action) ? SpecialAction.Tax : SpecialAction.Commerce
        return story([
            { action: name },
            ' with ',
            { card: action.cardId },
            ...(action.takings.length > 0
                ? [': took ', ...takingRow(action.takings)]
                : [': took nothing'])
        ])
    }
    if (isBuyGift(action)) {
        return story(
            [
                { action: SpecialAction.Gift },
                ': bought the ',
                { rupees: action.gift },
                ' gift',
                ...(action.metadata ? [' for ', { influence: action.metadata.empire }] : [])
            ],
            effects(action.metadata)
        )
    }
    if (isGiveRupees(action)) {
        return story([
            { action: SpecialAction.Gift },
            ': gave ',
            { rupees: action.rupees },
            ' to ',
            { player: action.receiverId }
        ])
    }
    if (isCampaign(action)) {
        const empire = action.metadata?.empire
        const { from, to, armies, targets = [], defender } = action
        const place = to ?? from
        return story(
            [
                { action: SpecialAction.Campaign },
                ' with ',
                { card: action.cardId },
                ...(from === undefined ? [': no army moved'] : [])
            ],
            [
                ...(empire && to !== undefined && from !== undefined && armies !== undefined
                    ? [
                          [
                              'Marched ',
                              cylinder(empire, UnitKind.Army, armies),
                              ' from ',
                              { region: from },
                              ' to ',
                              { region: to },
                              ...(action.metadata && action.metadata.baggage > 0
                                  ? [' for ', { rupees: action.metadata.baggage }]
                                  : [])
                          ]
                      ]
                    : []),
                ...(action.boosted ? [['Used the Russian Favor']] : []),
                ...(place !== undefined && defender !== undefined && targets.length > 0
                    ? [strikesRow(targets, defender, place)]
                    : []),
                ...(empire ? losses(targets, empire) : []),
                ...effects(action.metadata)
            ]
        )
    }
    if (isPlaceUnit(action)) {
        const placed = action.metadata?.placed
        const { moved, connection } = action
        if (placed && leavesUnits(action, placed)) {
            return story([
                `Left every ${isCylinder(placed.unit) ? 'cylinder' : 'cube'} in its place`
            ])
        }
        if (connection !== undefined) {
            return story([moved ? 'Moved a road to ' : 'Built a road, ', { road: connection }])
        }
        if (moved === undefined || playerId === undefined) return undefined
        const goal: StoryRow = placed
            ? placed.unit === UnitKind.Spy
                ? [' to ', { card: placed.cardId }]
                : [' to ', { region: cardDefinition(placed.cardId).region }]
            : [' to a gift']
        return story(['Moved ', ...pieceRow(moved, playerId), ...goal])
    }
    if (isPayDebt(action)) {
        return story(
            ['Gave up ', ...pieceRow(action.piece, playerId ?? ''), ' for a rupee of debt'],
            effects(action.metadata)
        )
    }
    if (isLoseMinister(action)) {
        return story(
            ['Lost ', { card: action.cardId }, ' to the overthrow'],
            effects(action.metadata)
        )
    }
    if (isTakeRupee(action)) {
        const source: StoryRow =
            action.fromPlayerId !== undefined
                ? [{ player: action.fromPlayerId }]
                : action.fromCardId !== undefined
                  ? [{ card: action.fromCardId }]
                  : []
        return story(['Took ', { rupees: 1 }, ' for two discards from ', ...source])
    }
    if (isKeepCards(action)) {
        return story(
            action.cardIds.length === 0
                ? ['Kept no cards']
                : ['Kept ', ...listed(action.cardIds.map((card) => [{ card }]))],
            effects(action.metadata)
        )
    }
    if (isShedHand(action)) {
        if (action.cardIds.length === 0) return story(['Kept the whole hand'])
        return story(
            ['Discarded ', ...listed(action.cardIds.map((card) => [{ card }])), ' from hand'],
            effects(action.metadata)
        )
    }
    if (isTrimTableau(action)) {
        return story(
            ['Discarded ', { card: action.cardId }, ' to fit the tableau'],
            effects(action.metadata)
        )
    }
    if (isAskPlayer(action) && action.metadata) {
        return story(
            ['Accepted the offer of ', { player: action.ask.playerId }, ' ', ...askRow(action.ask)],
            effects(action.metadata)
        )
    }
    if (isAskPlayer(action)) {
        return story(['Asked ', { player: action.ask.playerId }, ' ', ...askRow(action.ask)])
    }
    if (isDeclineOffer(action)) {
        return story([
            'Declined the offer of ',
            { player: action.ask.playerId },
            ' ',
            ...askRow(action.ask)
        ])
    }
    if (isAnswerPlayer(action)) {
        return story(
            [
                action.agreed ? 'Agreed' : 'Refused',
                ...(action.asking === undefined
                    ? []
                    : [', but offered to settle for ', { rupees: action.asking }])
            ],
            effects(action.metadata)
        )
    }
    if (isEndTurn(action)) {
        const lapsed = action.metadata?.lapsed ?? []
        const rows = effects(action.metadata)
        if (lapsed.length === 0 && rows.length === 0) return undefined
        return story(
            lapsed.length > 0
                ? [...listed(lapsed.map((card) => [{ card }])), ' slipped off the market']
                : ['Ended the turn'],
            rows
        )
    }
    if (isRefreshMarket(action)) {
        const topples = (action.metadata?.drawn ?? []).filter(isTopple)
        if (topples.length === 0) return undefined
        return { main: [{ card: topples[0] ?? 0 }, ' came to the market'], details: [] }
    }
    if (isResolveTopple(action) && action.metadata) {
        const { buyerId, empire } = action.metadata
        return {
            playerId: buyerId,
            main: empire
                ? ['The Topple found ', { empire }, ' supreme']
                : ['The Topple failed: no empire was supreme'],
            details: effects(action.metadata),
            news: action.metadata
        }
    }
    return undefined
}
