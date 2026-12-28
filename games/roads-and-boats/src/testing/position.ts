import type { GameConfig } from '@tabletop/common'
import type { BuildingType } from '../components/buildings.js'
import { goodsOf, type Good } from '../components/goods.js'
import type { TransporterKind } from '../components/transporters.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { tilesOf, type Scenario } from '../maps/scenario.js'
import { addTransporter } from '../model/fleet.js'
import type { Building, HydratedRoadsAndBoatsGameState } from '../model/gameState.js'
import type { LaneId, PlaceId } from '../model/land.js'
import { Phase } from '../model/phases.js'
import { addStacks, plain } from '../model/stacks.js'
import type { Payment } from '../model/payment.js'
import type { Transporter } from '../model/transporter.js'
import { raiseBuilding } from '../model/works.js'
import { SEATS, Table } from './table.js'

export type Counts = Partial<Record<Good, number>>

export type Spot = {
    readonly rows: Scenario['rows']
    readonly homes?: readonly PlaceId[]
    readonly rails?: readonly LaneId[]
    readonly phase?: Phase
    readonly config?: GameConfig
    readonly hotseat?: boolean
}

// A table in the middle of a turn on a small map, the seats in the order of play.
export class Position {
    readonly table: Table

    constructor(
        {
            rows,
            homes = [],
            rails = [],
            phase = Phase.Movement,
            config = {},
            hotseat = false
        }: Spot,
        seats = 2
    ) {
        this.table = new Table(seats, 11, config, SEATS.slice(0, seats), hotseat)
        this.table.edit((state) => {
            state.layout = { tiles: tilesOf({ rows }), rails: [...rails] }
            state.machineState = MachineState.Working
            state.turn = 1
            state.lots = []
            state.activePlayerIds = SEATS.slice(0, hotseat ? 1 : seats)
            for (const [index, player] of state.inOrder().entries()) {
                player.startTurn(phase)
                player.acceptsOrder = true
                player.begun = true
                if (homes[index]) player.home = homes[index]
            }
        })
    }

    get state(): HydratedRoadsAndBoatsGameState {
        return this.table.hydrated
    }

    edit(change: (state: HydratedRoadsAndBoatsGameState) => void): this {
        this.table.edit(change)
        return this
    }

    transporter(
        playerId: string,
        kind: TransporterKind,
        place: PlaceId,
        { cargo = {}, dock }: { cargo?: Counts; dock?: number } = {}
    ): string {
        let id = ''
        this.edit((state) => {
            const made = addTransporter(state, playerId, kind, { place, dock })
            addStacks(made.cargo, goodsOf(cargo))
            id = made.id
        })
        return id
    }

    building(type: BuildingType, place: PlaceId, change: Partial<Building> = {}): string {
        let id = ''
        this.edit((state) => {
            const building = raiseBuilding(state, type, place, {})
            Object.assign(building, change)
            id = building.id
        })
        return id
    }

    drop(place: PlaceId, counts: Counts): this {
        return this.edit((state) => state.drop(place, goodsOf(counts)))
    }

    // Ends the building phase for everybody who has one, and lets the order of play stand.
    endBuilding(): this {
        const { turn } = this.state
        while (this.state.machineState === MachineState.Working && this.state.turn === turn) {
            const { active } = this.table
            const { phase } = this.state.getPlayerState(active)
            this.table.act(
                active,
                phase === Phase.Wonder
                    ? { type: ActionType.LetOrderStand }
                    : { type: ActionType.EndPhase, phase }
            )
        }
        return this
    }

    on(place: PlaceId): Counts {
        return countsOf(plain(this.state.goodsAt(place)))
    }

    cargo(transporterId: string): Counts {
        return countsOf(plain(this.state.transporter(transporterId).cargo))
    }

    find(transporterId: string): Transporter {
        return this.state.transporter(transporterId)
    }
}

export function countsOf(goods: readonly { good: Good; count: number }[]): Counts {
    return Object.fromEntries(goods.map(({ good, count }) => [good, count]))
}

export function from(holder: string, counts: Counts): Payment[number] {
    return { from: holder, goods: goodsOf(counts) }
}
