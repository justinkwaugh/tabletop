import { MediaQuery } from 'svelte/reactivity'
import { assertExists, type GameAction } from '@tabletop/common'
import {
    GameSession,
    undoableStagedSelection,
    type PresentedTransition
} from '@tabletop/frontend-components'
import {
    ActionType,
    BeginJourney,
    Discipline,
    HydratedBeginJourney,
    HydratedPlaceMaster,
    HydratedRecruitStudents,
    isPass,
    MachineState,
    Pass,
    PlaceMaster,
    RecruitStudents,
    resolveMigration,
    type BridgesGameState,
    type HydratedBridgesGameState,
    type Migration,
    type Placement
} from '@tabletop/bridges-of-shangri-la'
import { TOKEN_RADIUS } from '$lib/board/geometry.js'
import { tokenTone, type TokenTone } from '$lib/board/tokenTone.js'
import { actionsSinceOwn, marksOf, type BoardMarks } from '$lib/utils/boardMarks.js'
import {
    draftValue,
    TurnStageOrder,
    withDraftValue,
    withoutDraftValue,
    type TurnAction,
    type TurnDraft
} from './turnDraft.js'

type SessionOptions = ConstructorParameters<
    typeof GameSession<BridgesGameState, HydratedBridgesGameState>
>[0]

// Lets the session stop the motion the board is playing.
export type BoardMotion = { abandon(): void }

export type Standing = 'stronger' | 'weaker'

const SMALLEST_TAPPED_SLOT = 34

const TurnActions: readonly TurnAction[] = [
    ActionType.PlaceMaster,
    ActionType.RecruitStudents,
    ActionType.BeginJourney
]

export class BridgesGameSession extends GameSession<BridgesGameState, HydratedBridgesGameState> {
    private draft: TurnDraft = $state({})
    boardAnimator: BoardMotion | undefined

    private readBoardScale: () => number = $state.raw(() => 1)
    private touchScreen = new MediaQuery('(pointer: coarse)', false)

    // Slots too small to tap are chosen by their village, then from its picker.
    slotsByVillage: boolean = $derived(
        this.touchScreen.current && TOKEN_RADIUS * 2 * this.readBoardScale() < SMALLEST_TAPPED_SLOT
    )

    private hoveredDestination: number | undefined = $derived.by(() => {
        void this.origin
        return undefined
    })

    highlightedMarks: BoardMarks | undefined = $derived.by(() => {
        void this.gameState
        return undefined
    })

    constructor(options: SessionOptions) {
        super(options)
        this.localSelections.register(
            undoableStagedSelection(
                TurnStageOrder,
                () => this.reachableDraft,
                (draft) => {
                    this.draft = draft
                }
            )
        )
    }

    canAct: boolean = $derived(
        this.isMyTurn && !this.isViewingHistory && !this.gameState.result && !!this.myPlayer
    )

    deploying: boolean = $derived(
        this.myPlayer !== undefined && this.gameState.isDeploying(this.myPlayer.id)
    )

    recruitingSecond: boolean = $derived(
        this.gameState.machineState === MachineState.RecruitingStudents
    )

    availableActions: TurnAction[] = $derived(
        this.canAct ? TurnActions.filter((type) => this.validActionTypes.includes(type)) : []
    )

    canPass: boolean = $derived(this.canAct && this.validActionTypes.includes(ActionType.Pass))

    activeAction: TurnAction | undefined = $derived.by(() => {
        if (this.availableActions.length === 1) {
            return this.availableActions[0]
        }
        const chosen = draftValue(this.draft, 'action')
        return chosen && this.availableActions.includes(chosen) ? chosen : undefined
    })

    // A village whose picker is not offered must not take an Undo press.
    private reachableDraft: TurnDraft = $derived(
        this.activeAction === ActionType.BeginJourney || this.slotsByVillage
            ? this.draft
            : withoutDraftValue(this.draft, 'village')
    )

    private placements: Placement[] = $derived(
        this.gameState.board.villages.flatMap((_, village) =>
            Object.values(Discipline).map((masterType) => ({ village, masterType }))
        )
    )

    slotTargets: Placement[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        if (!playerId) {
            return []
        }
        const isValid =
            this.activeAction === ActionType.PlaceMaster
                ? HydratedPlaceMaster.isValidPlacement
                : this.activeAction === ActionType.RecruitStudents
                  ? HydratedRecruitStudents.isValidPlacement
                  : undefined
        if (!isValid) {
            return []
        }
        return this.placements.filter(
            (placement) => isValid(this.gameState, playerId, placement).valid
        )
    })

    private villagesWhere(isValid: (village: number) => boolean): number[] {
        return this.gameState.board.villages.map((_, village) => village).filter(isValid)
    }

    origins: number[] = $derived.by(() => {
        const playerId = this.myPlayer?.id
        return playerId && this.activeAction === ActionType.BeginJourney
            ? this.villagesWhere(
                  (village) =>
                      HydratedBeginJourney.isValidSourceVillage(this.gameState, playerId, village)
                          .valid
              )
            : []
    })

    origin: number | undefined = $derived.by(() => {
        const village = draftValue(this.draft, 'village')
        return village !== undefined && this.origins.includes(village) ? village : undefined
    })

    destinations: number[] = $derived.by(() => {
        const origin = this.origin
        return origin === undefined
            ? []
            : this.villagesWhere(
                  (village) =>
                      HydratedBeginJourney.isValidDestinationVillage(
                          this.gameState,
                          village,
                          origin
                      ).valid
              )
    })

    previewDestination: number | undefined = $derived.by(() => {
        const destination = this.hoveredDestination ?? draftValue(this.draft, 'destination')
        return destination !== undefined && this.destinations.includes(destination)
            ? destination
            : undefined
    })

    confirmableDestination: number | undefined = $derived.by(() => {
        const destination = draftValue(this.draft, 'destination')
        return destination !== undefined && this.destinations.includes(destination)
            ? destination
            : undefined
    })

    preview: Migration | undefined = $derived(
        this.origin === undefined || this.previewDestination === undefined
            ? undefined
            : this.migrationTo(this.previewDestination)
    )

    pickerVillage: number | undefined = $derived.by(() => {
        const village = draftValue(this.reachableDraft, 'village')
        return this.slotTargets.some((target) => target.village === village) ? village : undefined
    })

    migrationTo(destination: number): Migration {
        assertExists(this.origin, 'A migration needs an origin')
        return resolveMigration(this.gameState.board, this.origin, destination)
    }

    standingOf(village: number): Standing | undefined {
        if (this.updatingVisibleState || this.origin === undefined) {
            return undefined
        }
        if (village === this.origin) {
            return this.preview && (this.preview.originStronger ? 'stronger' : 'weaker')
        }
        return this.destinations.includes(village)
            ? this.migrationTo(village).originStronger
                ? 'weaker'
                : 'stronger'
            : undefined
    }

    readScaleFrom(read: () => number) {
        this.readBoardScale = read
    }

    get presentingState(): HydratedBridgesGameState | undefined {
        return this.incomingGameState
    }

    marks: BoardMarks = $derived.by(() => {
        if (this.highlightedMarks) {
            return this.highlightedMarks
        }
        if (this.isViewingHistory) {
            return marksOf(this.currentAction ? [this.currentAction] : [])
        }
        return this.gameState.result
            ? marksOf(this.actions.slice(-1))
            : marksOf(actionsSinceOwn(this.actions, this.myPlayer?.id))
    })

    toneOf(playerId: string): TokenTone {
        return tokenTone(this.colors.getPlayerUiColor(playerId))
    }

    isInDeployment: boolean = $derived(
        this.gameState.activePlayerIds.some((playerId) => this.gameState.isDeploying(playerId))
    )

    chooseAction(action: TurnAction) {
        if (this.busy || !this.availableActions.includes(action)) {
            return
        }
        this.draft =
            draftValue(this.draft, 'action') === action
                ? withoutDraftValue(this.draft, 'action')
                : withDraftValue(this.draft, 'action', action)
    }

    chooseOrigin(village: number) {
        if (this.busy || !this.origins.includes(village)) {
            return
        }
        this.draft =
            this.origin === village
                ? withoutDraftValue(this.draft, 'village')
                : withDraftValue(this.draft, 'village', village)
    }

    openPicker(village: number) {
        if (this.busy || !this.slotTargets.some((target) => target.village === village)) {
            return
        }
        this.draft = withDraftValue(this.draft, 'village', village)
    }

    closePicker() {
        this.draft = withoutDraftValue(this.draft, 'village')
    }

    hoverDestination(village: number | undefined) {
        this.hoveredDestination = village
    }

    considerDestination(village: number) {
        if (this.busy || !this.destinations.includes(village)) {
            return
        }
        this.draft = withDraftValue(this.draft, 'destination', village)
    }

    highlight(marks: BoardMarks | undefined) {
        this.highlightedMarks = marks
    }

    async chooseSlot(placement: Placement) {
        switch (this.activeAction) {
            case ActionType.PlaceMaster:
                await this.applyAction(this.createPlayerAction(PlaceMaster, { placement }))
                return
            case ActionType.RecruitStudents:
                await this.applyAction(this.createPlayerAction(RecruitStudents, { placement }))
        }
    }

    async migrateTo(destination: number) {
        const from = this.origin
        if (from === undefined || !this.destinations.includes(destination)) {
            return
        }
        await this.applyAction(this.createPlayerAction(BeginJourney, { from, to: destination }))
    }

    async pass() {
        if (this.canPass) {
            await this.applyAction(this.createPlayerAction(Pass))
        }
    }

    override shouldAutoStepAction(action: GameAction, next?: GameAction) {
        return isPass(action) || super.shouldAutoStepAction(action, next)
    }

    override beforeNewState({ kind }: PresentedTransition): void {
        if (kind === 'view-switch') {
            this.boardAnimator?.abandon()
        }
        this.hoveredDestination = undefined
    }
}
