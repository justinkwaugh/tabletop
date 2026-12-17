import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { CardUse, Era, WaterworkKind } from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import { homeland, neighbours, type HexId } from '../components/map.js'
import { NATIONS, NationId } from '../components/nations.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { ERIDU_BUDGET, digPath, pathBlock, pathCost, type DiggingBudget } from '../model/canals.js'
import {
    barahshumOwnerId,
    build,
    canAffordCard,
    canRaiseMoney,
    crewDiggingBudget,
    crewOf,
    developmentOf,
    eriduDiggerId,
    finishStateTurn,
    hire,
    monarchOf,
    needsCrew,
    payForCard,
    placementBlock,
    revolt,
    turnKingdomId
} from '../model/development.js'
import {
    NationStatus,
    RequestKind,
    type HydratedUrGameState,
    type PumpRequest
} from '../model/gameState.js'
import { startDevelopment } from '../model/rounds.js'
import { assimilate, assimilationRange, nationController } from '../model/nations.js'
import { dissolveNation } from '../model/technology.js'

const PlayerAction = Type.Omit(GameAction, ['playerId'])

const Dawn = Type.Object({
    era: Type.Enum(Era),
    crewsLeft: Type.Array(Type.Object({ kingdomId: Type.Enum(KingdomId), crewId: Type.String() })),
    dissolved: Type.Array(Type.Enum(NationId))
})

// The state whose turn it is, when the given player is its monarch.
function ruledTurnKingdom(state: HydratedUrGameState, playerId: string): KingdomId | undefined {
    if (state.machineState !== MachineState.StateTurn) return undefined
    const kingdomId = turnKingdomId(state)
    return state.kingdom(kingdomId).monarchId === playerId ? kingdomId : undefined
}

export type PayTributeMetadata = Type.Static<typeof PayTributeMetadata>
export const PayTributeMetadata = Type.Object({
    order: Type.Array(Type.Enum(KingdomId)),
    tributes: Type.Array(
        Type.Object({
            nationId: Type.Enum(NationId),
            amount: Type.Integer({ minimum: 0 }),
            playerId: Type.Optional(Type.String()),
            kingdomId: Type.Optional(Type.Enum(KingdomId))
        })
    )
})

export type PayTribute = Type.Static<typeof PayTribute>
export const PayTribute = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.PayTribute),
            metadata: Type.Optional(PayTributeMetadata)
        })
    ])
)

export const PayTributeValidator = Compile(PayTribute)

export function isPayTribute(action?: GameAction): action is PayTribute {
    return action?.type === ActionType.PayTribute
}

export class HydratedPayTribute extends HydratableAction<typeof PayTribute> implements PayTribute {
    declare type: ActionType.PayTribute
    declare metadata?: PayTributeMetadata

    constructor(data: PayTribute) {
        super(data, PayTributeValidator)
    }

    // Development phase: tribute is paid, and the order of the active states is fixed.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        this.metadata = startDevelopment(state)
    }
}

export type DigCanalMetadata = Type.Static<typeof DigCanalMetadata>
export const DigCanalMetadata = Type.Object({
    canals: Type.Array(Type.String()),
    junctions: Type.Integer({ minimum: 0 })
})

export type DigCanal = Type.Static<typeof DigCanal>
export const DigCanal = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DigCanal),
            playerId: Type.String(),
            path: Type.Array(Type.String(), { minItems: 2 }),
            // The digging crew; Eridu digs without one.
            crewId: Type.Optional(Type.String()),
            metadata: Type.Optional(DigCanalMetadata)
        })
    ])
)

export const DigCanalValidator = Compile(DigCanal)

export function isDigCanal(action?: GameAction): action is DigCanal {
    return action?.type === ActionType.DigCanal
}

export function idleCrews(state: HydratedUrGameState, kingdomId: KingdomId) {
    if (developmentOf(state).building) return []
    return state.kingdom(kingdomId).crews.filter((crew) => !crew.dug)
}

export class HydratedDigCanal extends HydratableAction<typeof DigCanal> implements DigCanal {
    declare type: ActionType.DigCanal
    declare playerId: string
    declare path: HexId[]
    declare crewId?: string
    declare metadata?: DigCanalMetadata

    constructor(data: DigCanal) {
        super(data, DigCanalValidator)
    }

    // Digging canals: each crew digs one stretch a turn, before the state builds anything.
    // Eridu digs as a 2-crew before the states take their turns.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        let budget: DiggingBudget
        if (state.machineState === MachineState.EriduDigging) {
            assert(eriduDiggerId(state) === this.playerId, 'You do not dig for Eridu')
            assert(this.crewId === undefined, 'Eridu digs without a crew')
            budget = ERIDU_BUDGET
            developmentOf(state).eriduDone = true
        } else {
            const kingdomId = ruledTurnKingdom(state, this.playerId)
            assertExists(kingdomId, 'It is not your state’s turn')
            assertExists(this.crewId, 'Name the digging crew')
            assert(!developmentOf(state).building, 'Digging comes before building')
            const crew = crewOf(state, kingdomId, this.crewId)
            assert(!crew.dug, 'That crew has dug this turn')
            budget = crewDiggingBudget(crew)
            crew.dug = true
        }
        const block = pathBlock(state, this.path, budget)
        assert(block === undefined, `That canal cannot be dug: ${block}`)
        const { junctions } = pathCost(state, this.path)
        this.metadata = { canals: digPath(state, this.path), junctions }
    }
}

export type SkipEridu = Type.Static<typeof SkipEridu>
export const SkipEridu = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.SkipEridu), playerId: Type.String() })
    ])
)

export const SkipEriduValidator = Compile(SkipEridu)

export function isSkipEridu(action?: GameAction): action is SkipEridu {
    return action?.type === ActionType.SkipEridu
}

export class HydratedSkipEridu extends HydratableAction<typeof SkipEridu> implements SkipEridu {
    declare type: ActionType.SkipEridu
    declare playerId: string

    constructor(data: SkipEridu) {
        super(data, SkipEriduValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(eriduDiggerId(state) === this.playerId, 'You do not dig for Eridu')
        developmentOf(state).eriduDone = true
    }
}

export const BARAHSHUM_SEAT: HexId = homeland(NationId.Barahshum)[0]

export type DissolveBarahshumMetadata = Type.Static<typeof DissolveBarahshumMetadata>
export const DissolveBarahshumMetadata = Type.Object({ canal: Type.String() })

export type DissolveBarahshum = Type.Static<typeof DissolveBarahshum>
export const DissolveBarahshum = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DissolveBarahshum),
            playerId: Type.String(),
            // The neighbour of Barahshum the canal runs to.
            hexId: Type.String(),
            metadata: Type.Optional(DissolveBarahshumMetadata)
        })
    ])
)

export const DissolveBarahshumValidator = Compile(DissolveBarahshum)

export function isDissolveBarahshum(action?: GameAction): action is DissolveBarahshum {
    return action?.type === ActionType.DissolveBarahshum
}

export function barahshumTargets(state: HydratedUrGameState): HexId[] {
    return neighbours(BARAHSHUM_SEAT).filter(
        (hexId) => pathBlock(state, [BARAHSHUM_SEAT, hexId], { kind: 'barahshum' }) === undefined
    )
}

export class HydratedDissolveBarahshum
    extends HydratableAction<typeof DissolveBarahshum>
    implements DissolveBarahshum
{
    declare type: ActionType.DissolveBarahshum
    declare playerId: string
    declare hexId: HexId
    declare metadata?: DissolveBarahshumMetadata

    constructor(data: DissolveBarahshum) {
        super(data, DissolveBarahshumValidator)
    }

    // Barahshum: dissolving it digs one canal from its land to a neighbour, junctions free.
    // Its owner may do so in their settlement turn or before a state's turn; a state that has
    // assimilated it, in its own turn. In settlement it is not the turn's action: the player may
    // still buy, sell, bid or pass, and passed players get no new turn from it (4.6).
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(
            HydratedDissolveBarahshum.canDissolve(state, this.playerId),
            'You cannot dissolve Barahshum now'
        )
        const path = [BARAHSHUM_SEAT, this.hexId]
        const block = pathBlock(state, path, { kind: 'barahshum' })
        assert(block === undefined, `That canal cannot be dug: ${block}`)
        if (state.machineState === MachineState.BarahshumWindow) {
            developmentOf(state).barahshumAsked = true
        }
        dissolveNation(state, NationId.Barahshum)
        const [canal] = digPath(state, path)
        this.metadata = { canal }
    }

    static canDissolve(state: HydratedUrGameState, playerId: string): boolean {
        const barahshum = state.nation(NationId.Barahshum)
        if (barahshum.status === NationStatus.Dissolved) return false
        switch (state.machineState) {
            case MachineState.Settlement:
                return (
                    state.turnManager.currentTurn()?.playerId === playerId &&
                    barahshumOwnerId(state) === playerId
                )
            case MachineState.BarahshumWindow:
                return barahshumOwnerId(state) === playerId
            case MachineState.StateTurn: {
                const kingdomId = ruledTurnKingdom(state, playerId)
                return kingdomId !== undefined && barahshum.ownerKingdomId === kingdomId
            }
            default:
                return false
        }
    }
}

export type KeepBarahshum = Type.Static<typeof KeepBarahshum>
export const KeepBarahshum = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.KeepBarahshum), playerId: Type.String() })
    ])
)

export const KeepBarahshumValidator = Compile(KeepBarahshum)

export function isKeepBarahshum(action?: GameAction): action is KeepBarahshum {
    return action?.type === ActionType.KeepBarahshum
}

export class HydratedKeepBarahshum
    extends HydratableAction<typeof KeepBarahshum>
    implements KeepBarahshum
{
    declare type: ActionType.KeepBarahshum
    declare playerId: string

    constructor(data: KeepBarahshum) {
        super(data, KeepBarahshumValidator)
    }

    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(barahshumOwnerId(state) === this.playerId, 'You do not own Barahshum')
        developmentOf(state).barahshumAsked = true
    }
}

export type BuyCardMetadata = Type.Static<typeof BuyCardMetadata>
export const BuyCardMetadata = Type.Object({
    era: Type.Enum(Era),
    price: Type.Integer({ minimum: 0 }),
    fromMonarch: Type.Integer({ minimum: 0 }),
    dawn: Type.Optional(Dawn),
    crewId: Type.Optional(Type.String()),
    dissolved: Type.Array(Type.Enum(NationId)),
    // Building on another player's land waits for their permission.
    requested: Type.Boolean()
})

export type BuyCard = Type.Static<typeof BuyCard>
export const BuyCard = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuyCard),
            playerId: Type.String(),
            use: Type.Enum(CardUse),
            hexId: Type.Optional(Type.String()),
            metadata: Type.Optional(BuyCardMetadata)
        })
    ])
)

export const BuyCardValidator = Compile(BuyCard)

export function isBuyCard(action?: GameAction): action is BuyCard {
    return action?.type === ActionType.BuyCard
}

function waterworkKind(use: CardUse): WaterworkKind | undefined {
    switch (use) {
        case CardUse.Reservoir:
            return WaterworkKind.Reservoir
        case CardUse.Pump:
            return WaterworkKind.Pump
        case CardUse.Crew:
            return undefined
    }
}

// A pump on another player's land needs that player's permission.
function pumpRequest(
    state: HydratedUrGameState,
    kingdomId: KingdomId,
    kind: WaterworkKind,
    hexId: HexId,
    free: boolean
): PumpRequest | undefined {
    if (kind !== WaterworkKind.Pump) return undefined
    const landownerId = state.ownerOf(hexId)
    if (landownerId === undefined || landownerId === monarchOf(state, kingdomId)) return undefined
    return { kind: RequestKind.Pump, kingdomId, hexId, landownerId, free }
}

export class HydratedBuyCard extends HydratableAction<typeof BuyCard> implements BuyCard {
    declare type: ActionType.BuyCard
    declare playerId: string
    declare use: CardUse
    declare hexId?: HexId
    declare metadata?: BuyCardMetadata

    constructor(data: BuyCard) {
        super(data, BuyCardValidator)
    }

    // Constructing waterworks and hiring digging crews: the most primitive cards first, used at
    // once as a reservoir, a pump or a crew.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const kingdomId = ruledTurnKingdom(state, this.playerId)
        assertExists(kingdomId, 'It is not your state’s turn')
        assert(canAffordCard(state, kingdomId, this.use), 'The treasury cannot pay for that')
        const development = developmentOf(state)
        development.building = true
        const kind = waterworkKind(this.use)
        if (kind === undefined) {
            assert(this.hexId === undefined, 'A crew is not placed')
            const payment = payForCard(state, kingdomId, this.use)
            const { crew, dissolved } = hire(state, kingdomId, payment.era)
            this.metadata = { ...payment, crewId: crew.id, dissolved, requested: false }
            return
        }
        assertExists(this.hexId, 'Choose where to build')
        const block = placementBlock(state, kingdomId, kind, this.hexId)
        assert(block === undefined, `Cannot build there: ${block}`)
        const request = pumpRequest(state, kingdomId, kind, this.hexId, false)
        if (request) {
            development.request = request
            this.metadata = {
                era: state.era,
                price: 0,
                fromMonarch: 0,
                dissolved: [],
                requested: true
            }
            return
        }
        const payment = payForCard(state, kingdomId, this.use)
        build(state, kingdomId, kind, this.hexId, payment.era)
        this.metadata = { ...payment, dissolved: [], requested: false }
    }
}

export const CALAH_SEAT: HexId = 'D2'

export function calahSites(): HexId[] {
    return [CALAH_SEAT, ...neighbours(CALAH_SEAT)]
}

export type DissolveCalahMetadata = Type.Static<typeof DissolveCalahMetadata>
export const DissolveCalahMetadata = Type.Object({
    era: Type.Enum(Era),
    dawn: Type.Optional(Dawn),
    requested: Type.Boolean()
})

export type DissolveCalah = Type.Static<typeof DissolveCalah>
export const DissolveCalah = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DissolveCalah),
            playerId: Type.String(),
            kind: Type.Enum(WaterworkKind),
            hexId: Type.String(),
            metadata: Type.Optional(DissolveCalahMetadata)
        })
    ])
)

export const DissolveCalahValidator = Compile(DissolveCalah)

export function isDissolveCalah(action?: GameAction): action is DissolveCalah {
    return action?.type === ActionType.DissolveCalah
}

export class HydratedDissolveCalah
    extends HydratableAction<typeof DissolveCalah>
    implements DissolveCalah
{
    declare type: ActionType.DissolveCalah
    declare playerId: string
    declare kind: WaterworkKind
    declare hexId: HexId
    declare metadata?: DissolveCalahMetadata

    constructor(data: DissolveCalah) {
        super(data, DissolveCalahValidator)
    }

    // Calah: the state that owns it dissolves it for a free waterwork of the current card on
    // Calah's seat or a neighbouring area; the card is discarded.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const kingdomId = ruledTurnKingdom(state, this.playerId)
        assertExists(kingdomId, 'It is not your state’s turn')
        assert(HydratedDissolveCalah.owns(state, kingdomId), 'Your state does not own Calah')
        assert(calahSites().includes(this.hexId), 'Calah builds on or next to its seat')
        const block = placementBlock(state, kingdomId, this.kind, this.hexId)
        assert(block === undefined, `Cannot build there: ${block}`)
        const development = developmentOf(state)
        development.building = true
        // A pump on a player's land waits for their permission; Calah is dissolved only once
        // the waterwork is built, so a refusal leaves the state its nation (9.3: normal rules).
        const request = pumpRequest(state, kingdomId, this.kind, this.hexId, true)
        if (request) {
            development.request = request
            this.metadata = { era: state.era, requested: true }
            return
        }
        dissolveNation(state, NationId.Calah)
        const use = this.kind === WaterworkKind.Pump ? CardUse.Pump : CardUse.Reservoir
        const payment = payForCard(state, kingdomId, use, { free: true })
        build(state, kingdomId, this.kind, this.hexId, payment.era)
        this.metadata = {
            era: payment.era,
            ...(payment.dawn ? { dawn: payment.dawn } : {}),
            requested: false
        }
    }

    static owns(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
        const calah = state.nation(NationId.Calah)
        return calah.status === NationStatus.Assimilated && calah.ownerKingdomId === kingdomId
    }
}

export type ProposeAssimilationMetadata = Type.Static<typeof ProposeAssimilationMetadata>
export const ProposeAssimilationMetadata = Type.Object({ requested: Type.Boolean() })

export type ProposeAssimilation = Type.Static<typeof ProposeAssimilation>
export const ProposeAssimilation = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ProposeAssimilation),
            playerId: Type.String(),
            nationId: Type.Enum(NationId),
            price: Type.Integer({ minimum: 0 }),
            metadata: Type.Optional(ProposeAssimilationMetadata)
        })
    ])
)

export const ProposeAssimilationValidator = Compile(ProposeAssimilation)

export function isProposeAssimilation(action?: GameAction): action is ProposeAssimilation {
    return action?.type === ActionType.ProposeAssimilation
}

// Assimilating independent nations: from the third era, an owned nation the state does not
// already hold; the First Akkadians never.
export function assimilableNations(state: HydratedUrGameState, kingdomId: KingdomId): NationId[] {
    if (state.era < Era.Three) return []
    return state.nations
        .filter(
            (nation) =>
                NATIONS[nation.id].assimilable &&
                nation.status !== NationStatus.Dissolved &&
                (nation.ownerPlayerId !== undefined || nation.ownerKingdomId !== undefined) &&
                nation.ownerKingdomId !== kingdomId
        )
        .map((nation) => nation.id)
}

export class HydratedProposeAssimilation
    extends HydratableAction<typeof ProposeAssimilation>
    implements ProposeAssimilation
{
    declare type: ActionType.ProposeAssimilation
    declare playerId: string
    declare nationId: NationId
    declare price: number
    declare metadata?: ProposeAssimilationMetadata

    constructor(data: ProposeAssimilation) {
        super(data, ProposeAssimilationValidator)
    }

    // The state and the nation's owner agree a price between half and twice the treaty price,
    // paid from the treasury.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const kingdomId = ruledTurnKingdom(state, this.playerId)
        assertExists(kingdomId, 'It is not your state’s turn')
        assert(assimilableNations(state, kingdomId).includes(this.nationId), 'Not assimilable')
        const { min, max } = assimilationRange(this.nationId)
        assert(this.price >= min && this.price <= max, `The price lies between ${min} and ${max}`)
        assert(state.kingdom(kingdomId).treasury >= this.price, 'The treasury cannot pay that')
        const development = developmentOf(state)
        development.building = true
        const answeringPlayerId = nationController(state, this.nationId)
        assertExists(answeringPlayerId, 'Someone answers for the nation')
        if (answeringPlayerId === this.playerId) {
            assimilate(state, kingdomId, this.nationId, this.price)
            this.metadata = { requested: false }
            return
        }
        development.request = {
            kind: RequestKind.Assimilation,
            kingdomId,
            nationId: this.nationId,
            price: this.price,
            answeringPlayerId
        }
        this.metadata = { requested: true }
    }
}

export type AnswerRequestMetadata = Type.Static<typeof AnswerRequestMetadata>
export const AnswerRequestMetadata = Type.Object({
    era: Type.Optional(Type.Enum(Era)),
    price: Type.Optional(Type.Integer({ minimum: 0 })),
    dawn: Type.Optional(Dawn)
})

export type AnswerRequest = Type.Static<typeof AnswerRequest>
export const AnswerRequest = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.AnswerRequest),
            playerId: Type.String(),
            accept: Type.Boolean(),
            metadata: Type.Optional(AnswerRequestMetadata)
        })
    ])
)

export const AnswerRequestValidator = Compile(AnswerRequest)

export function isAnswerRequest(action?: GameAction): action is AnswerRequest {
    return action?.type === ActionType.AnswerRequest
}

export function requestAnswererId(state: HydratedUrGameState): string | undefined {
    const request = state.development?.request
    if (!request) return undefined
    return request.kind === RequestKind.Pump ? request.landownerId : request.answeringPlayerId
}

export class HydratedAnswerRequest
    extends HydratableAction<typeof AnswerRequest>
    implements AnswerRequest
{
    declare type: ActionType.AnswerRequest
    declare playerId: string
    declare accept: boolean
    declare metadata?: AnswerRequestMetadata

    constructor(data: AnswerRequest) {
        super(data, AnswerRequestValidator)
    }

    // A landowner may deny a pump on their land; a nation's owner may refuse the price.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(requestAnswererId(state) === this.playerId, 'Nothing awaits your answer')
        const development = developmentOf(state)
        const request = development.request
        assertExists(request, 'A request awaits an answer')
        delete development.request
        this.metadata = {}
        if (!this.accept) return
        if (request.kind === RequestKind.Assimilation) {
            assimilate(state, request.kingdomId, request.nationId, request.price)
            return
        }
        if (request.free) dissolveNation(state, NationId.Calah)
        const payment = payForCard(state, request.kingdomId, CardUse.Pump, { free: request.free })
        build(state, request.kingdomId, WaterworkKind.Pump, request.hexId, payment.era)
        this.metadata = {
            era: payment.era,
            price: payment.price,
            ...(payment.dawn ? { dawn: payment.dawn } : {})
        }
    }
}

export type EndStateTurn = Type.Static<typeof EndStateTurn>
export const EndStateTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({ type: Type.Literal(ActionType.EndStateTurn), playerId: Type.String() })
    ])
)

export const EndStateTurnValidator = Compile(EndStateTurn)

export function isEndStateTurn(action?: GameAction): action is EndStateTurn {
    return action?.type === ActionType.EndStateTurn
}

export class HydratedEndStateTurn
    extends HydratableAction<typeof EndStateTurn>
    implements EndStateTurn
{
    declare type: ActionType.EndStateTurn
    declare playerId: string

    constructor(data: EndStateTurn) {
        super(data, EndStateTurnValidator)
    }

    // Canal maintenance: a digging crew must be present at the end of the state's turn.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        const kingdomId = ruledTurnKingdom(state, this.playerId)
        assertExists(kingdomId, 'It is not your state’s turn')
        assert(!needsCrew(state, kingdomId), 'The state must hire a digging crew')
        finishStateTurn(state)
    }

    static canEnd(state: HydratedUrGameState, playerId: string): boolean {
        const kingdomId = ruledTurnKingdom(state, playerId)
        return kingdomId !== undefined && !needsCrew(state, kingdomId)
    }
}

export type RevoltMetadata = Type.Static<typeof RevoltMetadata>
export const RevoltMetadata = Type.Object({
    kingdomId: Type.Enum(KingdomId),
    sales: Type.Array(Type.Object({ hexId: Type.String(), price: Type.Integer({ minimum: 0 }) })),
    forfeited: Type.Integer({ minimum: 0 })
})

export type Revolt = Type.Static<typeof Revolt>
export const Revolt = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Revolt),
            playerId: Type.String(),
            metadata: Type.Optional(RevoltMetadata)
        })
    ])
)

export const RevoltValidator = Compile(Revolt)

export function isRevolt(action?: GameAction): action is Revolt {
    return action?.type === ActionType.Revolt
}

export class HydratedRevolt extends HydratableAction<typeof Revolt> implements Revolt {
    declare type: ActionType.Revolt
    declare playerId: string
    declare metadata?: RevoltMetadata

    constructor(data: Revolt) {
        super(data, RevoltValidator)
    }

    // Revolution: a monarch who cannot raise the money for the crew sells all the land they
    // can and forfeits all their money; the game ends after the next rainy season.
    apply(state: HydratedUrGameState, _context?: MachineContext) {
        assert(HydratedRevolt.mustRevolt(state, this.playerId), 'The crew can still be paid for')
        const kingdomId = turnKingdomId(state)
        const before = state.money(this.playerId)
        const sales = revolt(state, kingdomId)
        const forfeited = before + sales.reduce((total, sale) => total + sale.price, 0)
        finishStateTurn(state)
        this.metadata = { kingdomId, sales, forfeited }
    }

    static mustRevolt(state: HydratedUrGameState, playerId: string): boolean {
        const kingdomId = ruledTurnKingdom(state, playerId)
        return (
            kingdomId !== undefined &&
            needsCrew(state, kingdomId) &&
            !canAffordCard(state, kingdomId, CardUse.Crew) &&
            !canRaiseMoney(state, kingdomId)
        )
    }
}
