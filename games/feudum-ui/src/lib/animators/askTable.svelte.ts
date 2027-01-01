import type { HydratedFeudumGameState } from '@tabletop/feudum'
import { askStand, type AskGround, type AskGroup, type AskStand } from '$lib/model/askTabs.js'
import type { FlowPlay } from '$lib/model/cardFlows.js'
import type { FlightAnimator } from './flightAnimator.svelte.js'
import type { PlateTallyAnimator } from './plateTallyAnimator.svelte.js'
import { ViewPlacer } from './viewPlacer.svelte.js'

interface AskAim<Piece> {
    readonly decision: string | undefined
    readonly open: readonly Piece[]
    readonly turns: number
}

interface AskDraft<Piece> {
    readonly open: readonly Piece[]
    readonly play: FlowPlay | undefined
    sendingLast(): () => void
}

export interface AskSetting<Draft> {
    readonly draft: Draft
    readonly flights: FlightAnimator
    readonly tallies: PlateTallyAnimator
    readonly playerId: () => string | undefined
    readonly state: () => HydratedFeudumGameState
    readonly decision: () => string | undefined
}

/** R-X.1 Presses show on the seat's own table alone; nothing is sent before the last answer. */
export abstract class AskTable<Piece, Group extends AskGroup, Draft extends AskDraft<Piece>> {
    readonly placer = new ViewPlacer<AskGround<Group>, AskStand<Group>>(askStand, (stand) =>
        stand.some(({ groups }) => groups.length > 1)
    )
    private aimed: AskAim<Piece> | undefined = $state.raw()
    isSending = false

    constructor(protected readonly setting: AskSetting<Draft>) {}

    get draft(): Draft {
        return this.setting.draft
    }

    protected abstract shown(): () => void

    protected abstract piecesOf(group: Group): readonly Piece[]

    get aim(): AskAim<Piece> | undefined {
        return this.aimed?.decision === this.setting.decision() ? this.aimed : undefined
    }

    turnsTo(group: Group): boolean {
        const { aim } = this
        return !aim || this.piecesOf(group).some((piece) => aim.open.includes(piece))
    }

    press(change: () => void) {
        const fly = this.shown()
        change()
        if (!this.draft.play) {
            fly()
            this.turnToTheOpen()
        }
    }

    sent() {
        this.aimed = undefined
    }

    private turnToTheOpen() {
        const { open } = this.draft
        const seen = (this.placer.stand ?? []).flatMap(({ groups }) =>
            groups.flatMap((group) => this.piecesOf(group))
        )
        if (open.length > 0 && !open.some((piece) => seen.includes(piece))) {
            this.aimed = {
                decision: this.setting.decision(),
                open,
                turns: (this.aim?.turns ?? 0) + 1
            }
        }
    }
}
