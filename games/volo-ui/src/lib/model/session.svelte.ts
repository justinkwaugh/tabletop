import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition,
    type TitlePreferences
} from '@tabletop/frontend-components'
import { sameCoordinates, type AxialCoordinates, type GameAction } from '@tabletop/common'
import {
    ActionType,
    AddBird,
    BirdColor,
    Fly,
    isFly,
    KeepRegion,
    otherColor,
    Pass,
    pointKey,
    POINTS,
    VoloLook,
    VoloPreferenceDefinition,
    type Flight,
    type HydratedVoloGameState,
    type VoloGameState,
    type VoloPreferences
} from '@tabletop/volo'
import { VoloStageOrder, setVoloSelection, type VoloSelection } from './stagedSelection.js'
import { viewOf, type BoardView } from '$lib/board/geometry.js'
import { boardNotation, type BoardNotation } from '$lib/board/coordinates.js'
import { flightMark, lineEnds, pointsBetween, sameLine } from '$lib/board/flights.js'

export function includesCoords(list: readonly AxialCoordinates[], coords: AxialCoordinates) {
    return list.some((candidate) => sameCoordinates(candidate, coords))
}

// A flight the held line can make, marked where its leading bird lands.
export type Destination = {
    flight: Flight
    mark: AxialCoordinates
}

// Lets the session stop the motion an animator is playing.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
    // Lands it and drops the rest of its replay: another state is being shown.
    abandon(): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<VoloGameState, HydratedVoloGameState>
>[0]

export class VoloGameSession extends GameSession<VoloGameState, HydratedVoloGameState> {
    selection: VoloSelection = $state({})
    // Anyone but the selection's owner, as the harness's Non-active view can be after an Undo,
    // sees none of it, and Undo passes it by.
    private selectionOwner: string | undefined = $state()
    private ownSelection: VoloSelection = $derived(
        this.selectionOwner !== undefined && this.selectionOwner === this.myPlayer?.id
            ? this.selection
            : {}
    )
    // The flight your own Undo takes back, whose line is held again as it lands.
    private undoingFlight: Fly | undefined
    readonly moveInterrupters = new Set<MoveInterrupter>()
    // Told once the held line may have changed, after the change has settled: the board raises
    // held birds into their hover and settles birds let go of.
    readonly heldFollowers = new Set<() => void>()
    private followQueued = false
    // Whether the held line was spent on a flight that has not been shown yet. It stays held
    // until the flight is, and Undo passes it by to take the flight back.
    private spent = false

    constructor(options: SessionOptions) {
        super(options)
        const staged = undoableStagedSelection(
            VoloStageOrder,
            () => this.ownSelection,
            (selection) => this.select(selection)
        )
        this.localSelections.register({
            ...staged,
            hasManual: () => !this.spent && staged.hasManual(),
            undo: () => !this.spent && staged.undo()
        })
    }

    readonly preferences: TitlePreferences<typeof VoloPreferences> =
        this.createPreferences(VoloPreferenceDefinition)

    showCoordinates: boolean = $derived(this.preferences.values.showCoordinates)
    // The board seen from the far side, half a turn round.
    turned: boolean = $derived(this.preferences.values.turned)
    // The board seen straight down rather than from the near side of the table.
    flat: boolean = $derived(this.preferences.values.flat)
    // Plain discs rather than pebbles.
    discs: boolean = $derived(this.preferences.values.look === VoloLook.Discs)

    toggleCoordinates() {
        this.interruptMoves()
        this.preferences.set({ showCoordinates: !this.showCoordinates })
    }

    toggleTurned() {
        this.interruptMoves()
        this.preferences.set({ turned: !this.turned })
    }

    toggleFlat() {
        this.interruptMoves()
        this.preferences.set({ flat: !this.flat })
    }

    toggleDiscs() {
        this.interruptMoves()
        this.preferences.set({ look: this.discs ? VoloLook.Pebbles : VoloLook.Discs })
    }

    // A move's motion is laid out in the view and look it started in, so changing either lands it.
    private interruptMoves() {
        for (const interrupter of this.moveInterrupters) interrupter.interrupt()
    }

    view: BoardView = $derived(viewOf(this.flat, this.turned))
    notation: BoardNotation = $derived(boardNotation(POINTS, this.view))

    canAdd = $derived(this.canAct(ActionType.AddBird))
    canFly = $derived(this.canAct(ActionType.Fly))
    canKeep = $derived(this.canAct(ActionType.KeepRegion))
    canPass = $derived(this.canAct(ActionType.Pass))

    myColor: BirdColor | undefined = $derived.by(() => {
        const playerId = this.myPlayer?.id
        return playerId === undefined ? undefined : this.gameState.birdsOf(playerId)
    })

    // Where you may add a bird, while no line is held.
    placements: AxialCoordinates[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        return this.canAdd && playerId !== undefined && this.heldLine.length === 0
            ? this.gameState.placementsFor(playerId)
            : []
    })

    private flights: Flight[] = $derived.by(() => {
        const color = this.myColor
        return this.canFly && color !== undefined ? [...this.gameState.board.flightsOf(color)] : []
    })

    // The birds a line that can fly may be held from: its ends. A bird in the middle of a line
    // flies only with the birds either side of it.
    flyable: AxialCoordinates[] = $derived(
        this.uniqueCoords(this.flights.flatMap((flight) => lineEnds(flight.line)))
    )

    private heldStart: AxialCoordinates | undefined = $derived(
        this.flyable.find((coords) => pointKey(coords) === this.ownSelection.start?.value)
    )

    // The held line of birds: the bird tapped first and, once a second is tapped, every bird
    // between them.
    heldLine: AxialCoordinates[] = $derived.by(() => {
        const start = this.heldStart
        if (start === undefined) return []
        const endKey = this.ownSelection.end?.value
        const end =
            endKey === undefined ? undefined : this.flyable.find((c) => pointKey(c) === endKey)
        return end === undefined ? [start] : (pointsBetween(start, end) ?? [start])
    })

    private heldFlights: Flight[] = $derived(
        this.heldLine.length === 0
            ? []
            : this.flights.filter((flight) => sameLine(flight.line, this.heldLine))
    )

    destinations: Destination[] = $derived(
        this.heldFlights.map((flight) => ({ flight, mark: flightMark(flight) }))
    )

    // Birds a second tap makes the far end of a longer held line: the other ends of the lines
    // that can fly and end at the bird tapped first.
    extensions: AxialCoordinates[] = $derived.by(() => {
        const start = this.heldStart
        if (start === undefined) return []
        return this.uniqueCoords(
            this.flights
                .filter((flight) => flight.line.length > 1)
                .flatMap((flight) => {
                    const ends = lineEnds(flight.line)
                    const at = ends.findIndex((end) => sameCoordinates(end, start))
                    return at < 0 ? [] : [ends[1 - at]]
                })
        )
    })

    // While a move leaves the opponent in several regions: each region's points, and its birds.
    regionAreas: { points: AxialCoordinates[]; birds: AxialCoordinates[] }[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        if (!this.canKeep || playerId === undefined) return []
        const byId = new Map(this.gameState.board.birds.map((bird) => [bird.id, bird.coords]))
        return this.gameState.opponentRegionAreas(playerId).map((area) => ({
            points: area.points,
            birds: area.birds.map((id) => {
                const coords = byId.get(id)
                if (coords === undefined) throw Error(`Bird ${id} is in the sky`)
                return coords
            })
        }))
    })

    regions: AxialCoordinates[][] = $derived(this.regionAreas.map((area) => area.birds))

    opponentColor: BirdColor | undefined = $derived(
        this.myColor === undefined ? undefined : otherColor(this.myColor)
    )

    private uniqueCoords(list: readonly AxialCoordinates[]): AxialCoordinates[] {
        const unique = new Map<number, AxialCoordinates>()
        for (const coords of list) unique.set(pointKey(coords), coords)
        return [...unique.values()]
    }

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    // Once a move is played, its motion runs on the state it started from; taps and hovers do
    // nothing until the new state lands.
    get moving(): boolean {
        return this.updatingVisibleState
    }

    // The state the presenter is showing next, while a step plays.
    get presentingState(): HydratedVoloGameState | undefined {
        return this.incomingGameState
    }

    override willUndo(action: GameAction): void {
        this.undoingFlight = isFly(action) ? action : undefined
    }

    // The flight your own Undo takes back from `to`. None when the view passes to the other
    // player as the Undo lands, as the harness's Non-active view does.
    restagedFlight(to: Pick<VoloGameState, 'actionCount'>): Fly | undefined {
        const flight = this.undoingFlight
        if (flight === undefined || flight.index !== to.actionCount) return undefined
        return this.isViewingAsNonActivePlayer ? undefined : flight
    }

    // Whether your own Undo from `to` holds its flight's line up again: it does when the line had
    // other places to go.
    restagesFlight(to: HydratedVoloGameState): boolean {
        const flight = this.restagedFlight(to)
        if (flight === undefined) return false
        const color = to.birdsOf(flight.playerId)
        const flights = [...to.board.flightsOf(color)]
        return flights.filter((candidate) => sameLine(candidate.line, flight.line)).length > 1
    }

    // Taking your flight back holds its line again, so another destination can be tapped; unless
    // it had only the one. A further Undo lets go of it.
    override beforeNewState({ kind }: PresentedTransition): void {
        // The move a spent selection chose is shown now, or another state is.
        this.spent = false
        if (kind === 'view-switch') {
            for (const interrupter of this.moveInterrupters) interrupter.abandon()
        }
        if (kind === 'undo') {
            const incoming = this.presentingState
            if (incoming === undefined) throw Error('An Undo presents the state it leads to')
            const flight = this.restagedFlight(incoming)
            if (flight !== undefined && this.restagesFlight(incoming)) {
                const [first] = flight.line
                const last = flight.line[flight.line.length - 1]
                let selection = setVoloSelection({}, 'start', pointKey(first))
                if (flight.line.length > 1) {
                    selection = setVoloSelection(selection, 'end', pointKey(last))
                }
                this.selection = selection
                this.selectionOwner = flight.playerId
            }
        }
        // A hosted Undo presents twice, so the record stays until another kind of state shows.
        if (kind !== 'undo') this.undoingFlight = undefined
        this.followHeld()
    }

    override setViewingAsNonActivePlayer(enabled: boolean): void {
        super.setViewingAsNonActivePlayer(enabled)
        this.followHeld()
    }

    // Once the held line has settled, the board's followers see it.
    private followHeld() {
        if (this.followQueued) return
        this.followQueued = true
        queueMicrotask(() => {
            this.followQueued = false
            for (const follow of this.heldFollowers) follow()
        })
    }

    destinationAt(coords: AxialCoordinates): Destination | undefined {
        return this.destinations.find((destination) => sameCoordinates(destination.mark, coords))
    }

    // A tap keeps a region, flies the held line, adds a bird, or holds (or lets go of) birds.
    async choosePoint(coords: AxialCoordinates) {
        if (this.moving) return
        if (this.canKeep) {
            if (this.regions.some((region) => includesCoords(region, coords))) {
                await this.act(this.createPlayerAction(KeepRegion, { coords }))
            }
            return
        }
        const destination = this.destinationAt(coords)
        if (destination !== undefined) {
            const { line, direction, distance } = destination.flight
            await this.act(this.createPlayerAction(Fly, { line, direction, distance }))
            return
        }
        if (includesCoords(this.placements, coords)) {
            await this.act(this.createPlayerAction(AddBird, { coords }))
            return
        }
        const start = this.heldStart
        if (start !== undefined && sameCoordinates(start, coords)) {
            this.letGo()
            return
        }
        const end = this.heldLine.length > 1 ? this.heldLine[this.heldLine.length - 1] : undefined
        if (end !== undefined && sameCoordinates(end, coords)) {
            this.select(setVoloSelection(this.ownSelection, 'end', undefined))
            return
        }
        if (includesCoords(this.extensions, coords)) {
            this.select(setVoloSelection(this.ownSelection, 'end', pointKey(coords)))
            return
        }
        if (includesCoords(this.flyable, coords)) {
            this.select(setVoloSelection({}, 'start', pointKey(coords)))
        }
    }

    // Tapping where there is nothing to choose lets go of a held line.
    letGo() {
        if (this.moving || this.heldStart === undefined) return
        this.select(setVoloSelection(this.ownSelection, 'start', undefined))
    }

    private select(selection: VoloSelection) {
        this.spent = false
        this.selection = selection
        this.selectionOwner = this.myPlayer?.id
        this.followHeld()
    }

    async pass() {
        if (this.moving || !this.canPass) return
        await this.act(this.createPlayerAction(Pass, {}))
    }

    // Takes an action; the selection it was chosen with is spent until the action is shown,
    // which clears it. An action refused before it is shown leaves the selection as it was.
    private async act(action: GameAction) {
        const applying = this.applyAction(action)
        this.spent = this.updatingVisibleState
        await applying
    }
}
