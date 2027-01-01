import { assertExists } from '@tabletop/common'
import {
    barrelRoom,
    collectGroup,
    CollectLandscapes,
    collectLandscapesOffer,
    collectLandscapesPreview,
    type HydratedFeudumGameState,
    putSulfurInBarrel,
    sum,
    takeInfluenceMarkers,
    type CollectedLandscape,
    type Landscape,
    type SpaceId
} from '@tabletop/feudum'
import { spaceTarget, type BoardTarget, type StagePick } from './boardOffer.js'
import { ResourceWords, spaceLabel, type FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { playUnless } from './deciderDraft.svelte.js'
import { changedCopy } from './stateCopy.js'
import { StepsDraft } from './stepsDraft.svelte.js'

/** R-4.3.4 */
export type LandscapeAnswer = 'take' | 'leave'

/** R-4.10.2 Before it is taken, each press on a sulfur mine's barrel puts one more sulfur in. */
export interface CollectStep {
    readonly spaceId: SpaceId
    readonly press: LandscapeAnswer | 'barrel'
}

/** R-4.10.2 */
export interface MineBarrel {
    readonly count: number
    readonly spent: boolean
    readonly label: string
}

/** R-4.3.4, R-4.12.3 */
export interface AskedLandscape {
    readonly spaceId: SpaceId
    readonly resource: Landscape['resource']
    /** Not the sulfur for the barrel. */
    readonly kept: number
    readonly toPlate: number
    readonly paid: number
    readonly barrel?: MineBarrel
    readonly answer?: LandscapeAnswer
    readonly takeLabel: string
    readonly leaveLabel: string
}

export interface LandscapesPanel {
    readonly spaces: readonly AskedLandscape[]
}

interface LandscapesPick extends StagePick {
    readonly deciderId: string
}

/** R-4.3.4 */
export class LandscapesDraft extends StepsDraft<CollectStep> {
    private offer = $derived.by(() => {
        const context = this.contextOf()
        return context && collectLandscapesOffer(context.state, context.playerId)
    })

    private answers: ReadonlyMap<SpaceId, LandscapeAnswer> = $derived(
        new Map(
            this.steps.flatMap(({ spaceId, press }): [SpaceId, LandscapeAnswer][] =>
                press === 'barrel' ? [] : [[spaceId, press]]
            )
        )
    )

    private taken: readonly SpaceId[] = $derived(
        [...this.answers].filter(([, answer]) => answer === 'take').map(([spaceId]) => spaceId)
    )

    /** R-4.10.2 */
    private inBarrel(spaceId: SpaceId): number {
        return this.answers.get(spaceId) === 'leave'
            ? 0
            : this.steps.filter((step) => step.spaceId === spaceId && step.press === 'barrel')
                  .length
    }

    /** R-4.12.3 Every serf is asked at once, so the send goes in the dawn's simultaneous group. */
    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        if (!context || !this.offer || this.open.length > 0) {
            return undefined
        }
        const sulfurToBarrel = sum(this.taken.map((spaceId) => this.inBarrel(spaceId)))
        const input = {
            spaceIds: [...this.taken],
            ...(sulfurToBarrel > 0 ? { sulfurToBarrel } : {})
        }
        const { refused } = collectLandscapesPreview(context.state, context.playerId, input)
        return playUnless(refused, (maker) =>
            maker.createPlayerAction(CollectLandscapes, {
                ...input,
                simultaneousGroupId: collectGroup(context.state)
            })
        )
    })

    /** R-4.10.2 A ruler's share put in the barrel meanwhile takes room a press counted on. */
    protected override standing(
        { state, playerId }: TurnContext,
        steps: readonly CollectStep[]
    ): readonly CollectStep[] {
        const left = new Set(
            steps.filter(({ press }) => press === 'leave').map(({ spaceId }) => spaceId)
        )
        let room = barrelRoom(state, playerId)
        return steps.filter(({ spaceId, press }) => {
            if (press !== 'barrel' || left.has(spaceId)) {
                return true
            }
            room -= 1
            return room >= 0
        })
    }

    /** R-4.3.4 */
    open: readonly SpaceId[] = $derived(
        (this.offer?.spaces ?? [])
            .map(({ spaceId }) => spaceId)
            .filter((spaceId) => !this.answers.has(spaceId))
    )

    /** R-4.3.4 */
    answer(spaceId: SpaceId, answer: LandscapeAnswer) {
        if (this.open.includes(spaceId)) {
            this.push('steps', [...this.steps, { spaceId, press: answer }])
        }
    }

    /** R-4.10.2 */
    pressBarrel(spaceId: SpaceId) {
        const barrel = this.panel?.spaces.find((space) => space.spaceId === spaceId)?.barrel
        if (!barrel || !this.open.includes(spaceId)) {
            return
        }
        if (!barrel.spent) {
            this.push('steps', [...this.steps, { spaceId, press: 'barrel' }])
        } else if (barrel.count > 0) {
            this.restack(this.stepsBut(spaceId))
        }
    }

    /**
     * One taken has its sulfur in the barrel still; one left had none there, and others may have
     * taken its room.
     */
    reopen(spaceId: SpaceId) {
        this.restack(
            this.answers.get(spaceId) === 'take'
                ? this.steps.filter((step) => step.spaceId !== spaceId || step.press === 'barrel')
                : this.stepsBut(spaceId)
        )
    }

    private stepsBut(spaceId: SpaceId): CollectStep[] {
        return this.steps.filter((step) => step.spaceId !== spaceId)
    }

    get tabled(): HydratedFeudumGameState | undefined {
        return this.leaving
    }

    private leaving = $derived(this.after(this.taken))

    get beforeLast(): HydratedFeudumGameState | undefined {
        const last = this.steps.at(-1)?.spaceId
        return this.after(this.taken.filter((spaceId) => spaceId !== last))
    }

    /** R-4.3.4 */
    private after(taken: readonly SpaceId[]): HydratedFeudumGameState | undefined {
        const context = this.contextOf()
        if (!context || taken.length === 0) {
            return undefined
        }
        const { state, playerId } = context
        return changedCopy(state, (copy) => {
            for (const { spaceId, collected } of this.collections(taken)) {
                const { landscape } = copy.spaces[spaceId]
                assertExists(landscape, `R-4.3.4 ${spaceId} has a landscape`)
                landscape.amount = 0
                const resource = this.resourceAt(spaceId)
                gain(copy, playerId, resource, collected.seatMarkers ?? collected.kept)
                gain(copy, collected.rulerId, resource, collected.rulerMarkers ?? collected.paid)
                putSulfurInBarrel(copy, playerId, this.inBarrel(spaceId))
            }
        })
    }

    private resourceAt(spaceId: SpaceId): Landscape['resource'] {
        const space = this.offer?.spaces.find((one) => one.spaceId === spaceId)
        assertExists(space, `R-4.3.4 The seat is asked about ${spaceId}`)
        return space.resource
    }

    /** R-4.3.4 These together, in this order: markers may run short for the later ones. */
    private collections(spaceIds: readonly SpaceId[]): readonly CollectedLandscape[] {
        const context = this.contextOf()
        return context
            ? collectLandscapesPreview(context.state, context.playerId, { spaceIds }).collections
            : []
    }

    panel: LandscapesPanel | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { offer, taken, answers } = this
        if (!context || !offer) {
            return undefined
        }
        const room = barrelRoom(context.state, context.playerId)
        const barrelled = new Map(
            offer.spaces.map(({ spaceId }) => [spaceId, this.inBarrel(spaceId)])
        )
        const full = sum([...barrelled.values()]) >= room
        return {
            spaces: offer.spaces.map(({ spaceId, resource }): AskedLandscape => {
                const collection = this.collections(
                    taken.includes(spaceId) ? taken : [...taken, spaceId]
                ).find((one) => one.spaceId === spaceId)
                assertExists(collection, `R-4.3.4 ${spaceId} can be collected`)
                const { collected } = collection
                const kept = collected.seatMarkers ?? collected.kept
                const paid = collected.rulerMarkers ?? collected.paid
                const count = barrelled.get(spaceId) ?? 0
                const answer = answers.get(spaceId)
                const place = spaceLabel(spaceId)
                const words = ResourceWords[resource]
                return {
                    spaceId,
                    resource,
                    kept,
                    toPlate: kept - count,
                    paid,
                    ...(resource === 'sulfur' && room > 0
                        ? {
                              barrel: {
                                  count,
                                  spent: full || count === kept,
                                  label: `Sulfur from ${place} into the barrel: ${count}`
                              }
                          }
                        : {}),
                    ...(answer ? { answer } : {}),
                    takeLabel: [
                        `Collect ${kept - count} ${words} at ${place}`,
                        ...(count > 0 ? [`${count} into the barrel`] : []),
                        ...(paid > 0 ? [`${paid} to the ruler`] : [])
                    ].join(' · '),
                    leaveLabel: `Leave ${place}`
                }
            })
        }
    })

    /** R-4.12.3 The map pick names its decider: several serfs decide at once. */
    get pick(): LandscapesPick | undefined {
        const context = this.contextOf()
        const { offer, answers } = this
        return (
            context &&
            offer && {
                deciderId: context.playerId,
                targets: offer.spaces.map(({ spaceId }) => {
                    const answer = answers.get(spaceId)
                    return {
                        target: spaceTarget(spaceId),
                        ...(answer ? { asksAgain: true as const } : { still: true as const }),
                        ...(answer === 'leave' ? { leaves: true as const } : {})
                    }
                }),
                picked: this.taken.map(spaceTarget)
            }
        )
    }

    /** R-4.3.4 */
    landscapeAt(target: BoardTarget): SpaceId | undefined {
        return [...this.answers.keys()].find((spaceId) => spaceTarget(spaceId) === target)
    }
}

/** R-4.3.4 A target becomes the seat's marker; a coin or a good is its own. */
function gain(
    state: HydratedFeudumGameState,
    playerId: string,
    resource: Landscape['resource'],
    amount: number
): void {
    const player = state.getPlayerState(playerId)
    if (resource === 'shillings') {
        player.shillings += amount
    } else if (resource === 'targets') {
        takeInfluenceMarkers(state, playerId, amount)
    } else {
        player.goods[resource] += amount
    }
}
