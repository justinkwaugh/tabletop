import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedPhaseManager,
    HydratedRoundManager,
    HydratedTurnManager,
    PhaseManager,
    PrngState,
    RoundManager,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { CraftsmanType, Price, type TechnologyCardId } from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import { Resource, type CellId } from '../components/map.js'
import { SpecialistId } from '../components/specialists.js'
import { MachineState } from '../definition/states.js'
import { HydratedZimbabwePlayerState, ZimbabwePlayerState } from './playerState.js'

export type PlacedTile = Type.Static<typeof PlacedTile>
export const PlacedTile = Type.Object({
    tileId: Type.String(),
    // Quarter turns clockwise from the tile as printed.
    rotation: Type.Union([Type.Literal(0), Type.Literal(1), Type.Literal(2), Type.Literal(3)]),
    // Where the tile lies, in tiles from the map's top left.
    column: Type.Integer({ minimum: 0 }),
    row: Type.Integer({ minimum: 0 })
})

// A monument is known by the square it stands on.
export type Monument = Type.Static<typeof Monument>
export const Monument = Type.Object({
    cell: Type.String(),
    playerId: Type.String(),
    level: Type.Integer({ minimum: 1, maximum: 5 }),
    // The levels another player added, which Yemoja allows; that player scores them.
    guestLevels: Type.Optional(Type.Array(Type.Integer({ minimum: 2, maximum: 5 })))
})

export type Craftsman = Type.Static<typeof Craftsman>
export const Craftsman = Type.Object({
    id: Type.String(),
    type: Type.Enum(CraftsmanType),
    playerId: Type.String(),
    // The tile's top left square.
    cell: Type.String(),
    // A two-square tile lies upright unless it is turned on its side.
    turned: Type.Boolean()
})

export type WaterTile = Type.Static<typeof WaterTile>
export const WaterTile = Type.Object({
    cells: Type.Tuple([Type.String(), Type.String()])
})

export type ResourceTile = Type.Static<typeof ResourceTile>
export const ResourceTile = Type.Object({
    cell: Type.String(),
    resource: Type.Enum(Resource)
})

export type Technology = Type.Static<typeof Technology>
export const Technology = Type.Object({
    cardId: Type.String(),
    playerId: Type.String(),
    // Unset on the card Ogun brings until its first craftsman is placed.
    price: Type.Optional(Price),
    cattle: Type.Integer({ minimum: 0 })
})

export type OwnedSpecialist = Type.Static<typeof OwnedSpecialist>
export const OwnedSpecialist = Type.Object({
    id: Type.Enum(SpecialistId),
    playerId: Type.String(),
    cattle: Type.Integer({ minimum: 0 })
})

export type AdoredGod = Type.Static<typeof AdoredGod>
export const AdoredGod = Type.Object({
    id: Type.Enum(GodId),
    playerId: Type.String(),
    cattle: Type.Integer({ minimum: 0 })
})

// A plaque in the queue of gifts; the one without a player is Shadipinyi's.
export type Plaque = Type.Static<typeof Plaque>
export const Plaque = Type.Object({
    // Its player's id, or Shadipinyi's god id for his.
    id: Type.String(),
    playerId: Type.Optional(Type.String()),
    cattle: Type.Integer({ minimum: 0 })
})

export type Generosity = Type.Static<typeof Generosity>
export const Generosity = Type.Object({
    plaques: Type.Array(Plaque),
    // The plaque that receives the next head of cattle.
    nextPlaqueId: Type.String(),
    highestGift: Type.Integer({ minimum: 0 }),
    // Players who have passed, the first to pass first.
    passed: Type.Array(Type.String()),
    // Players who have given this round, whose first gift Elegua has helped with.
    givers: Type.Array(Type.String()),
    ajaUsed: Type.Optional(Type.Boolean())
})

export enum MainAction {
    Monument = 'monument',
    Craftsmen = 'craftsmen',
    Raise = 'raise'
}

export type CultureTurn = Type.Static<typeof CultureTurn>
export const CultureTurn = Type.Object({
    cardChosen: Type.Boolean(),
    specialistsUsed: Type.Array(Type.Enum(SpecialistId)),
    mainAction: Type.Optional(Type.Enum(MainAction)),
    monumentsBuilt: Type.Array(Type.String()),
    craftsmenPlaced: Type.Array(Type.String()),
    monumentsRaised: Type.Array(Type.String()),
    // Dziva lets her player change prices before anything else in the turn.
    started: Type.Boolean()
})

export type ZimbabweGameState = Type.Static<typeof ZimbabweGameState>
export const ZimbabweGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(ZimbabwePlayerState),
            machineState: Type.Enum(MachineState),
            rounds: RoundManager,
            phases: PhaseManager,
            tiles: Type.Array(PlacedTile),
            monuments: Type.Array(Monument),
            craftsmen: Type.Array(Craftsman),
            waterTiles: Type.Array(WaterTile),
            resourceTiles: Type.Array(ResourceTile),
            // Used markers on each resource this round.
            used: Type.Record(Type.String(), Type.Integer({ minimum: 1 })),
            technologies: Type.Array(Technology),
            specialists: Type.Array(OwnedSpecialist),
            godsInPlay: Type.Array(Type.Enum(GodId)),
            gods: Type.Array(AdoredGod),
            ekwensuPlaque: Type.Optional(Type.Integer({ minimum: 0 })),
            // The requirement markers from the bottom of their stacks up: of two players with
            // the same requirement, the one listed first lies underneath.
            requirementMarkers: Type.Array(Type.String()),
            generosity: Type.Optional(Generosity),
            turn: Type.Optional(CultureTurn)
        })
    ])
)

export const ZimbabweGameStateValidator = Compile(ZimbabweGameState)

export class HydratedZimbabweGameState
    extends HydratableGameState<typeof ZimbabweGameState, HydratedZimbabwePlayerState>
    implements ZimbabweGameState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedZimbabwePlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare rounds: HydratedRoundManager
    declare phases: HydratedPhaseManager
    declare tiles: PlacedTile[]
    declare monuments: Monument[]
    declare craftsmen: Craftsman[]
    declare waterTiles: WaterTile[]
    declare resourceTiles: ResourceTile[]
    declare used: Record<CellId, number>
    declare technologies: Technology[]
    declare specialists: OwnedSpecialist[]
    declare godsInPlay: GodId[]
    declare gods: AdoredGod[]
    declare ekwensuPlaque?: number
    declare requirementMarkers: string[]
    declare generosity?: Generosity
    declare turn?: CultureTurn

    constructor(data: ZimbabweGameState) {
        super(data, ZimbabweGameStateValidator)
        this.players = data.players.map((player) => new HydratedZimbabwePlayerState(player))
        this.rounds = new HydratedRoundManager(data.rounds)
        this.phases = new HydratedPhaseManager(data.phases)
    }

    cattle(playerId: string): number {
        return this.getPlayerState(playerId).cattle
    }

    godOf(playerId: string): GodId | undefined {
        return this.gods.find((god) => god.playerId === playerId)?.id
    }

    adores(playerId: string, godId: GodId): boolean {
        return this.godOf(playerId) === godId
    }

    adoredGod(godId: GodId): AdoredGod | undefined {
        return this.gods.find((god) => god.id === godId)
    }

    specialist(id: SpecialistId): OwnedSpecialist | undefined {
        return this.specialists.find((specialist) => specialist.id === id)
    }

    technologiesOf(playerId: string): Technology[] {
        return this.technologies.filter((technology) => technology.playerId === playerId)
    }

    technology(cardId: TechnologyCardId): Technology {
        const technology = this.technologies.find((candidate) => candidate.cardId === cardId)
        assertExists(technology, `Nobody holds technology card ${cardId}`)
        return technology
    }

    monumentAt(cell: CellId): Monument | undefined {
        return this.monuments.find((monument) => monument.cell === cell)
    }

    craftsman(id: string): Craftsman {
        const craftsman = this.craftsmen.find((candidate) => candidate.id === id)
        assertExists(craftsman, `No craftsman ${id}`)
        return craftsman
    }

    turnPlayerId(): string | undefined {
        return this.turnManager.currentTurn()?.playerId
    }

    cultureTurn(): CultureTurn {
        assertExists(this.turn, 'No player is taking a turn')
        return this.turn
    }
}
