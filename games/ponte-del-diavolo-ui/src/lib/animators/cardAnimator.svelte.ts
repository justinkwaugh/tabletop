import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import type { HydratedPonteGameState, TileColor } from '@tabletop/ponte-del-diavolo'
import type { PonteGameSession } from '$lib/model/session.svelte.js'
import { landingOf } from './boardAnimator.svelte.js'
import { ANIMATED_KINDS, QUICK, isQuick } from './motion.js'

// How long the colours take to trade after a swap; Undo and history take it back in QUICK.
const TRADE = 0.45
// White's pass shows on the cards (PASSED and LAST TURN), fading in over this as the move that
// passes lands. Undo and history show the labels at once.
const PASS_FADE = 0.18

type Step = TransitionStep<HydratedPonteGameState, AnimationContext>
// A side's colour and whether it plays, before and after the swap.
export type Trade = { from: TileColor; to: TileColor; wasActive: boolean; active: boolean }
// The parts of a card the trade moves: its name band, island, and the playing side's water line
// (`ring`) and raised walls (`walls` inside the card, `lift` beneath it), each as it was (`old-`)
// laid over itself as it is; and the label in its band.
export type CardPart =
    | 'band'
    | 'island'
    | 'ring'
    | 'walls'
    | 'lift'
    | 'old-band'
    | 'old-island'
    | 'old-ring'
    | 'old-walls'
    | 'old-lift'
    | 'label'

// A trade playing: its timeline, how long it lasts, whose card it wipes from the left, and the
// card parts it moves.
interface RunningTrade {
    timeline: gsap.core.Timeline
    duration: number
    first: string
    parts: Set<HTMLElement>
}

// Whether a state shows white's pass on the cards: from it until the game ends.
function showsPass(state: HydratedPonteGameState): boolean {
    return state.lightPassed && state.result === undefined
}

// The player cards' part in a move: after a swap each card's new colour sweeps across its old
// one, the two cards from opposite ends, and the playing water line crosses over meanwhile; after
// white's pass the cards' PASSED and LAST TURN fade in.
export class CardAnimator {
    // The players whose colours are trading, each with the colour it had and has.
    trading: ReadonlyMap<string, Trade> = $state.raw(new Map())
    // White's pass, and who plays on, as the cards show them while the move that passes plays,
    // ahead of the state.
    private passShown: { active: readonly string[] } | undefined = $state.raw(undefined)
    // The state the last step reached, which the cards show until it is published: in a replay
    // of several actions the published state stays as it was until the last has played.
    private reached: HydratedPonteGameState | undefined = $state.raw(undefined)

    private readonly nodes = new Map<string, HTMLElement>()
    private readonly listener = (step: Step) => this.present(step)
    // The trade playing, which a card built afresh while it plays (the Players tab opened, the
    // side column unfolded) joins where it is.
    private trade: RunningTrade | undefined
    // The fade of the pass's labels, laid out with its step, and the labels it fades in.
    private passFade: gsap.core.Timeline | undefined
    private readonly fading = new Set<HTMLElement>()

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        const stopHearing = this.session.onPublish(() => this.published())
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            stopHearing()
            this.published()
        }
    }

    // A state is published, silently or as the last step's: the cards show it as it is.
    private published() {
        this.endTrade()
        if (this.trading.size > 0) this.trading = new Map()
        this.settleLabels()
        this.reached = undefined
    }

    // The state the cards show, outside a trade or a pass fading in.
    private get shown(): HydratedPonteGameState {
        return this.reached ?? this.session.gameState
    }

    part(playerId: string, part: CardPart): Attachment<HTMLElement> {
        const key = `${playerId}-${part}`
        return (node) => {
            this.nodes.set(key, node)
            const trade = this.trade
            if (trade !== undefined && this.trading.has(playerId)) {
                this.move(playerId, part, node, trade)
            }
            if (part === 'label' && this.passShown !== undefined && this.passFade !== undefined) {
                this.fadeIn(node, this.passFade)
            }
            return () => {
                if (this.nodes.get(key) === node) this.nodes.delete(key)
            }
        }
    }

    // The colour a card shows: as it is, or as the trade leaves it.
    colorOf(playerId: string): TileColor {
        return this.trading.get(playerId)?.to ?? this.shown.colorOf(playerId)
    }

    // Whether the cards show white's pass: as the state does, or as the move playing leaves it.
    passed(): boolean {
        return this.passShown !== undefined || showsPass(this.shown)
    }

    // Whether a card shows its side playing: as it is, or as the trade leaves it, so the turn
    // passes with the colours rather than after them.
    activeOf(playerId: string): boolean {
        return (
            this.trading.get(playerId)?.active ??
            (this.passShown?.active ?? this.shown.activePlayerIds).includes(playerId)
        )
    }

    private node(playerId: string, part: CardPart): HTMLElement | undefined {
        return this.nodes.get(`${playerId}-${part}`)
    }

    private async present(step: Step) {
        this.endTrade()
        this.trading = new Map()
        this.settleLabels()
        if (this.session.presentationAbandoned) return
        const { kind, from, to, action, animationContext } = step
        // A switch of view while the step plays has published another state, which the step
        // must not cover once it ends.
        animationContext.afterAnimations(() => {
            if (!this.session.presentationAbandoned) this.reached = to
        })
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const quick = isQuick(kind, action)
        if (!quick && action !== undefined && !showsPass(from) && showsPass(to)) {
            this.showPass(step, to.activePlayerIds, landingOf(action.type))
        }
        if (from.swapped !== to.swapped) await this.startTrade(step, quick)
    }

    // Ends the trade playing, if any, and clears what it wrote on the cards it moved: stopped part
    // way, by a switch of view or the next step, its water line would stay as faint as it was.
    private endTrade() {
        const trade = this.trade
        if (trade === undefined) return
        this.trade = undefined
        trade.timeline.kill()
        const parts = [...trade.parts]
        gsap.killTweensOf(parts)
        gsap.set(parts, { clearProps: 'opacity,clipPath' })
    }

    // Ends any labels fading in, the cards then showing the state as it is.
    private settleLabels() {
        this.passFade?.kill()
        this.passFade = undefined
        const labels = [...this.fading]
        if (labels.length > 0) {
            gsap.killTweensOf(labels)
            gsap.set(labels, { clearProps: 'opacity' })
            this.fading.clear()
        }
        this.passShown = undefined
    }

    // The pass's labels fade in so they stand as the move lands: at once for a pass, over the
    // end of the tile's rise or the bridge's drop for a move after which white must pass. The
    // fade's place and length are fixed as the step is laid out; the labels the pass shows join
    // it as they are drawn.
    private showPass({ animationContext }: Step, active: readonly string[], landing: number) {
        const at = Math.max(0, landing - PASS_FADE)
        const fade = gsap.timeline()
        fade.to({}, { duration: PASS_FADE }, 0)
        this.passFade = fade
        const timeline = animationContext.actionTimeline
        timeline.call(
            () => {
                if (this.passFade === fade && !this.session.presentationAbandoned) {
                    this.passShown = { active }
                }
            },
            undefined,
            at
        )
        timeline.add(fade, at)
    }

    // A label the pass shows fades in where the pass's fade stands.
    private fadeIn(node: HTMLElement, fade: gsap.core.Timeline) {
        const tween = gsap.fromTo(
            node,
            { opacity: 0 },
            { opacity: 1, duration: PASS_FADE, ease: 'power1.out', clearProps: 'opacity' }
        )
        this.fading.add(node)
        fade.add(tween, 0)
        tween.totalTime(Math.min(fade.time(), PASS_FADE), true)
    }

    private async startTrade({ from, to, animationContext }: Step, quick: boolean) {
        if (from === undefined) return
        this.trading = new Map(
            to.players.map((player) => [
                player.playerId,
                {
                    from: from.colorOf(player.playerId),
                    to: to.colorOf(player.playerId),
                    wasActive: from.activePlayerIds.includes(player.playerId),
                    active: to.activePlayerIds.includes(player.playerId)
                }
            ])
        )
        await tick()
        const trade = {
            timeline: gsap.timeline(),
            duration: quick ? QUICK : TRADE,
            first: to.players[0]?.playerId ?? '',
            parts: new Set<HTMLElement>()
        }
        this.trade = trade
        // The trade lasts its full length even with no card to move as it starts (the History tab
        // shown, the side column folded), so a card built while it plays joins a running trade
        // rather than one already over.
        trade.timeline.to({}, { duration: trade.duration }, 0)
        animationContext.actionTimeline.add(trade.timeline, 0)
        for (const { playerId } of to.players) {
            for (const part of MOVED) {
                const node = this.node(playerId, part)
                if (node !== undefined) this.move(playerId, part, node, trade)
            }
        }
        animationContext.afterAnimations(() => {
            if (this.trade !== trade) return
            this.endTrade()
            this.trading = new Map()
        })
    }

    // A card part's motion in the trade, set where the trade's playhead stands: from its start as
    // the trade begins, part way through for a card built afresh while it plays.
    private move(
        playerId: string,
        part: CardPart,
        node: HTMLElement,
        { timeline, duration, first, parts }: RunningTrade
    ) {
        const tween = motionOf(part, node, duration, playerId === first)
        if (tween === undefined) return
        parts.add(node)
        timeline.add(tween, 0)
        tween.totalTime(Math.min(timeline.time(), duration), true)
    }
}

// The parts the trade moves.
const MOVED: readonly CardPart[] = [
    'old-band',
    'old-island',
    'old-ring',
    'old-walls',
    'old-lift',
    'ring',
    'walls',
    'lift'
]

// The old colour is wiped off the new, from the left on the first card and the right on the
// second; the playing side's water line and raised walls fade across meanwhile.
function motionOf(
    part: CardPart,
    node: HTMLElement,
    duration: number,
    fromLeft: boolean
): gsap.core.Tween | undefined {
    switch (part) {
        case 'old-band':
        case 'old-island':
            return gsap.fromTo(
                node,
                { clipPath: 'inset(0% 0% 0% 0%)' },
                {
                    clipPath: fromLeft ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)',
                    duration,
                    ease: 'power2.inOut'
                }
            )
        case 'old-ring':
        case 'old-walls':
        case 'old-lift':
            return gsap.fromTo(node, { opacity: 1 }, { opacity: 0, duration, ease: 'power1.inOut' })
        case 'ring':
        case 'walls':
        case 'lift':
            return gsap.fromTo(
                node,
                { opacity: 0 },
                { opacity: 1, duration, ease: 'power1.inOut', clearProps: 'opacity' }
            )
        default:
            return undefined
    }
}
