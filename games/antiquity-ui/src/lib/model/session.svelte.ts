import type { GameAction, PlayerAction } from '@tabletop/common'
import {
    GameSession,
    type PresentedTransition,
    type TitlePreferences,
    undoableStagedSelection
} from '@tabletop/frontend-components'
import {
    AntiquityPreferenceDefinition,
    MachineState,
    isIntroductory,
    simultaneousGroupId,
    type ActionType,
    type AntiquityPreferences,
    type AntiquityProjectedState,
    type HydratedAntiquityGameState,
    type HydratedAntiquityPlayerState
} from '@tabletop/antiquity'
import {
    STAGES,
    chooseStage,
    pushStage,
    reviseStage,
    type Selection,
    type SelectionValues,
    type Stage,
    type Tool
} from './stagedSelection.js'
import { CityDesk } from './cityDesk.svelte.js'
import { LandDesk } from './landDesk.svelte.js'
import { BurdenDesk } from './burdenDesk.svelte.js'
import { MarketDesk } from './marketDesk.svelte.js'
import { haltsHistory, sinceLastHalt } from '$lib/history/historyStops.js'
import { restaged } from './restaged.js'
import { turnRestart, type TurnRestart } from './turnRestart.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<AntiquityProjectedState, HydratedAntiquityGameState>
>[0]

function decisionOf(
    state: HydratedAntiquityGameState,
    playerId: string | undefined,
    acting: boolean
): string {
    return [state.round(), state.machineState, playerId, acting].join()
}

export type Place = 'cities' | 'countryside'
export type Shelf = 'build' | 'trade'

export class AntiquityGameSession extends GameSession<
    AntiquityProjectedState,
    HydratedAntiquityGameState
> {
    readonly preferences: TitlePreferences<typeof AntiquityPreferences> = this.createPreferences(
        AntiquityPreferenceDefinition
    )

    introductory: boolean = $derived(isIntroductory(this.game.config))

    me: HydratedAntiquityPlayerState | undefined = $derived(this.myPlayerState)
    machineState: MachineState = $derived(this.gameState.machineState)

    acting: boolean = $derived(
        !this.isViewingHistory &&
            this.gameState.result === undefined &&
            this.isMyTurn &&
            this.me !== undefined &&
            this.gameState.activePlayerIds.includes(this.me.playerId)
    )

    private decision: string = $derived(decisionOf(this.gameState, this.me?.playerId, this.acting))
    private stored: { decision: string; selection: Selection } = $state.raw({
        decision: '',
        selection: {}
    })
    selection: Selection = $derived(
        this.stored.decision === this.decision && !this.isViewingHistory
            ? this.stored.selection
            : {}
    )

    readonly city: CityDesk
    readonly land: LandDesk
    readonly burden: BurdenDesk
    readonly market: MarketDesk

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                STAGES,
                () => this.selection,
                (selection) => this.select(selection)
            )
        )
        this.city = new CityDesk(this)
        this.land = new LandDesk(this)
        this.burden = new BurdenDesk(this)
        this.market = new MarketDesk(this)
    }

    // Others build, store and bury at the same time as you; what they do leaves your own choices
    // alone.
    protected override keepsLocalSelections(transition: PresentedTransition): boolean {
        return transition.kind === 'other-action' || transition.kind === 'reconciliation'
    }

    // What the player's own Undo puts back in their hand, until a state other than an Undo's is
    // presented: a hosted Undo presents twice.
    private returning: { playerId: string; index: number; selection: Selection } | undefined

    override willUndo(action: GameAction): void {
        const { playerId, index } = action
        const selection = action.id === this.undoableAction?.id ? restaged(action) : undefined
        this.returning =
            selection && playerId !== undefined && index !== undefined
                ? { playerId, index, selection }
                : undefined
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction): boolean {
        return !haltsHistory(action) && super.shouldAutoStepAction(action, next)
    }

    latestStep: GameAction[] = $derived(
        sinceLastHalt(this.actions, (action, next) => this.shouldAutoStepAction(action, next))
    )

    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind !== 'undo') {
            this.returning = undefined
            return
        }
        const { incomingGameState: incoming, returning } = this
        if (!incoming || !returning || incoming.actionCount < returning.index) return
        if (!incoming.activePlayerIds.includes(returning.playerId)) return
        this.stored = {
            decision: decisionOf(incoming, returning.playerId, true),
            selection: returning.selection
        }
    }

    private select(selection: Selection) {
        this.stored = { decision: this.decision, selection }
    }

    tool: Tool | undefined = $derived(this.selection.tool?.value)

    chosen<S extends Stage>(stage: S): SelectionValues[S] | undefined {
        return this.selection[stage]?.value
    }

    choose<S extends Stage>(stage: S, value: SelectionValues[S] | undefined) {
        if (this.busy) return
        this.select(chooseStage(this.selection, stage, value))
    }

    // An automatic choice, so that Undo takes back the Action that led to it.
    suggest<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(chooseStage(this.selection, stage, value, 'auto'))
    }

    push<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(pushStage(this.selection, stage, value))
    }

    revise<S extends Stage>(stage: S, value: SelectionValues[S]) {
        if (this.busy) return
        this.select(reviseStage(this.selection, stage, value))
    }

    // Set by the table as it is laid out.
    compact: boolean = $state(false)
    mapFills: boolean = $state(false)

    aidOpen: boolean = $state(false)
    // Once a hotseat game is over nobody is at the table, so the aid follows the cities shown.
    aidPlayer: HydratedAntiquityPlayerState | undefined = $derived.by(
        () => this.me ?? (this.game.hotseat ? this.host : undefined)
    )

    // Where several play on one device, each starts afresh.
    step: string = $derived([this.gameState.round(), this.machineState, this.me?.playerId].join())
    private wanderedTo: { step: string; place: Place } | undefined = $state.raw()
    place: Place = $derived.by(() => {
        if (this.wanderedTo?.step === this.step) return this.wanderedTo.place
        const burying =
            this.machineState === MachineState.BuryingFamine ||
            (this.me !== undefined && this.me.gravesDue > 0)
        return this.machineState === MachineState.BuildingCities || (burying && this.acting)
            ? 'cities'
            : 'countryside'
    })

    goTo(place: Place) {
        this.wanderedTo = { step: this.step, place }
    }

    private visiting: { step: string; playerId: string } | undefined = $state.raw()
    host: HydratedAntiquityPlayerState = $derived.by(() => {
        const wanted =
            this.visiting?.step === this.step ? this.visiting.playerId : this.me?.playerId
        return (
            this.gameState.players.find(({ playerId }) => playerId === wanted) ??
            this.gameState.players[0]
        )
    })

    visit(playerId: string) {
        if (this.tool?.kind === 'look' && playerId !== this.host.playerId) {
            this.choose('tool', undefined)
        }
        this.visiting = { step: this.step, playerId }
        this.goTo('cities')
    }

    private fronted: { step: string; cityId: string } | undefined = $state.raw()
    front: string = $derived.by(() => {
        const { cities } = this.host.cities
        const wanted =
            this.fronted?.step === this.step ? this.fronted.cityId : this.burden.open[0]?.cityId
        return (cities.find(({ id }) => id === wanted) ?? cities[0])?.id ?? ''
    })

    showCity(cityId: string) {
        this.fronted = { step: this.step, cityId }
    }

    private opened: { decision: string; shelf: Shelf | undefined } | undefined = $state.raw()
    shelf: Shelf | undefined = $derived.by(() => {
        if (!this.compact || !this.city.building || this.place !== 'cities') return undefined
        if (this.market.isDealing) return 'trade'
        if (this.city.choosesSaint && !this.city.saint) return 'build'
        if (this.tool !== undefined || this.opened?.decision !== this.decision) return undefined
        return this.opened.shelf
    })

    browse(shelf: Shelf | undefined) {
        this.opened = { decision: this.decision, shelf }
        this.visiting = undefined
        this.goTo('cities')
        if (this.tool !== undefined) this.choose('tool', undefined)
    }

    canAct(type: ActionType): boolean {
        return this.acting && this.validActionTypes.includes(type)
    }

    canDeclare(type: ActionType): boolean {
        return (
            !this.isViewingHistory &&
            this.me !== undefined &&
            this.gameState.result === undefined &&
            this.validActionTypes.includes(type)
        )
    }

    async submit(action: PlayerAction & { type: ActionType }): Promise<void> {
        const group = simultaneousGroupId(this.gameState, action.playerId, action.type)
        if (group !== undefined) action.simultaneousGroupId = group
        await this.applyAction(this.withSupersededAction(action))
    }

    nameOf(playerId: string): string {
        return playerId === this.me?.playerId ? 'You' : this.getPlayerName(playerId)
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
}
