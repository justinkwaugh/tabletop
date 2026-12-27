import { isCallGameAction, type GameAction } from '@tabletop/common'
import {
    AskKind,
    Capability,
    EffectKind,
    KOH_I_NOOR_COST,
    LossReason,
    PieceKind,
    RECRUIT_COST,
    REGIME_CHANGE_COST,
    Region,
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
    isChangeRegime,
    isConscript,
    isConsolidate,
    isCommerce,
    isCounterEspionage,
    isDeclareLoyalties,
    isDiscardCard,
    isEndTurn,
    isFreePrisoner,
    isGiveUpPiece,
    isGiveRupees,
    isHideCard,
    isImprison,
    isKeepCards,
    isLoseMinister,
    isPayDebt,
    isPayKohINoor,
    isAnswerPlan,
    SUPPLY_RAID_COST,
    type SpecialPlan,
    isPayOverhead,
    isCylinder,
    isPlaceUnit,
    leavesUnits,
    isPlayCard,
    isRecruitSpy,
    isRecruitTribe,
    isRefreshMarket,
    isReinforce,
    isResolveTopple,
    isShedHand,
    isTakeBadal,
    isTakeRupee,
    isTax,
    isTerrorize,
    isTopple,
    isTravel,
    isTrimTableau,
    isWithdrawUnits,
    samePiece,
    type Ask,
    type Campaign,
    type Connection,
    type Effect,
    type Empire,
    type MapUnit,
    type Mode,
    type Piece,
    type ResolveToppleMetadata,
    type SpyPlace,
    type Taking,
    type Target,
    type Unit,
    ActionType
} from '@tabletop/pax-pamir'

export type StoryPart =
    | string
    | { card: number }
    | { player: string; possessive?: boolean }
    | { rupees: number }
    | { badal: number }
    | { empire: Empire }
    // An empire's name as an adjective, before influence or what else is named.
    | { influence: Empire; of?: string }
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

export function destinationRow(unit: Unit): StoryRow {
    switch (unit.kind) {
        case PieceKind.Army:
        case PieceKind.Tribe:
            return [{ region: unit.region }]
        case PieceKind.Road:
            return ['the road between ', { road: unit.connection }]
        case PieceKind.Spy:
            return [{ card: unit.cardId }]
    }
}

const LOSS_WORDS: Record<LossReason, string> = {
    [LossReason.Loyalty]: ' to the change of loyalty',
    [LossReason.Overthrow]: ' to the overthrow',
    [LossReason.Debt]: ' to debt',
    [LossReason.Headline]: ''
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
            case EffectKind.Badal:
                return [[...named(effect.playerId, 'took ', 'Took '), { badal: 1 }]]
            case EffectKind.Excused:
                return [
                    [
                        ...named(effect.playerId, 'was forgiven ', 'Was forgiven '),
                        { rupees: effect.rupees }
                    ]
                ]
            case EffectKind.Pool: {
                const count = Math.abs(effect.amount)
                return [
                    [
                        'The ',
                        { influence: effect.empire, of: 'reserve' },
                        ` ${effect.amount > 0 ? 'gained' : 'lost'} ${count} ${count === 1 ? 'cylinder' : 'cylinders'}`
                    ]
                ]
            }
            case EffectKind.Removed:
                return [['Removed ', ...unitsRow(effect.unit, effect.count)]]
            case EffectKind.SpiesLost:
                return [
                    [
                        ...named(effect.playerId, 'lost ', 'Lost '),
                        cube(effect.playerId, UnitKind.Spy, effect.count),
                        ' on ',
                        { card: effect.cardId }
                    ]
                ]
            case EffectKind.Awakened:
                return [
                    [
                        { player: effect.playerId, possessive: true },
                        ' ',
                        { card: effect.cardId },
                        ' became active'
                    ]
                ]
            case EffectKind.CapabilityLost:
                return [[...named(effect.playerId, 'lost ', 'Lost '), { card: effect.cardId }]]
            case EffectKind.Headline:
                return [[{ card: effect.cardId }, ' came to pass']]
            case EffectKind.HeadlineOver:
                return [[{ card: effect.cardId }, ' ended']]
        }
    })
}

// Units on the map of any side's.
export function unitsRow(unit: MapUnit, count: number): StoryRow {
    switch (unit.kind) {
        case PieceKind.Army:
            return [cylinder(unit.empire, UnitKind.Army, count), ' in ', { region: unit.region }]
        case PieceKind.Road:
            return [cylinder(unit.empire, UnitKind.Road, count), ' ', { road: unit.connection }]
        case PieceKind.Tribe:
            return [cube(unit.playerId, UnitKind.Tribe, count), ' in ', { region: unit.region }]
    }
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
        case RupeeReason.Headline:
            return [...who, `${verb(amount > 0 ? 'gained' : 'gave up')} `, rupees]
        case RupeeReason.Forfeit:
            return [...who, `${verb('paid')} `, rupees, ' all the same']
        case RupeeReason.KohINoor:
            return [...who, `${verb('paid')} `, rupees, ' for ', { card: Capability.KohINoor }]
        case RupeeReason.Pirates:
            return amount > 0
                ? [...who, `${verb('stole')} `, rupees, ' with pirates']
                : [...who, `${verb('lost')} `, rupees, ' to pirates']
    }
}

// The card an action was taken with, and the Wazir that lent it.
function throughRow(cardId: number, wazir: Region | undefined): StoryRow {
    return [
        ' with ',
        { card: cardId },
        ...(wazir === undefined ? [] : [' and the Wazir of ', { region: wazir }])
    ]
}

// Units bought together, those for one place counted.
function boughtRows(units: readonly Unit[], playerId: string, empire: Empire): StoryRow[] {
    const groups = new Map<string, { unit: Unit; count: number }>()
    for (const unit of units) {
        const key = JSON.stringify(unit)
        const group = groups.get(key)
        if (group) group.count += 1
        else groups.set(key, { unit, count: 1 })
    }
    return [...groups.values()].map(({ unit, count }): StoryRow => {
        switch (unit.kind) {
            case PieceKind.Army:
                return [cylinder(empire, UnitKind.Army, count), ' in ', { region: unit.region }]
            case PieceKind.Tribe:
                return [cube(playerId, UnitKind.Tribe, count), ' in ', { region: unit.region }]
            case PieceKind.Road:
                return [
                    cylinder(empire, UnitKind.Road, count),
                    ' between ',
                    { road: unit.connection }
                ]
            case PieceKind.Spy:
                return [cube(playerId, UnitKind.Spy, count), ' on ', { card: unit.cardId }]
        }
    })
}

function spentRows(badal: number | undefined): StoryRow[] {
    return badal === undefined ? [] : [['Spent ', { badal }]]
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

function strikesRow(
    targets: readonly Target[],
    defender: Empire,
    place: Region,
    verb = 'Eliminated'
): StoryRow {
    const groups = new Map<string, { target: Target; count: number }>()
    for (const target of targets) {
        const key = target.kind === TargetKind.Road ? target.kind : JSON.stringify(target)
        const group = groups.get(key)
        if (group) group.count += 1
        else groups.set(key, { target, count: 1 })
    }
    return [
        `${verb} `,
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

// Armies, and the tribes that fight beside them.
function forceRow(
    empire: Empire,
    playerId: string | undefined,
    { armies, tribes }: { armies: number; tribes: number }
): StoryRow {
    return listed([
        ...(armies > 0 ? [[cylinder(empire, UnitKind.Army, armies)]] : []),
        ...(tribes > 0 && playerId ? [[cube(playerId, UnitKind.Tribe, tribes)]] : [])
    ])
}

function losses({ playerId, targets = [], metadata }: Campaign, empire: Empire): StoryRow[] {
    const armies = targets.filter((target) => target.kind === TargetKind.Army).length
    const { fallen = { armies, tribes: 0 } } = metadata ?? {}
    return fallen.armies + fallen.tribes === 0
        ? []
        : [['Lost ', ...forceRow(empire, playerId, fallen), ' in the attack']]
}

// What a player is about to do, in words that follow "to", and whose card they do it to.
export function planRow(plan: SpecialPlan, empire: Empire, whose: StoryRow = []): StoryRow {
    switch (plan.type) {
        case ActionType.Travel:
            return listed(
                plan.legs.map((leg) => [
                    'move ',
                    cube(plan.playerId, UnitKind.Spy),
                    ' from ',
                    ...placeRow(leg.from),
                    ' to ',
                    ...placeRow(leg.to)
                ])
            )
        case ActionType.CounterEspionage:
            return listed(
                plan.removed.map((spy) => [
                    'remove ',
                    cube(spy.playerId, UnitKind.Spy),
                    ' from ',
                    ...placeRow(spy)
                ])
            )
        case ActionType.Bribe:
            return ['bribe away ', ...whose, { card: plan.targetId }]
        case ActionType.Assassinate:
            return [
                'assassinate ',
                ...whose,
                { card: plan.targetId },
                ...(plan.takePrize ? [' and keep it as a Loyalty Prize'] : [])
            ]
        case ActionType.Campaign: {
            const { from, to, armies = 0, tribes = 0, targets = [], defender } = plan
            const place = to ?? from
            const force = forceRow(empire, plan.playerId, { armies, tribes })
            return listed([
                ...(from !== undefined && to !== undefined
                    ? [['march ', ...force, ' from ', { region: from }, ' to ', { region: to }]]
                    : []),
                ...(place !== undefined && defender !== undefined && targets.length > 0
                    ? [strikesRow(targets, defender, place, 'eliminate')]
                    : [])
            ])
        }
    }
}

const SPECIAL_OF_PLAN: Record<SpecialPlan['type'], SpecialAction> = {
    [ActionType.Travel]: SpecialAction.Travel,
    [ActionType.CounterEspionage]: SpecialAction.CounterEspionage,
    [ActionType.Bribe]: SpecialAction.Bribe,
    [ActionType.Assassinate]: SpecialAction.Assassinate,
    [ActionType.Campaign]: SpecialAction.Campaign
}

function planToolRow(plan: SpecialPlan): StoryRow {
    const wazir = 'wazir' in plan ? plan.wazir : undefined
    return [{ action: SPECIAL_OF_PLAN[plan.type] }, ...throughRow(plan.cardId, wazir)]
}

function isHeldUp(action: GameAction): action is GameAction & SpecialPlan {
    const special =
        isTravel(action) ||
        isCounterEspionage(action) ||
        isBribe(action) ||
        isAssassinate(action) ||
        isCampaign(action)
    return special && action.heldUp === true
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
                action.sabotaged ? 'Bought and sabotaged ' : 'Bought ',
                { card: action.cardId },
                ...(price > 0 ? [' for ', { rupees: price }] : [' for nothing']),
                ...(action.augments === undefined
                    ? []
                    : [' and gave ', { card: action.augments }, ' a star'])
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
    if (isHeldUp(action)) return story([...planToolRow(action), ': waited for an answer'])
    if (isTravel(action)) {
        const { legs } = action
        const through = throughRow(action.cardId, action.wazir)
        if (legs.length === 0) {
            return story([
                { action: SpecialAction.Travel },
                ...(action.wazir ? through : []),
                ': no spy moved'
            ])
        }
        return story(
            [{ action: SpecialAction.Travel }, ...through],
            [
                ...spentRows(action.badal),
                ...legs.map((leg) => [
                    ...(playerId ? [cube(playerId, UnitKind.Spy)] : []),
                    ' from ',
                    ...placeRow(leg.from),
                    ' to ',
                    ...placeRow(leg.to)
                ])
            ]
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
            [
                ...spentRows(action.badal),
                ...action.removed.map((spy) => [
                    'Removed ',
                    cube(spy.playerId, UnitKind.Spy),
                    ' from ',
                    ...placeRow(spy)
                ]),
                ...effects(action.metadata)
            ]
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
                ...(action.refugeId === undefined
                    ? []
                    : [['The spy escaped to ', { card: action.refugeId }]]),
                ...effects(action.metadata)
            ]
        )
    }
    if (isCommerce(action) || isTax(action)) {
        const name = isTax(action) ? SpecialAction.Tax : SpecialAction.Commerce
        return story(
            [
                { action: name },
                ' with ',
                { card: action.cardId },
                ...(action.takings.length > 0
                    ? [': took ', ...takingRow(action.takings)]
                    : [': took nothing'])
            ],
            [...spentRows(action.badal), ...effects(action.metadata)]
        )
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
        return story(
            [
                { action: SpecialAction.Gift },
                ': gave ',
                { rupees: action.rupees },
                ' to ',
                { player: action.receiverId }
            ],
            [...spentRows(action.badal), ...effects(action.metadata)]
        )
    }
    if (isCampaign(action)) {
        const empire = action.metadata?.empire
        const { from, to, armies = 0, tribes = 0, targets = [], defender } = action
        const place = to ?? from
        return story(
            [
                { action: SpecialAction.Campaign },
                ...throughRow(action.cardId, action.wazir),
                ...(from === undefined ? [': no army moved'] : [])
            ],
            [
                ...(empire && to !== undefined && from !== undefined
                    ? [
                          [
                              'Marched ',
                              ...forceRow(empire, playerId, { armies, tribes }),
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
                ...spentRows(action.badal),
                ...(action.boosted ? [['Used the Russian Favor']] : []),
                ...(place !== undefined && defender !== undefined && targets.length > 0
                    ? [strikesRow(targets, defender, place)]
                    : []),
                ...(empire ? losses(action, empire) : []),
                ...effects(action.metadata)
            ]
        )
    }
    if (isConsolidate(action) && action.metadata && playerId) {
        const { cost, empire } = action.metadata
        return story(
            [
                { action: SpecialAction.Consolidate },
                ...throughRow(action.cardId, action.wazir),
                ' for ',
                { rupees: cost }
            ],
            [
                ...spentRows(action.badal),
                ...boughtRows(action.units, playerId, empire).map((row) => ['Bought ', ...row]),
                ...effects(action.metadata)
            ]
        )
    }
    if (isChangeRegime(action)) {
        return story(
            [
                { action: SpecialAction.RegimeChange },
                ...throughRow(action.cardId, action.wazir),
                ' for ',
                { rupees: REGIME_CHANGE_COST }
            ],
            effects(action.metadata)
        )
    }
    if (isPlaceUnit(action)) {
        const placed = action.metadata?.placed
        const { moved, connection } = action
        const to = action.metadata?.to
        if (to && moved && playerId) {
            return samePiece(moved, to)
                ? story(['Left ', ...pieceRow(moved, playerId), ' in its place'])
                : story(['Moved ', ...pieceRow(moved, playerId), ' to ', ...destinationRow(to)])
        }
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
        const capability = action.metadata?.capability
        return story([
            'Took ',
            { rupees: 1 },
            ...(capability === undefined
                ? [' for two discards']
                : [' with ', { card: capability }]),
            ' from ',
            ...source
        ])
    }
    if (isWithdrawUnits(action)) {
        return story(
            [
                ...(action.metadata ? [{ card: action.metadata.headline }, ': '] : []),
                'chose the units to go'
            ],
            effects(action.metadata)
        )
    }
    if (isReinforce(action)) {
        return story(
            action.count === 0
                ? ['Put no army in ', { region: Region.Persia }]
                : [
                      'Put ',
                      `${action.count} ${action.count === 1 ? 'army' : 'armies'} in `,
                      { region: Region.Persia }
                  ],
            effects(action.metadata)
        )
    }
    if (isGiveUpPiece(action)) {
        return story(
            ['Gave up ', ...pieceRow(action.piece, playerId ?? '')],
            effects(action.metadata)
        )
    }
    if (isPayOverhead(action)) {
        return story(
            action.kept.length === 0
                ? ['Paid for no capability']
                : [
                      'Paid ',
                      { rupees: action.kept.length },
                      ' to keep ',
                      ...listed(action.kept.map((card) => [{ card }]))
                  ],
            // The payment is told above.
            effectRows(
                (action.metadata?.effects ?? []).filter(
                    (effect) => effect.kind !== EffectKind.Rupees || effect.playerId !== playerId
                ),
                playerId
            )
        )
    }
    if (isConscript(action)) {
        return story(
            [
                { card: Capability.Conscription },
                ': turned ',
                ...(playerId ? [cube(playerId, UnitKind.Tribe)] : []),
                ' in ',
                { region: action.region },
                ' into two armies'
            ],
            effects(action.metadata)
        )
    }
    if (isRecruitTribe(action)) {
        return story(
            [
                { card: Capability.GhilzaiOutreach },
                ': put ',
                ...(playerId ? [cube(playerId, UnitKind.Tribe)] : []),
                ' in ',
                { region: action.region },
                ' for ',
                { rupees: RECRUIT_COST }
            ],
            effects(action.metadata)
        )
    }
    if (isRecruitSpy(action)) {
        return story(
            [
                { card: Capability.SpyRecruiter },
                ': put ',
                ...(playerId ? [cube(playerId, UnitKind.Spy)] : []),
                ' on ',
                { card: action.targetId },
                ' for ',
                { rupees: RECRUIT_COST }
            ],
            effects(action.metadata)
        )
    }
    if (isHideCard(action)) {
        return story(
            [
                { card: Capability.Hiding },
                ': took ',
                { card: action.targetId },
                ' back in hand',
                ...(action.metadata ? [' for ', { rupees: action.metadata.cost }] : [])
            ],
            effectRows(
                (action.metadata?.effects ?? []).filter(
                    (effect) =>
                        effect.kind !== EffectKind.CardTakenBack ||
                        effect.cardId !== action.targetId
                ),
                playerId
            )
        )
    }
    if (isImprison(action)) {
        return story(
            [
                { card: Capability.Dungeon },
                ': imprisoned ',
                cube(action.spy.playerId, UnitKind.Spy),
                ' on ',
                { card: action.spy.cardId }
            ],
            effects(action.metadata)
        )
    }
    if (isFreePrisoner(action)) {
        return story(
            [
                'Let ',
                cube(action.prisonerId, UnitKind.Spy),
                ' out of the ',
                { card: Capability.Dungeon },
                ' onto ',
                { card: action.targetId }
            ],
            effects(action.metadata)
        )
    }
    if (isTerrorize(action)) {
        return story(
            [{ card: Capability.TerrorTactics }, ': destroyed ', ...takingRow(action.takings)],
            [
                [
                    'Took home ',
                    ...(playerId ? [cube(playerId, UnitKind.Spy)] : []),
                    ' on ',
                    ...placeRow(action.spy)
                ],
                ...effects(action.metadata)
            ]
        )
    }
    if (isPayKohINoor(action)) {
        return story(
            ['Paid ', { rupees: KOH_I_NOOR_COST }, ' for ', { card: Capability.KohINoor }],
            effects(action.metadata)
        )
    }
    if (isTakeBadal(action)) {
        return story(
            action.fromPlayerId === undefined
                ? ['Took no Badal token']
                : ['Took ', { badal: 1 }, ' from ', { player: action.fromPlayerId }],
            effects(action.metadata)
        )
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
    if (isAnswerPlan(action) && action.metadata) {
        const { capability, plan, empire } = action.metadata
        if (!action.stopped) return story(['Did not use ', { card: capability }])
        return story(
            [{ card: capability }, ': stopped the ', { action: SPECIAL_OF_PLAN[plan.type] }],
            [
                [{ player: plan.playerId }, ' was to ', ...planRow(plan, empire)],
                action.spy
                    ? [
                          'Took back ',
                          ...(playerId ? [cube(playerId, UnitKind.Spy)] : []),
                          ' from ',
                          ...placeRow(action.spy)
                      ]
                    : ['Paid ', { rupees: SUPPLY_RAID_COST }],
                ...('badal' in plan && plan.badal !== undefined
                    ? [[{ player: plan.playerId }, ' spent ', { badal: plan.badal }, ' on it']]
                    : []),
                ...effects(action.metadata)
            ]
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
        const [topple] = (action.metadata?.drawn ?? []).filter(isTopple)
        const rows = effectRows(action.metadata?.effects ?? [], undefined)
        if (topple !== undefined) {
            return { main: [{ card: topple }, ' came to the market'], details: rows }
        }
        const [main, ...details] = rows
        return main && { main, details }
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
