import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { CRAFTSMEN, CraftsmanType, Price } from '../components/craftsmen.js'
import { GU_TECHNOLOGY_REQUIREMENT, GodId } from '../components/gods.js'
import type { CellId } from '../components/map.js'
import { levelVictoryPoints } from '../components/setup.js'
import { SpecialistId } from '../components/specialists.js'
import { ActionType } from '../definition/actions.js'
import {
    availableTechnologyCard,
    builderShare,
    craftsmanBlock,
    craftsmanIdAt,
    craftsmanSites,
    heldTechnology,
    placeableTypes,
    placementSetsPrice,
    siteBlock
} from '../model/craftsmen.js'
import { MainAction, type HydratedZimbabweGameState } from '../model/gameState.js'
import { buildBlock, monumentSites, nomadsActive, rebirthOpen } from '../model/monuments.js'
import { PowerAtWork, besideMonument, ritualPowers, sitePower } from '../model/powers.js'
import { tableOf } from '../model/range.js'
import { moveRequirementMarker, victoryRequirement } from '../model/requirements.js'
import {
    GoodDelivery,
    Ritual,
    RitualGood,
    raisableMonuments,
    raiseBlock,
    resourcesOf
} from '../model/ritual.js'
import { startNextTurn } from '../model/rounds.js'
import { PlayerAction, RequirementChange, hasTurn, turnOf } from './shared.js'

// The cards a monument could not have been built without.
export type BuildMonumentMetadata = Type.Static<typeof BuildMonumentMetadata>
export const BuildMonumentMetadata = Type.Object({ powers: Type.Array(PowerAtWork) })

export type BuildMonument = Type.Static<typeof BuildMonument>
export const BuildMonument = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildMonument),
            playerId: Type.String(),
            cell: Type.String(),
            metadata: Type.Optional(BuildMonumentMetadata)
        })
    ])
)

export const BuildMonumentValidator = Compile(BuildMonument)

export function isBuildMonument(action?: GameAction): action is BuildMonument {
    return action?.type === ActionType.BuildMonument
}

export class HydratedBuildMonument
    extends HydratableAction<typeof BuildMonument>
    implements BuildMonument
{
    declare type: ActionType.BuildMonument
    declare playerId: string
    declare cell: CellId
    declare metadata?: BuildMonumentMetadata

    constructor(data: BuildMonument) {
        super(data, BuildMonumentValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const turn = turnOf(state, this.playerId)
        const block = buildBlock(state, this.playerId)
        assert(block === undefined, block)
        const table = tableOf(state)
        assert(
            monumentSites(state, table.board).includes(this.cell),
            'A monument cannot stand there'
        )
        const powers: PowerAtWork[] = []
        if (rebirthOpen(state, this.playerId)) {
            powers.push({ godId: GodId.Oya, playerId: this.playerId })
        } else if (turn.monumentsBuilt.length > 0) {
            powers.push({ godId: GodId.Obatala, playerId: this.playerId })
        }
        if (nomadsActive(state) && besideMonument(state, this.cell, table.board)) {
            powers.push({ specialistId: SpecialistId.Nomads, playerId: this.playerId })
        }
        this.metadata = { powers }
        state.monuments.push({ cell: this.cell, playerId: this.playerId, level: 1 })
        turn.monumentsBuilt.push(this.cell)
        // Oya's monument follows the raising, which stays the turn's action.
        turn.mainAction ??= MainAction.Monument
        turn.started = true
    }

    static canBuild(state: HydratedZimbabweGameState, playerId: string): boolean {
        return buildBlock(state, playerId) === undefined
    }
}

export type PlaceCraftsmanMetadata = Type.Static<typeof PlaceCraftsmanMetadata>
export const PlaceCraftsmanMetadata = Type.Object({
    craftsmanId: Type.String(),
    cost: Type.Integer({ minimum: 0 }),
    // Cattle of the cost that went onto the Builder's card.
    toBuilder: Type.Integer({ minimum: 0 }),
    // Set when the craftsman brought a technology card with it.
    cardId: Type.Optional(Type.String()),
    requirement: Type.Optional(RequirementChange),
    powers: Type.Optional(Type.Array(PowerAtWork))
})

export type PlaceCraftsman = Type.Static<typeof PlaceCraftsman>
export const PlaceCraftsman = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceCraftsman),
            playerId: Type.String(),
            craftsmanType: Type.Enum(CraftsmanType),
            cell: Type.String(),
            turned: Type.Boolean(),
            price: Type.Optional(Price),
            metadata: Type.Optional(PlaceCraftsmanMetadata)
        })
    ])
)

export const PlaceCraftsmanValidator = Compile(PlaceCraftsman)

export function isPlaceCraftsman(action?: GameAction): action is PlaceCraftsman {
    return action?.type === ActionType.PlaceCraftsman
}

export class HydratedPlaceCraftsman
    extends HydratableAction<typeof PlaceCraftsman>
    implements PlaceCraftsman
{
    declare type: ActionType.PlaceCraftsman
    declare playerId: string
    declare craftsmanType: CraftsmanType
    declare cell: CellId
    declare turned: boolean
    declare price?: Price
    declare metadata?: PlaceCraftsmanMetadata

    constructor(data: PlaceCraftsman) {
        super(data, PlaceCraftsmanValidator)
    }

    // A craftsman of a type new to the player brings its technology card, taken from the top of
    // the stack, unless a god brought it before.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const turn = turnOf(state, this.playerId)
        const type = this.craftsmanType
        const block = craftsmanBlock(state, this.playerId, type)
        assert(block === undefined, `That craftsman cannot be placed: ${block}`)
        const site = siteBlock(state, type, this.cell, this.turned)
        assert(site === undefined, `A ${CRAFTSMEN[type].name} cannot stand there: ${site}`)
        const cost = CRAFTSMEN[type].cost
        const toBuilder = builderShare(state, type)
        const craftsmanId = craftsmanIdAt(type, this.cell)
        const powers: PowerAtWork[] = sitePower(state, this.playerId, type, this.cell, this.turned)
        if (toBuilder > 0) {
            powers.push({
                specialistId: SpecialistId.Builder,
                playerId: this.playerId,
                cattle: toBuilder
            })
        }
        this.metadata = { craftsmanId, cost, toBuilder, powers }
        const held = heldTechnology(state, this.playerId, type)
        if (!placementSetsPrice(state, this.playerId, type)) {
            assert(this.price === undefined, 'The price is set on the card you hold')
        } else if (held) {
            // Older games priced Ogun's card as it was taken, so their first Blacksmith may name
            // no price.
            held.price = this.price ?? held.price
            assertExists(held.price, 'The first craftsman of a type sets its price')
        } else {
            const card = availableTechnologyCard(state, type)
            assertExists(card, 'No technology card is left')
            assertExists(this.price, 'A new technology needs a price')
            const from = victoryRequirement(state, this.playerId)
            state.technologies.push({
                cardId: card.id,
                playerId: this.playerId,
                price: this.price,
                cattle: 0
            })
            moveRequirementMarker(state, this.playerId)
            if (
                state.adores(this.playerId, GodId.Gu) &&
                card.requirement !== GU_TECHNOLOGY_REQUIREMENT
            ) {
                powers.push({ godId: GodId.Gu, playerId: this.playerId })
            }
            this.metadata.cardId = card.id
            this.metadata.requirement = { from, to: victoryRequirement(state, this.playerId) }
        }
        state.getPlayerState(this.playerId).cattle -= cost
        if (toBuilder > 0) {
            const builder = state.specialist(SpecialistId.Builder)
            assertExists(builder, 'The Builder is at work')
            builder.cattle += toBuilder
        }
        state.craftsmen.push({
            id: craftsmanId,
            type,
            playerId: this.playerId,
            cell: this.cell,
            turned: this.turned
        })
        turn.craftsmenPlaced.push(craftsmanId)
        turn.mainAction = MainAction.Craftsmen
        turn.started = true
    }

    static canPlace(state: HydratedZimbabweGameState, playerId: string): boolean {
        if (!hasTurn(state, playerId)) return false
        const table = tableOf(state)
        return placeableTypes(state, playerId).some(
            (type) => craftsmanSites(state, type, table).length > 0
        )
    }
}

export type RaiseMonumentMetadata = Type.Static<typeof RaiseMonumentMetadata>
export const RaiseMonumentMetadata = Type.Object({
    level: Type.Integer({ minimum: 2, maximum: 5 }),
    victoryPoints: Type.Integer({ minimum: 0 }),
    cost: Type.Integer({ minimum: 0 }),
    hubFees: Type.Integer({ minimum: 0 }),
    // Qamata's player, when the hub fees went to that god's card and not to the stock.
    hubFeesToPlayerId: Type.Optional(Type.String()),
    toOvia: Type.Optional(Type.Integer({ minimum: 1 })),
    fromPlaque: Type.Optional(Type.Integer({ minimum: 1 })),
    // The monument's owner, when Yemoja's player raised it.
    ownerId: Type.Optional(Type.String()),
    powers: Type.Optional(Type.Array(PowerAtWork)),
    deliveries: Type.Array(GoodDelivery)
})

export type RaiseMonument = Type.Static<typeof RaiseMonument>
export const RaiseMonument = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.RaiseMonument),
            playerId: Type.String(),
            cell: Type.String(),
            goods: Type.Array(RitualGood, { minItems: 1, maxItems: 4 }),
            fromPlaque: Type.Optional(Type.Integer({ minimum: 1 })),
            metadata: Type.Optional(RaiseMonumentMetadata)
        })
    ])
)

export const RaiseMonumentValidator = Compile(RaiseMonument)

export function isRaiseMonument(action?: GameAction): action is RaiseMonument {
    return action?.type === ActionType.RaiseMonument
}

export class HydratedRaiseMonument
    extends HydratableAction<typeof RaiseMonument>
    implements RaiseMonument
{
    declare type: ActionType.RaiseMonument
    declare playerId: string
    declare cell: CellId
    declare goods: RitualGood[]
    declare fromPlaque?: number
    declare metadata?: RaiseMonumentMetadata

    constructor(data: RaiseMonument) {
        super(data, RaiseMonumentValidator)
    }

    // A ritual takes as many goods as the monument has levels. Each is paid for on its
    // craftsman's card, uses up a resource, and pays a fee for every hub it passes.
    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        const turn = turnOf(state, this.playerId)
        const monument = state.monumentAt(this.cell)
        const block = raiseBlock(state, this.playerId, monument)
        assert(block === undefined, `That monument cannot be raised: ${block}`)
        assertExists(monument, 'A monument stands there')
        const fromPlaque = this.fromPlaque ?? 0
        const assessment = new Ritual(state, this.playerId, monument).assess(this.goods, fromPlaque)
        assert(
            'deliveries' in assessment,
            'problem' in assessment ? assessment.problem : 'These goods cannot raise the monument'
        )
        const { deliveries, cost, hubFees, toOvia } = assessment
        const powers = ritualPowers(state, this.playerId, monument, this.goods, fromPlaque)
        state.getPlayerState(this.playerId).cattle -= cost - fromPlaque
        if (fromPlaque > 0) state.ekwensuPlaque = (state.ekwensuPlaque ?? 0) - fromPlaque
        for (const payment of deliveries.flatMap((delivery) => delivery.payments)) {
            state.technology(payment.cardId).cattle += payment.amount - payment.toOvia
        }
        const ovia = state.adoredGod(GodId.Ovia)
        if (ovia) ovia.cattle += toOvia
        const qamata = state.adoredGod(GodId.Qamata)
        if (qamata) qamata.cattle += hubFees
        for (const good of this.goods) {
            for (const cell of resourcesOf(good)) state.used[cell] = (state.used[cell] ?? 0) + 1
        }
        monument.level += 1
        const guest = monument.playerId !== this.playerId
        if (guest) monument.guestLevels = [...(monument.guestLevels ?? []), monument.level]
        turn.monumentsRaised.push(monument.cell)
        turn.mainAction = MainAction.Raise
        turn.started = true
        this.metadata = {
            level: monument.level,
            victoryPoints: levelVictoryPoints(monument.level),
            cost,
            hubFees,
            ...(qamata && hubFees > 0 ? { hubFeesToPlayerId: qamata.playerId } : {}),
            ...(toOvia > 0 ? { toOvia } : {}),
            ...(fromPlaque > 0 ? { fromPlaque } : {}),
            ...(guest ? { ownerId: monument.playerId } : {}),
            powers,
            deliveries
        }
    }

    static canRaise(state: HydratedZimbabweGameState, playerId: string): boolean {
        return hasTurn(state, playerId) && raisableMonuments(state, playerId).length > 0
    }
}

export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            playerId: Type.String()
        })
    ])
)

export const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare playerId: string

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    apply(state: HydratedZimbabweGameState, _context?: MachineContext) {
        turnOf(state, this.playerId)
        startNextTurn(state)
    }
}
