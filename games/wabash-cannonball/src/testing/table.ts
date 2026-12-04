import {
    ActionSource,
    GameEngine,
    PlayerStatus,
    assertExists,
    type Game,
    type GameAction
} from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { Definition } from '../definition/definition.js'
import { WabashRuntime } from '../definition/runtime.js'
import { MachineState } from '../definition/states.js'
import { HydratedWabashGameState, type WabashGameState } from '../model/gameState.js'

export const engine = new GameEngine(WabashRuntime)
export const masterSeed = '0123456789abcdef0123456789abcdef'

export const SEATS = ['Dana', 'Rhys', 'Ann', 'Tovah', 'Imre', 'Bea'] as const

export function createGame(count: number, seed = 11): Game {
    return WabashRuntime.initializer.initializeGame(
        {
            id: 'wabash-test',
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed,
            config: {},
            players: SEATS.slice(0, count).map((name) => ({
                id: name.toLowerCase(),
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

type ActionFields = Record<string, unknown> & { type: ActionType }

export type OpeningPrices = Partial<Record<RailroadId, [playerId: string, price: number]>>

// Four players, each buying one opening share at its minimum; the first seat buys PA and
// takes the first turn.
export function openedTable(): Table {
    const table = new Table(4)
    table.playInitialAuctions({
        [RailroadId.PA]: [table.seat(0), 7],
        [RailroadId.BO]: [table.seat(1), 6],
        [RailroadId.CO]: [table.seat(2), 5],
        [RailroadId.NYC]: [table.seat(3), 8]
    })
    return table
}

export class Table {
    readonly game: Game
    state: WabashGameState
    processed: GameAction[] = []

    constructor(count: number, seed = 11) {
        this.game = createGame(count, seed)
        this.state = engine.startGame(this.game, { masterSeed }).initialState
    }

    get hydrated(): HydratedWabashGameState {
        return new HydratedWabashGameState(structuredClone(this.state))
    }

    get active(): string {
        const [playerId] = this.state.activePlayerIds
        assertExists(playerId, `Nobody is active in ${this.state.machineState}`)
        return playerId
    }

    seat(index: number): string {
        const playerId = this.state.players[index]?.playerId
        assertExists(playerId, 'No such seat')
        return playerId
    }

    cash(playerId: string): number {
        return this.hydrated.getPlayerState(playerId).cash
    }

    lastAction(): GameAction {
        const action = this.processed.at(-1)
        assertExists(action, 'No action has been processed')
        return action
    }

    act(playerId: string, fields: ActionFields): GameAction[] {
        const action = {
            id: `a${this.state.actionCount}`,
            gameId: this.state.gameId,
            source: ActionSource.User,
            playerId,
            ...fields
        }
        const result = engine.executeCanonicalAction({ game: this.game, state: this.state, action })
        this.state = result.updatedState
        this.processed.push(...result.processedActions)
        return result.processedActions
    }

    edit(change: (state: HydratedWabashGameState) => void) {
        const hydrated = this.hydrated
        change(hydrated)
        this.state = hydrated.dehydrate()
    }

    bid(amount: number): GameAction[] {
        return this.act(this.active, { type: ActionType.PlaceBid, amount })
    }

    pass(): GameAction[] {
        return this.act(this.active, { type: ActionType.PassBid })
    }

    // Each listed buyer opens its railroad at the price; every other share goes unbid.
    playInitialAuctions(prices: OpeningPrices = {}) {
        while (this.state.machineState === MachineState.ShareBidding) {
            const auction = this.state.shareAuction
            assertExists(auction, 'An opening auction is under way')
            const [buyerId, price] = prices[auction.railroadId] ?? []
            if (this.active === buyerId && !this.hydrated.bidding().hasBid) {
                this.bid(price ?? 0)
            } else {
                this.pass()
            }
        }
    }
}

// A railroad's shares sold, from the holder of each share: `holdings(dana, rhys, dana)` is two
// for Dana and one for Rhys.
export function holdings(...playerIds: string[]): Record<string, number> {
    const shares: Record<string, number> = {}
    for (const playerId of playerIds) shares[playerId] = (shares[playerId] ?? 0) + 1
    return shares
}
