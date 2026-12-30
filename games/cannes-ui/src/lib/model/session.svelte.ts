import {
    GameSession,
    type StagedSelectionSource,
    undoableStagedSelection,
    type PresentedTransition
} from '@tabletop/frontend-components'
import {
    countItems,
    EndTurn,
    GENRES,
    type Genre,
    type Hex,
    hexKey,
    isMoveRod,
    isShowPreRelease,
    isStartProducing,
    type HydratedCannesGameState,
    type HydratedCannesPlayerState,
    type CannesProjectedState,
    type Item,
    ITEMS,
    LayTile,
    type Link,
    type Lot,
    MachineState,
    Make,
    type MovieCounts,
    MoveRod,
    MoveShip,
    type Network,
    PlaceCigar,
    PlaceRod,
    PRE_RELEASE_GOODS,
    type PreReleaseGood,
    type Recipe,
    ReleaseMovies,
    Role,
    RODS_PER_TURN,
    sameLink,
    ShowPreRelease,
    type Side,
    type SomeStock,
    StartProducing,
    StoreTile,
    type TileId,
    type Town,
    TreatReviewer
} from '@tabletop/cannes'
import type { GameAction } from '@tabletop/common'
import { BoardAnimator } from '$lib/animators/boardAnimator.svelte.js'
import { bestTurn, turnsToTry } from './partyTurns.js'
import { PressQueue } from './pressQueue.js'
import {
    chooseStage,
    type Selection,
    type SelectionValues,
    type Stage,
    STAGES
} from './stagedSelection.js'
import { TableLayout } from './tableLayout.svelte.js'
import { takeOf } from './take.js'
import {
    defaultThrown,
    isThrowOf,
    keepInstead,
    stockOf,
    throwInstead,
    type Thrown
} from './throwing.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<CannesProjectedState, HydratedCannesGameState>
>[0]

export enum Scene {
    Tiles = 'tiles',
    Network = 'network',
    Produce = 'produce'
}

export interface Workshop {
    recipe: Recipe
    tileIds: TileId[]
    ready: TileId | undefined
}

export interface OpenSite {
    hex: Hex
    turns: Side[]
}

export class CannesGameSession extends GameSession<CannesProjectedState, HydratedCannesGameState> {
    me: HydratedCannesPlayerState | undefined = $derived(this.myPlayerState)
    machineState: MachineState = $derived(this.gameState.machineState)
    over: boolean = $derived(this.gameState.result !== undefined || this.gameCall !== undefined)
    acting: boolean = $derived(
        !this.isViewingHistory &&
            !this.over &&
            this.isMyTurn &&
            this.me !== undefined &&
            this.gameState.activePlayerIds.includes(this.me.playerId)
    )

    town: Town = $derived(this.gameState.town())
    network: Network | undefined = $derived(
        this.me && this.gameState.network(this.me.playerId, this.town)
    )

    readonly animator = new BoardAnimator(this)

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                STAGES,
                () => this.selection,
                (selection) => (this.stored = { decision: this.decision, selection })
            )
        )
    }

    scene: Scene | undefined = $derived.by(() => {
        switch (this.machineState) {
            case MachineState.DrawingTiles:
                return Scene.Tiles
            case MachineState.LayingTiles:
                return this.networking ? Scene.Network : Scene.Tiles
            case MachineState.Networking:
                return Scene.Network
            case MachineState.Producing:
            case MachineState.MovingShip:
                return Scene.Produce
            default:
                return undefined
        }
    })

    private decision: string = $derived(
        [this.gameState.actionCount, this.me?.playerId, this.acting].join()
    )
    private stored: { decision: string; selection: Selection } | undefined = $state.raw()
    selection: Selection = $derived(
        this.stored?.decision === this.decision && !this.isViewingHistory
            ? this.stored.selection
            : {}
    )

    chosen<S extends Stage>(stage: S): SelectionValues[S] | undefined {
        return this.selection[stage]?.value
    }

    choose<S extends Stage>(
        stage: S,
        value: SelectionValues[S] | undefined,
        source: StagedSelectionSource = 'manual'
    ) {
        if (this.busy) return
        this.stored = {
            decision: this.decision,
            selection: chooseStage(this.selection, stage, value, source)
        }
    }

    laying: boolean = $derived(this.acting && this.machineState === MachineState.LayingTiles)
    held: TileId[] = $derived.by(() => {
        if (!this.laying || !this.me) return []
        const { storedTile, hand = [] } = this.me
        return storedTile === undefined ? [...hand] : [storedTile, ...hand]
    })
    mayLeaveTiles: boolean = $derived(
        this.laying && this.me !== undefined && this.gameState.mayLeaveTiles(this.me.playerId)
    )
    tile: TileId | undefined = $derived.by(() => {
        const chosen = this.chosen('tile')
        if (chosen !== undefined) return chosen
        return this.laying && !this.mayLeaveTiles && this.held.length === 1
            ? this.held[0]
            : undefined
    })
    tilesToLay: number = $derived.by(() => {
        const { me, gameState } = this
        if (!this.laying || !me) return 0
        return Math.min(
            gameState.tilesThisTurn(me.playerId) - gameState.turn.tiles,
            gameState.layableTiles(me.playerId).length
        )
    })
    closesTurn: boolean = $derived(
        this.laying &&
            this.me !== undefined &&
            this.gameState.turn.tiles >= this.gameState.tilesBeforeNetwork(this.me.playerId)
    )
    canStore: boolean = $derived(
        this.tile !== undefined &&
            this.me !== undefined &&
            this.laying &&
            this.gameState.canStoreTile(this.me.playerId, this.tile)
    )
    sites: OpenSite[] = $derived.by(() => {
        const { tile, town } = this
        if (tile === undefined) return []
        return town
            .openHexes()
            .map((hex) => ({ hex, turns: turnsToTry(town, tile, hex) }))
            .filter(({ turns }) => turns.length > 0)
    })
    site = $derived(this.chosen('site'))
    siteTurns: Side[] = $derived.by(() => {
        const { site } = this
        return (site && this.sites.find(({ hex }) => hexKey(hex) === hexKey(site.hex))?.turns) ?? []
    })

    takeTile(tileId: TileId) {
        this.choose('tile', this.chosen('tile') === tileId ? undefined : tileId)
    }

    async pressSite({ hex, turns }: OpenSite) {
        const { tile } = this
        if (tile === undefined) return
        const best = bestTurn(this.town, tile, hex, turns)
        if (turns.length > 1 || this.closesTurn) {
            if (this.site && hexKey(this.site.hex) === hexKey(hex)) return this.turnSite()
            this.choose('tile', tile, this.chosen('tile') === undefined ? 'auto' : 'manual')
            this.choose('site', { hex, turns: best })
        } else await this.lay(tile, hex, best)
    }

    turnSite() {
        const { site, siteTurns } = this
        if (!site || siteTurns.length < 2) return
        const next = siteTurns[(siteTurns.indexOf(site.turns) + 1) % siteTurns.length]
        this.choose('site', { hex: site.hex, turns: next })
    }

    async confirmSite() {
        const { tile, site } = this
        if (tile !== undefined && site) await this.lay(tile, site.hex, site.turns)
    }

    private async lay(tileId: TileId, hex: Hex, turns: Side) {
        await this.submit(this.createPlayerAction(LayTile, { tileId, hex, turns }))
    }

    async storeTile() {
        const { tile: tileId, canStore } = this
        if (tileId === undefined || !canStore) return
        await this.submit(this.createPlayerAction(StoreTile, { tileId }))
    }

    networkOpen: boolean = $derived(
        this.acting && (this.machineState === MachineState.Networking || this.mayLeaveTiles)
    )
    networking: boolean = $derived(this.networkOpen && this.tile === undefined)
    rodsOpen: boolean = $derived(this.networking && this.gameState.turn.rods < RODS_PER_TURN)
    lifted = $derived(this.chosen('lifted'))
    rodPlaces: Link[] = $derived.by(() => {
        const { me, lifted, gameState } = this
        if (!this.rodsOpen || !me) return []
        if (lifted) return this.placesToMove(lifted)
        return me.rodsLeft() > 0 ? gameState.rodPlaces(me.playerId) : []
    })
    looseRods: Link[] = $derived(
        this.rodsOpen && this.me
            ? this.gameState
                  .looseRods(this.me.playerId)
                  .filter((rod) => this.placesToMove(rod).length > 0)
            : []
    )

    // A rod moved a second time in a turn does not go back to where it came from: Undo does that.
    private placesToMove(rod: Link): Link[] {
        const { me, gameState } = this
        if (!me) return []
        const places = gameState.rodPlacesWithout(me.playerId, rod)
        if (gameState.turn.rods === 0) return places
        const lastMove = this.actions
            .filter(isMoveRod)
            .findLast(({ playerId }) => playerId === me.playerId)
        if (!lastMove || !sameLink(lastMove.to, rod)) return places
        return places.filter((place) => !sameLink(place, lastMove.from))
    }

    async pressRod(link: Link) {
        const isLifted = this.lifted && sameLink(this.lifted, link)
        this.choose('lifted', isLifted ? undefined : link)
    }

    async pressRodPlace(link: Link) {
        const { lifted } = this
        await this.submit(
            lifted
                ? this.createPlayerAction(MoveRod, { from: lifted, to: link })
                : this.createPlayerAction(PlaceRod, { link })
        )
    }

    async startProducing() {
        if (this.networkOpen) await this.submit(this.createPlayerAction(StartProducing, {}))
    }

    producing: boolean = $derived(this.acting && this.machineState === MachineState.Producing)
    usable: Lot[] = $derived(this.network?.lots() ?? [])
    income: SomeStock = $derived.by(() => {
        const income: SomeStock = {}
        if (!this.networking) return income
        for (const { tile } of this.usable) {
            if (!tile.supply) continue
            const { good, amount } = tile.supply
            income[good] = (income[good] ?? 0) + amount
        }
        return income
    })
    startingStock: SomeStock = $derived.by(() => {
        const { me, income } = this
        const stock: SomeStock = {}
        for (const item of ITEMS) stock[item] = (me?.schedule[item] ?? 0) + (income[item] ?? 0)
        return stock
    })
    workshops: Workshop[] = $derived.by(() => {
        const { me, gameState } = this
        const workshops = new Map<Item, Workshop>()
        if (!me) return []
        for (const { tile } of this.usable) {
            if (!tile.recipe) continue
            const { output } = tile.recipe
            const known = workshops.get(output)
            const ready = gameState.canMake(me.playerId, tile.id) ? tile.id : undefined
            if (known) known.tileIds.push(tile.id)
            else workshops.set(output, { recipe: tile.recipe, tileIds: [tile.id], ready })
        }
        return [...workshops.values()]
    })
    hasRole(role: Role): boolean {
        return this.usable.some(({ tile }) => tile.role === role)
    }

    private readonly makes = new PressQueue<Item>(() => this.waitForVisibleTransitionSettled())

    async make(output: Item) {
        if (this.makes.current !== undefined) return this.makes.push(output)
        if (this.busy) return
        await this.makes.run(output, async (item) => {
            const ready = this.workshops.find(({ recipe }) => recipe.output === item)?.ready
            if (!this.producing || ready === undefined) return false
            await this.submit(this.createPlayerAction(Make, { tileId: ready }))
            return true
        })
    }

    canCigar: boolean = $derived(
        this.producing &&
            this.me !== undefined &&
            this.gameState.mayPlaceCigar(this.me.playerId) &&
            this.gameState.cigarPlaces(this.me.playerId).length > 0
    )
    cigarPlaces: Link[] = $derived(
        this.canCigar && this.chosen('cigar') && this.me
            ? this.gameState.cigarPlaces(this.me.playerId)
            : []
    )

    takeCigar() {
        this.choose('cigar', this.chosen('cigar') ? undefined : true)
    }

    async pressCigarPlace(link: Link) {
        await this.submit(this.createPlayerAction(PlaceCigar, { link }))
    }

    canTreat(genre: Genre): boolean {
        return (
            this.producing &&
            this.me !== undefined &&
            this.gameState.canTreatReviewer(this.me.playerId, genre)
        )
    }

    async treat(genre: Genre) {
        if (this.canTreat(genre)) {
            await this.submit(this.createPlayerAction(TreatReviewer, { genre }))
        }
    }

    movies: MovieCounts = $derived(
        this.me ? this.gameState.moviesReady(this.me.playerId) : { action: 0, girlie: 0, sciFi: 0 }
    )
    releasing: MovieCounts = $derived.by(() => {
        const kept = this.chosen('kept')
        const { action, girlie, sciFi } = this.movies
        return {
            action: action - (kept?.action ?? 0),
            girlie: girlie - (kept?.girlie ?? 0),
            sciFi: sciFi - (kept?.sciFi ?? 0)
        }
    })
    canRelease: boolean = $derived(
        this.producing &&
            this.me !== undefined &&
            this.gameState.canReleaseMovies(this.me.playerId, this.movies)
    )

    choosesMovies: boolean = $derived(this.canRelease && this.chosen('releasing') === true)

    async startReleasing() {
        if (countItems(this.movies) > 1) this.choose('releasing', true)
        else await this.release()
    }

    keepMovie(genre: Genre, isKept: boolean) {
        const kept = this.chosen('kept') ?? { action: 0, girlie: 0, sciFi: 0 }
        const next = Math.min(Math.max(kept[genre] + (isKept ? 1 : -1), 0), this.movies[genre])
        const change = { ...kept, [genre]: next }
        this.choose('kept', GENRES.some((one) => change[one] > 0) ? change : undefined)
    }

    async release() {
        const { releasing } = this
        if (!this.canRelease || countItems(releasing) === 0) return
        await this.submit(this.createPlayerAction(ReleaseMovies, { movies: releasing }))
    }

    aboard: boolean = $derived(
        (this.producing || this.networking) &&
            this.me !== undefined &&
            this.gameState.isAboard(this.me.playerId)
    )
    // The ship sails on after a pre-release, but its panel keeps its place until the turn ends.
    offersShip: boolean = $derived(
        this.aboard ||
            (this.producing &&
                this.actions
                    .slice(this.actions.findLastIndex(isStartProducing) + 1)
                    .some(isShowPreRelease))
    )
    showable: PreReleaseGood[] = $derived.by(() => {
        const { me, gameState } = this
        return me && this.producing
            ? PRE_RELEASE_GOODS.filter((good) => gameState.canShowPreRelease(me.playerId, good))
            : []
    })

    async show(good: PreReleaseGood) {
        if (this.showable.includes(good)) {
            await this.submit(this.createPlayerAction(ShowPreRelease, { good }))
        }
    }

    sailing: boolean = $derived(this.acting && this.machineState === MachineState.MovingShip)
    ports: Lot[][] = $derived(this.sailing ? this.gameState.shipDestinations() : [])

    async sailTo([lot]: Lot[]) {
        await this.submit(this.createPlayerAction(MoveShip, { tileId: lot.tile.id }))
    }

    tooMany: number = $derived(this.producing && this.me ? this.me.goodsOverRoom() : 0)
    packing: boolean = $derived(this.tooMany > 0 && this.chosen('packing') === true)
    private thrownInOrder: Thrown = $derived.by(() => {
        const { me, tooMany } = this
        if (!me || tooMany === 0) return []
        const chosen = this.chosen('thrown')
        return chosen && isThrowOf(me.schedule, chosen, tooMany)
            ? chosen
            : defaultThrown(me.schedule, tooMany)
    })
    thrown: SomeStock = $derived(stockOf(this.thrownInOrder))

    keep(item: Item) {
        if (this.me) this.choose('thrown', keepInstead(this.me.schedule, this.thrownInOrder, item))
    }

    throwAway(item: Item) {
        if (this.tooMany > 0) this.choose('thrown', throwInstead(this.thrownInOrder, item))
    }

    async endTurn() {
        if (!this.producing) return
        if (this.tooMany > 0 && !this.packing) this.choose('packing', true)
        else {
            await this.submit(this.createPlayerAction(EndTurn, { discards: this.thrown }))
        }
    }

    async submit(action: GameAction): Promise<void> {
        if (this.busy) return
        this.inspected = undefined
        await this.applyAction(action)
    }

    turnRestart: TurnRestart | undefined = $derived(
        this.acting && this.me && this.undoableAction
            ? turnRestart(this.actions, this.me.playerId)
            : undefined
    )

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target && !this.busy) await this.undoCommittedAction(target)
    }

    latestStep: GameAction[] = $derived.by(() => {
        const start = this.actions
            .slice(0, -1)
            .findLastIndex(
                (action, index) => !this.shouldAutoStepAction(action, this.actions[index + 1])
            )
        return this.actions.slice(start + 1)
    })

    override beforeNewState(_transition: PresentedTransition): void {
        this.inspected = undefined
    }

    take: number = $derived(takeOf(this.gameState))

    tilesLeft: number = $derived(
        this.gameState.drawPile.remaining +
            this.gameState.discardPile.remaining +
            this.gameState.players.reduce((sum, { handCount }) => sum + handCount, 0)
    )

    inspected: Lot | 'cannes' | undefined = $state.raw()

    inspect(what: Lot | 'cannes') {
        const { inspected } = this
        const isSame =
            inspected === what ||
            (typeof inspected === 'object' &&
                typeof what === 'object' &&
                inspected.tile.id === what.tile.id)
        this.inspected = isSame ? undefined : what
    }

    isAidOpen: boolean = $state(false)
    mapFills: boolean = $state(false)

    readonly layout = new TableLayout()

    colorOf(playerId?: string): string {
        return this.colors.getPlayerBgColorValue(playerId)
    }

    inkOn(playerId?: string): string {
        return this.colors.getPlayerTextColorValue(playerId)
    }
}
