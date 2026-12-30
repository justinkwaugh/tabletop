import type { GameAction, PlayerAction } from '@tabletop/common'
import {
    GameSession,
    type PresentedTransition,
    undoableStagedSelection
} from '@tabletop/frontend-components'
import {
    type ActionType,
    BuildStatus,
    MachineState,
    isIntroductory,
    simultaneousGroupId,
    type Brand,
    type HorselessProjectedState,
    type HydratedHorselessGameState,
    type HydratedHorselessPlayerState
} from '@tabletop/horseless-carriage'
import { PUBLIC_ROOM, roomOf, type Room } from '$lib/definitions/rooms.js'
import { haltsHistory, sinceLastHalt } from '$lib/history/historyStops.js'
import { CardDesk } from './cardDesk.svelte.js'
import { FocusDesk } from './focusDesk.svelte.js'
import { Interludes } from './interludes.svelte.js'
import { RaceDrive } from '$lib/race/raceDrive.svelte.js'
import { ResearchDesk } from './researchDesk.svelte.js'
import { SalesDesk } from './salesDesk.svelte.js'
import {
    STAGES,
    amendPlan,
    chooseStage,
    pushStage,
    type PlanChange,
    type Selection,
    type SelectionValues,
    type Stage
} from './stagedSelection.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'
import { WorksDesk } from './worksDesk.svelte.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<HorselessProjectedState, HydratedHorselessGameState>
>[0]

export type Place = 'factory' | 'market' | 'research' | 'focus' | 'race'

const PLACES: Partial<Record<MachineState, Place>> = {
    [MachineState.Building]: 'factory',
    [MachineState.Researching]: 'research',
    [MachineState.SettingFocus]: 'focus'
}

export class HorselessGameSession extends GameSession<
    HorselessProjectedState,
    HydratedHorselessGameState
> {
    introductory: boolean = $derived(isIntroductory(this.game.config))

    me: HydratedHorselessPlayerState | undefined = $derived(this.myPlayerState)
    machineState: MachineState = $derived(this.gameState.machineState)
    year: number = $derived(this.gameState.year)

    acting: boolean = $derived(
        !this.isViewingHistory &&
            this.gameState.result === undefined &&
            this.isMyTurn &&
            this.me !== undefined &&
            this.gameState.activePlayerIds.includes(this.me.playerId)
    )

    private decision: string = $derived(
        [this.year, this.machineState, this.me?.playerId, this.acting].join()
    )
    private stored: { decision: string; selection: Selection } = $state.raw({
        decision: '',
        selection: {}
    })
    selection: Selection = $derived(
        this.stored.decision === this.decision && !this.isViewingHistory
            ? this.stored.selection
            : {}
    )

    readonly works: WorksDesk
    readonly research: ResearchDesk
    readonly focus: FocusDesk
    readonly sales: SalesDesk
    readonly cards: CardDesk
    readonly interludes: Interludes
    readonly race: RaceDrive

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                STAGES,
                () => this.selection,
                (selection) => this.select(selection)
            )
        )
        this.works = new WorksDesk(this)
        this.research = new ResearchDesk(this)
        this.focus = new FocusDesk(this)
        this.sales = new SalesDesk(this)
        this.cards = new CardDesk(this)
        this.interludes = new Interludes(this)
        this.race = new RaceDrive(this)
    }

    // Everyone builds at the same time; what the others do leaves your own plan alone.
    protected override keepsLocalSelections(transition: PresentedTransition): boolean {
        return transition.kind === 'other-action' || transition.kind === 'reconciliation'
    }

    private select(selection: Selection) {
        const { plan } = selection
        const isPlanChanged = plan !== this.selection.plan
        this.stored = { decision: this.decision, selection }
        // Handing a plan in clears the selection, and leaves what is saved to go back to.
        if (plan && isPlanChanged) this.works.keepSaved()
    }

    chosen<S extends Stage>(stage: S): SelectionValues[S] | undefined {
        return this.selection[stage]?.value
    }

    choose<S extends Stage>(stage: S, value: SelectionValues[S] | undefined) {
        if (this.busy) return
        this.select(chooseStage(this.selection, stage, value))
    }

    // An automatic choice, which Undo passes over.
    suggest<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(chooseStage(this.selection, stage, value, 'auto'))
    }

    push<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(pushStage(this.selection, stage, value))
    }

    amendPlan(change: PlanChange) {
        if (this.busy) return
        this.select(amendPlan(this.selection, change))
    }

    // Set by the table as it is laid out.
    compact: boolean = $state(false)
    aidOpen: boolean = $state(false)
    boardFills: boolean = $state(false)
    /** Whether the keyboard turns, mirrors and removes pieces in the player's own factory. */
    keysReachFactory: boolean = $derived.by(
        () => this.place === 'factory' && this.isAtHome && !this.aidOpen
    )
    /** Whether the keys to the places hang over the stage. A phone has them in its bar. */
    keysHang: boolean = $derived.by(
        () => !this.compact && !this.boardFills && !this.interludes.current
    )

    // Where several play on one device, each starts afresh.
    private step: string = $derived(
        [this.year, this.machineState, this.me?.playerId, this.gameState.result].join()
    )
    private wanderedTo: { step: string; place: Place } | undefined = $state.raw()
    /** Where the step in progress is decided. */
    home: Place = $derived.by(() =>
        this.gameState.result ? 'race' : (PLACES[this.machineState] ?? 'market')
    )
    place: Place = $derived.by(() =>
        this.wanderedTo?.step === this.step ? this.wanderedTo.place : this.home
    )

    goTo(place: Place) {
        this.wanderedTo = { step: this.step, place }
    }

    private visiting: { step: string; playerId: string; from: Place } | undefined = $state.raw()
    private visited: string | undefined = $derived(
        this.visiting?.step === this.step ? this.visiting.playerId : undefined
    )
    host: HydratedHorselessPlayerState = $derived.by(() => {
        const wanted = this.visited ?? this.me?.playerId
        return (
            this.gameState.players.find(({ playerId }) => playerId === wanted) ??
            this.gameState.players[0]
        )
    })

    isAtHome: boolean = $derived.by(() => this.host.playerId === this.me?.playerId)

    /** Whether the player went to look at somebody else's factory. */
    isVisiting: boolean = $derived.by(
        () => this.place === 'factory' && this.visited !== undefined && !this.isAtHome
    )

    /** Whose color the walls have: that of the factory on view, or else the player's own. */
    room: Room = $derived.by(() => {
        const owner = this.place === 'factory' ? this.host : this.me
        return owner ? roomOf(this.colors, owner.playerId) : PUBLIC_ROOM
    })

    /** Opens a factory. From somebody else's, a player's own card leads back to where they were. */
    visit(playerId: string) {
        const from = this.isVisiting ? this.visiting?.from : undefined
        if (from && playerId === this.me?.playerId) {
            this.visiting = undefined
            this.goTo(from)
            return
        }
        this.visiting = { step: this.step, playerId, from: from ?? this.place }
        this.goTo('factory')
    }

    showWorks() {
        this.visiting = undefined
        this.goTo('factory')
    }

    /** Those ahead of the player who still have to build this year. */
    ahead: string[] = $derived.by(() => {
        const order = this.gameState.inEngineeringOrder()
        const own = order.findIndex(({ playerId }) => playerId === this.me?.playerId)
        return order
            .slice(0, own)
            .filter(({ building }) => building !== BuildStatus.Built)
            .map(({ playerId }) => playerId)
    })

    async submit(action: PlayerAction & { type: ActionType }): Promise<void> {
        if (this.busy) return
        const group = simultaneousGroupId(this.gameState, action.type)
        await this.applyAction(group ? { ...action, simultaneousGroupId: group } : action)
    }

    nameOf(playerId: string): string {
        return playerId === this.me?.playerId ? 'You' : this.getPlayerName(playerId)
    }

    brandOf(playerId: string): Brand {
        return this.gameState.getPlayerState(playerId).brand
    }

    colorOf(playerId?: string): string {
        return this.colors.getPlayerBgColorValue(playerId)
    }

    inkOn(playerId?: string): string {
        return this.colors.getPlayerTextColorValue(playerId)
    }

    turnRestart: TurnRestart | undefined = $derived.by(() => {
        if (!this.acting || this.me === undefined || !this.undoableAction) return undefined
        const reach = this.actions.length - this.undoableActions({ stopAtReveal: false }).length
        return turnRestart(this.actions, reach, this.me.playerId)
    })

    async restartTurn() {
        const target = this.turnRestart?.target
        if (target === undefined || this.busy) return
        await this.undoCommittedAction(target)
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction): boolean {
        return !haltsHistory(action) && super.shouldAutoStepAction(action, next)
    }

    /** What had just happened at a halt in the history. */
    latestStep: GameAction[] = $derived(
        sinceLastHalt(this.actions, (action, next) => this.shouldAutoStepAction(action, next))
    )
}
