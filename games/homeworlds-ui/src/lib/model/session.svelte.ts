import {
    GameSession,
    type PresentedTransition,
    type TitlePreferences,
    undoableStagedSelection
} from '@tabletop/frontend-components'
import {
    ActionType,
    Build,
    Capture,
    Catastrophe,
    CreateHomeworld,
    Discover,
    EndTurn,
    HomeworldsPreferenceDefinition,
    MachineState,
    Move,
    type Overpopulation,
    type PieceKind,
    pieceColor,
    pieceSize,
    Power,
    type PowerUse,
    type StarSystem,
    PyramidColor,
    PyramidSize,
    Sacrifice,
    Trade,
    type HomeworldsGameState,
    type HomeworldsPreferences,
    type HydratedHomeworldsGameState,
    isCreateHomeworld,
    pieceKind,
    FIRST_GAME_HOMEWORLDS,
    Setup,
    setupFromConfig
} from '@tabletop/homeworlds'
import { boardView, type BoardView } from '$lib/board/view.js'
import { tableLayout, type TableLayout } from '$lib/board/layout.js'
import { lastTurnOf, type LastTurn } from '$lib/board/lastTurn.js'
import { historyEntries } from '$lib/history/historyEntries.js'
import {
    chosenPower,
    chosenShip,
    chosenShipColor,
    chosenStars,
    HomeworldStageOrder,
    type HomeworldSelection,
    ShipPower,
    TurnStageOrder,
    type TurnSelection,
    withPower,
    withShip,
    withShipColor,
    withStar
} from './selection.js'
import { TokenPresence, drawHolder, tokenHolder, winnerHolder } from './turnToken.svelte.js'

// The game is drawn the third time a position comes round, as the rules count it.
const REPETITIONS_TO_DRAW = 3

// Lets the session stop the move the board animator is playing, and have it fly a homeworld pick.
export type MoveInterrupter = {
    // Lands the move at once; the rest of its replay still plays.
    interrupt(): void
    // Lands it and drops the rest of its replay: another state is being shown.
    abandon(): void
    // Flies the pieces a homeworld pick moved, from the table as it was shown before it.
    picked(before: { systems: readonly StarSystem[]; bank: readonly number[] }): void
}

type SessionOptions = ConstructorParameters<
    typeof GameSession<HomeworldsGameState, HydratedHomeworldsGameState>
>[0]

const POWER_OF: Record<Power, ShipPower> = {
    [Power.Move]: ShipPower.Travel,
    [Power.Discover]: ShipPower.Travel,
    [Power.Build]: ShipPower.Build,
    [Power.Trade]: ShipPower.Trade,
    [Power.Capture]: ShipPower.Capture
}

export const SHIP_POWER_COLOR: Record<ShipPower, PyramidColor | undefined> = {
    [ShipPower.Travel]: PyramidColor.Yellow,
    [ShipPower.Build]: PyramidColor.Green,
    [ShipPower.Trade]: PyramidColor.Blue,
    [ShipPower.Capture]: PyramidColor.Red,
    [ShipPower.Sacrifice]: undefined
}

const POWER_ORDER = [
    ShipPower.Travel,
    ShipPower.Build,
    ShipPower.Trade,
    ShipPower.Capture,
    ShipPower.Sacrifice
]

// How finely the board's box is told apart: 5% wider or taller.
const BOX_STEP = Math.log(1.05)

export class HomeworldsGameSession extends GameSession<
    HomeworldsGameState,
    HydratedHomeworldsGameState
> {
    moveInterrupter: MoveInterrupter | undefined

    // The turn token on the player cards, which the board's animator passes on, and the winner
    // and draw tokens it puts in the token's place when the game is won or drawn.
    readonly turnToken = new TokenPresence(() => this.gameState, tokenHolder)
    readonly winnerToken = new TokenPresence(() => this.gameState, winnerHolder)
    readonly drawToken = new TokenPresence(() => this.gameState, drawHolder)

    // The stars a player founded their homeworld with, for the draw token's scales, though a
    // catastrophe has since taken one: from the action that built it, from the First Game preset
    // for their seat, or the homeworld as it stands in a prepared position with neither.
    homeStarsOf(playerId: string): readonly PieceKind[] {
        const built = this.actions.find(
            (action) => isCreateHomeworld(action) && action.playerId === playerId
        )
        if (isCreateHomeworld(built)) return built.stars
        if (setupFromConfig(this.game.config) === Setup.FirstGame) {
            const seat = this.gameState.turnManager.turnOrder.indexOf(playerId)
            const preset = FIRST_GAME_HOMEWORLDS[seat]
            if (preset) return preset.stars
        }
        return this.gameState.starMap.homeworldOf(playerId)?.stars.map(pieceKind) ?? []
    }

    readonly preferences: TitlePreferences<typeof HomeworldsPreferences> = this.createPreferences(
        HomeworldsPreferenceDefinition
    )

    // The table seen from straight above rather than from the near side.
    topDownView: boolean = $derived(this.preferences.values.topDownView)

    toggleTopDownView() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ topDownView: !this.topDownView })
    }

    view: BoardView = $derived(boardView(this.topDownView))

    // The map's line laid 45° flatter, favouring a wide screen over a tall one.
    wideMap: boolean = $derived(this.preferences.values.wideMap)

    toggleWideMap() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ wideMap: !this.wideMap })
    }

    // The board's box as width over height, in 5% steps so a phone's address bar coming and
    // going does not move the Bank; undefined until the table measures it.
    boardBox: number | undefined = $state(undefined)

    setBoardBox(width: number, height: number) {
        if (width <= 0 || height <= 0) return
        const box = Math.exp(Math.round(Math.log(width / height) / BOX_STEP) * BOX_STEP)
        if (box === this.boardBox) return
        this.moveInterrupter?.interrupt()
        this.boardBox = box
    }

    // The table seen from the other player's side, half a turn round.
    turned: boolean = $derived(this.preferences.values.turned)

    toggleTurned() {
        this.moveInterrupter?.interrupt()
        this.preferences.set({ turned: !this.turned })
    }

    // The side the viewer sits on, which never changes with the turn: their own seat, or the
    // first player's for a spectator and in hotseat, where the seat on the clock changes hands.
    homeId: string | undefined = $derived(
        (this.primaryGame.hotseat ? undefined : this.myPrimaryPlayer?.id) ??
            this.gameState.turnManager.turnOrder[0]
    )
    private awayId: string | undefined = $derived(
        this.gameState.players.find((player) => player.playerId !== this.homeId)?.playerId
    )
    nearId: string | undefined = $derived(this.turned ? this.awayId : this.homeId)
    farId: string | undefined = $derived(this.turned ? this.homeId : this.awayId)

    // The map as shown: the homeworld being built stands at home before it is committed.
    shownSystems: StarSystem[] = $derived.by(() => {
        const preview = this.homeworldPreview
        return preview
            ? [...this.gameState.starMap.systems, preview]
            : this.gameState.starMap.systems
    })

    shownBank: number[] = $derived.by(() => {
        const preview = this.homeworldPreview
        if (!preview) return this.gameState.starMap.bank()
        const taken = new Set([...preview.stars, ...preview.ships.map((ship) => ship.piece)])
        return this.gameState.starMap.bank().filter((piece) => !taken.has(piece))
    })

    layout: TableLayout = $derived(
        tableLayout(
            this.shownSystems,
            { nearId: this.nearId, farId: this.farId },
            this.view,
            this.wideMap,
            this.boardBox
        )
    )

    lastTurn: LastTurn = $derived(lastTurnOf(historyEntries(this.actions)))

    // The selection is the player's who made it: in hotseat the other player never inherits it.
    private selectionOwner: string | undefined = $state(undefined)
    private turnSelection: TurnSelection = $state({})
    private homeworldSelection: HomeworldSelection = $state({})

    private ownTurnSelection: TurnSelection = $derived(
        this.selectionOwner === this.myPlayer?.id ? this.turnSelection : {}
    )
    private ownHomeworldSelection: HomeworldSelection = $derived(
        this.selectionOwner === this.myPlayer?.id ? this.homeworldSelection : {}
    )

    constructor(options: SessionOptions) {
        super(options)
        const homeworld = undoableStagedSelection(
            HomeworldStageOrder,
            () => this.ownHomeworldSelection,
            (selection) => this.selectHomeworld(selection)
        )
        this.localSelections.register({
            ...homeworld,
            // Undo takes the latest piece picked back to the Bank, as a pick brought it; a new
            // state clearing the choice moves nothing, the state's own step having shown it.
            undo: () => {
                const before = this.shownTable()
                if (!homeworld.undo()) return false
                this.moveInterrupter?.picked(before)
                return true
            }
        })
        this.localSelections.register(
            undoableStagedSelection(
                TurnStageOrder,
                () => this.ownTurnSelection,
                (selection) => this.selectTurn(selection)
            )
        )
    }

    get presentingState(): HydratedHomeworldsGameState | undefined {
        return this.incomingGameState
    }

    // A ship, power or homeworld chosen belongs to the state it was chosen in: every new state
    // shown lets it go, whatever brought it (docs/user-interactions.md, Lifetime).
    override keepsLocalSelections(_transition: PresentedTransition): boolean {
        return false
    }

    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') this.moveInterrupter?.abandon()
    }

    private selectTurn(selection: TurnSelection) {
        this.selectionOwner = this.myPlayer?.id
        this.turnSelection = selection
    }

    private selectHomeworld(selection: HomeworldSelection) {
        this.selectionOwner = this.myPlayer?.id
        this.homeworldSelection = selection
    }

    // A piece picked for the homeworld being built flies there from the Bank.
    private pickHomeworld(selection: HomeworldSelection) {
        const before = this.shownTable()
        this.selectHomeworld(selection)
        this.moveInterrupter?.picked(before)
    }

    private shownTable() {
        return { systems: this.shownSystems, bank: this.shownBank }
    }

    private canAct(type: ActionType): boolean {
        return !this.isViewingHistory && this.isMyTurn && this.validActionTypes.includes(type)
    }

    canCreateHomeworld = $derived(this.canAct(ActionType.CreateHomeworld))
    canEndTurn = $derived(this.canAct(ActionType.EndTurn))
    canDeclare = $derived(this.canAct(ActionType.Catastrophe))

    overpopulations: Overpopulation[] = $derived(
        this.canDeclare ? this.gameState.starMap.overpopulations() : []
    )

    // Every power the player could use now, while the state takes power actions at all.
    private uses: PowerUse[] = $derived(
        this.myPlayer &&
            [
                ActionType.Build,
                ActionType.Move,
                ActionType.Discover,
                ActionType.Capture,
                ActionType.Trade
            ].some((type) => this.canAct(type))
            ? [...this.gameState.powerUses(this.myPlayer.id)]
            : []
    )

    private canSacrifice = $derived(this.canAct(ActionType.Sacrifice))

    // What each of the player's ships could do.
    shipPowers: ReadonlyMap<number, ShipPower[]> = $derived.by(() => {
        const powers = new Map<number, Set<ShipPower>>()
        const me = this.myPlayer?.id
        if (me === undefined) return new Map()
        const add = (ship: number, power: ShipPower) => {
            const set = powers.get(ship) ?? new Set<ShipPower>()
            set.add(power)
            powers.set(ship, set)
        }
        const starMap = this.gameState.starMap
        for (const system of starMap.systems) {
            for (const ship of starMap.ownShips(system, me)) {
                for (const use of this.uses) {
                    if (this.usesShip(use, ship.piece, system.id))
                        add(ship.piece, POWER_OF[use.power])
                }
                if (this.canSacrifice) add(ship.piece, ShipPower.Sacrifice)
            }
        }
        return new Map(
            [...powers].map(([ship, set]) => [ship, POWER_ORDER.filter((power) => set.has(power))])
        )
    })

    // A ship can travel, trade or be the size behind a capture in its own system, or build its
    // own colour there.
    private usesShip(use: PowerUse, ship: number, systemId: number): boolean {
        switch (use.power) {
            case Power.Build:
                return use.systemId === systemId && use.color === pieceColor(ship)
            case Power.Capture:
                return this.gameState.starMap.systemOfShip(use.ship)?.id === systemId
            default:
                return use.ship === ship
        }
    }

    selectedShip: number | undefined = $derived.by(() => {
        const ship = chosenShip(this.ownTurnSelection)
        return ship !== undefined && this.shipPowers.has(ship) ? ship : undefined
    })

    selectedPower: ShipPower | undefined = $derived(
        this.selectedShip === undefined ? undefined : chosenPower(this.ownTurnSelection)
    )

    selectedShipPowers: ShipPower[] = $derived(
        this.selectedShip === undefined ? [] : (this.shipPowers.get(this.selectedShip) ?? [])
    )

    private shipUses: PowerUse[] = $derived.by(() => {
        const ship = this.selectedShip
        if (ship === undefined) return []
        const systemId = this.gameState.starMap.systemOfShip(ship)?.id
        return this.uses.filter(
            (use) =>
                systemId !== undefined &&
                this.usesShip(use, ship, systemId) &&
                POWER_OF[use.power] === this.selectedPower
        )
    })

    moveTargets: ReadonlySet<number> = $derived(
        new Set(this.shipUses.flatMap((use) => (use.power === Power.Move ? [use.systemId] : [])))
    )

    discoverTargets: PieceKind[] = $derived(
        this.shipUses.flatMap((use) => (use.power === Power.Discover ? [use.star] : []))
    )

    tradeTargets: PyramidColor[] = $derived(
        this.shipUses.flatMap((use) => (use.power === Power.Trade ? [use.color] : []))
    )

    captureTargets: ReadonlySet<number> = $derived(
        new Set(this.shipUses.flatMap((use) => (use.power === Power.Capture ? [use.ship] : [])))
    )

    // The Bank's towers the player may tap now, each with what a tap does.
    towerTargets: ReadonlyMap<string, 'discover' | 'trade' | 'star' | 'ship'> = $derived.by(() => {
        const targets = new Map<string, 'discover' | 'trade' | 'star' | 'ship'>()
        if (this.canCreateHomeworld) {
            for (const kind of this.homeworldChoices) targets.set(towerKey(kind), kind.role)
            return targets
        }
        for (const star of this.discoverTargets) targets.set(towerKey(star), 'discover')
        const ship = this.selectedShip
        if (ship !== undefined) {
            for (const color of this.tradeTargets) {
                targets.set(towerKey({ color, size: pieceSize(ship) }), 'trade')
            }
        }
        return targets
    })

    // Building a homeworld: two stars from the Bank, then a Large ship.
    homeworldStars: PieceKind[] = $derived(chosenStars(this.ownHomeworldSelection))
    homeworldShipColor: PyramidColor | undefined = $derived(
        chosenShipColor(this.ownHomeworldSelection)
    )

    // The kinds the Bank can still give for the next piece of the homeworld: a star while two are
    // not chosen, then a Large ship, as the logic takes them.
    private homeworldChoices: (PieceKind & { role: 'star' | 'ship' })[] = $derived.by(() => {
        if (this.myPlayer === undefined) return []
        const state = this.gameState
        const stars = this.homeworldStars
        const left = (kind: PieceKind) => state.takeFromBank([...stars, kind]).at(-1) !== undefined
        if (stars.length < 2) {
            return state
                .bankKinds()
                .filter(left)
                .map((kind) => ({ ...kind, role: 'star' }))
        }
        if (this.homeworldShipColor !== undefined) return []
        return state
            .bankKinds()
            .filter((kind) => kind.size === PyramidSize.Large && left(kind))
            .map((kind) => ({ ...kind, role: 'ship' }))
    })

    // Sizes matching the opponent's homeworld, or both stars one size, shrink the universe.
    smallUniverse: boolean = $derived.by(() => {
        const [first, second] = this.homeworldStars
        if (first === undefined || second === undefined) return false
        if (first.size === second.size) return true
        const other = this.gameState.starMap.systems.find(
            (system) => system.homeworldOf !== undefined && system.homeworldOf !== this.myPlayer?.id
        )
        if (other === undefined) return false
        const theirs = other.stars.map(pieceSize).toSorted()
        return [first.size, second.size].toSorted().join() === theirs.join()
    })

    // The stars and ship chosen so far, as the pieces the logic takes from the Bank for them.
    private homeworldPreview: StarSystem | undefined = $derived.by(() => {
        const me = this.myPlayer?.id
        if (me === undefined || !this.canCreateHomeworld || this.homeworldStars.length === 0) {
            return undefined
        }
        const color = this.homeworldShipColor
        const ship = color === undefined ? undefined : { color, size: PyramidSize.Large }
        const taken = this.gameState.takeFromBank([...this.homeworldStars, ...(ship ? [ship] : [])])
        const pieces = (from: number, to?: number) =>
            taken.slice(from, to).filter((piece) => piece !== undefined)
        const stars = pieces(0, this.homeworldStars.length)
        const ships = pieces(this.homeworldStars.length)
        return {
            id: this.gameState.nextHomeworldSystemId(),
            stars,
            homeworldOf: me,
            ships: ships.map((piece) => ({ piece, ownerId: me }))
        }
    })

    homeworldReady: boolean = $derived(
        this.homeworldStars.length === 2 && this.homeworldShipColor !== undefined
    )

    sacrificeColor: PyramidColor | undefined = $derived(this.gameState.sacrifice?.color)
    sacrificeLeft: number = $derived(this.gameState.sacrifice?.remaining ?? 0)

    // Whether ending the turn now would leave the player without a ship at home.
    outAtHome: boolean = $derived(
        this.myPlayer !== undefined && this.canEndTurn && this.gameState.isOut(this.myPlayer.id)
    )

    // What ending the turn now would do to the game: lose it, with no ship of the player's at
    // home; draw it, with neither player's ship at home, or with the position the opponent then
    // faces coming round the third time.
    endingOutcome: 'lose' | 'draw' | undefined = $derived.by(() => {
        const me = this.myPlayer?.id
        if (me === undefined || !this.canEndTurn) return undefined
        const state = this.gameState
        const out = state.players.filter((player) => state.isOut(player.playerId))
        if (out.length === state.players.length) return 'draw'
        if (state.isOut(me)) return 'lose'
        if (out.length > 0) return undefined
        const faced = state.positionKey(state.opponentOf(me))
        const seen = state.positions.filter((key) => key === faced).length
        return seen + 1 >= REPETITIONS_TO_DRAW ? 'draw' : undefined
    })

    // Taps on the board while a committed move is still being shown are ignored.
    private get quiet(): boolean {
        return this.updatingVisibleState
    }

    selectShip(ship: number) {
        if (this.quiet) return
        const powers = this.shipPowers.get(ship)
        if (powers === undefined) return
        if (this.selectedShip === ship && this.selectedPower === undefined) {
            this.letGo()
            return
        }
        let selection = withShip(this.ownTurnSelection, ship)
        const [only] = powers
        // A sacrifice's colour leaves one thing a ship can do; build at once when that is all.
        if (powers.length === 1 && only !== undefined) {
            if (
                only === ShipPower.Build &&
                this.gameState.machineState === MachineState.SacrificeActions
            ) {
                this.selectTurn({})
                this.build(ship)
                return
            }
            if (only !== ShipPower.Sacrifice && only !== ShipPower.Build) {
                selection = withPower(selection, only, 'auto')
            }
        }
        this.selectTurn(selection)
    }

    choosePower(power: ShipPower) {
        const ship = this.selectedShip
        if (this.quiet || ship === undefined || !this.selectedShipPowers.includes(power)) return
        if (power === ShipPower.Build) {
            this.build(ship)
        } else if (power === ShipPower.Sacrifice) {
            this.sacrifice(ship)
        } else {
            this.selectTurn(withPower(this.ownTurnSelection, power, 'manual'))
        }
    }

    // A tap away from every choice lets go of the ship; Undo does the same from the keyboard.
    letGo() {
        if (this.quiet) return
        if (chosenShip(this.ownTurnSelection) !== undefined) this.selectTurn({})
    }

    tapTower(kind: PieceKind) {
        if (this.quiet) return
        const role = this.towerTargets.get(towerKey(kind))
        const ship = this.selectedShip
        if (role === 'star') {
            this.pickHomeworld(withStar(this.ownHomeworldSelection, kind))
        } else if (role === 'ship') {
            this.pickHomeworld(withShipColor(this.ownHomeworldSelection, kind.color))
        } else if (role === 'discover' && ship !== undefined) {
            this.act(this.createPlayerAction(Discover, { ship, star: kind }))
        } else if (role === 'trade' && ship !== undefined) {
            this.act(this.createPlayerAction(Trade, { ship, color: kind.color }))
        }
    }

    moveTo(systemId: number) {
        const ship = this.selectedShip
        if (this.quiet || ship === undefined || !this.moveTargets.has(systemId)) return
        this.act(this.createPlayerAction(Move, { ship, systemId }))
    }

    // The ship the player chose to capture with, which the capture's beam comes from.
    capturedBy: { target: number; ship: number } | undefined

    capture(target: number) {
        if (this.quiet || !this.captureTargets.has(target)) return
        const ship = this.selectedShip
        this.capturedBy = ship === undefined ? undefined : { target, ship }
        this.act(this.createPlayerAction(Capture, { ship: target }))
    }

    private build(ship: number) {
        const systemId = this.gameState.starMap.systemOfShip(ship)?.id
        if (systemId === undefined) return
        this.act(this.createPlayerAction(Build, { systemId, color: pieceColor(ship) }))
    }

    private sacrifice(ship: number) {
        this.act(this.createPlayerAction(Sacrifice, { ship }))
    }

    declareCatastrophe(systemId: number, color: PyramidColor) {
        if (
            this.quiet ||
            !this.overpopulations.some((over) => over.systemId === systemId && over.color === color)
        ) {
            return
        }
        this.act(this.createPlayerAction(Catastrophe, { systemId, color }))
    }

    endTurn() {
        if (this.quiet || !this.canEndTurn) return
        this.act(this.createPlayerAction(EndTurn, {}))
    }

    createHomeworld() {
        const color = this.homeworldShipColor
        if (this.quiet || !this.canCreateHomeworld || color === undefined) return
        this.act(
            this.createPlayerAction(CreateHomeworld, {
                stars: this.homeworldStars,
                shipColor: color
            })
        )
    }

    private act(action: Parameters<typeof this.applyAction>[0]) {
        this.sending = true
        void this.applyAction(action).finally(() => {
            this.sending = false
        })
    }

    // From the tap that commits an action until its state is shown: the choices it was made
    // from go at once, before the move starts.
    private sending = $state(false)
    choosing: boolean = $derived(!this.sending && !this.updatingVisibleState)
}

export function towerKey(kind: PieceKind): string {
    return `${kind.color}${kind.size}`
}
