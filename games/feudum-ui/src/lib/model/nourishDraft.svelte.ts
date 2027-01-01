import {
    clearStagedSelectionAtOrAfter,
    getStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import {
    type HydratedFeudumGameState,
    Nourish,
    nourishGroup,
    nourishOffer,
    nourishPreview,
    payGoods,
    spendRegionTileOffers,
    type Good,
    type GuildId,
    type NourishOffer,
    type PawnNumber,
    type SpaceId,
    type TileId,
    type WildTileSpend
} from '@tabletop/feudum'
import { pawnTarget, type BoardTarget, type PickTarget, type StagePick } from './boardOffer.js'
import { spaceLabel, type FlowPlay } from './cardFlows.js'
import type { TurnContext } from './cardModes.js'
import { draftChoice, playUnless } from './deciderDraft.svelte.js'
import type { GoodsAsked } from './goodsAsked.js'
import type { PlateGood } from './ownPlate.js'
import { changedCopy } from './stateCopy.js'
import { StepsDraft, StepsStageOrder, type StepsValues } from './stepsDraft.svelte.js'
import type { TilePays } from './tileCover.js'
import { tileName } from './tileName.js'

/** R-4.10-H3 */
export type Feed = 'food' | 'wine' | 'unfed'

/** R-4.3.3 */
type TileGood = PawnMeal['good']

interface FeedAnswer {
    readonly pawn: PawnNumber
    readonly feed: Feed
    /** R-4.3.3 */
    readonly tileId?: TileId
}

/** R-4.3.3 */
interface TileStep {
    readonly tile: WildTileSpend
}

export type FeedStep = FeedAnswer | TileStep

/** R-4.10.1, R-4.3.3 */
type NourishValues = StepsValues<FeedStep, TileId>

const FeedOrder: readonly Feed[] = ['food', 'wine', 'unfed']

/** R-4.10.1 A `spent` one has none left to give this pawn. */
export interface FeedWay {
    readonly feed: Feed
    readonly label: string
    readonly spent: boolean
}

/** R-4.10.1 */
export interface HungryPawn {
    readonly n: PawnNumber
    readonly character: GuildId
    readonly spaceId: SpaceId
    readonly name: string
    readonly answer?: { readonly feed: Feed; readonly label: string }
    readonly ways: readonly FeedWay[]
}

export interface NourishPanel {
    readonly pawns: readonly HungryPawn[]
}

/** R-4.3.3 */
export interface TileAsked {
    readonly tileId: TileId
    readonly feeds: readonly PlateGood[]
    readonly others: readonly Good[]
}

interface NourishPick extends StagePick {
    readonly deciderId: string
}

/** R-4.10.1 */
export interface PawnMeal {
    readonly good: 'food' | 'sulfur'
    readonly tileId?: TileId
}

/** R-4.10.1 */
export interface EarlierMeals {
    readonly state?: HydratedFeudumGameState
    readonly fed: readonly PawnNumber[]
    readonly tiles: readonly TileId[]
}

/**
 * R-4.10-H4 Seats decide at once; a draft reads back only under its decision, never the next
 * seat's.
 */
export class NourishDraft extends StepsDraft<FeedStep, TileId> {
    /** R-4.3.3 Another seat can take the good a tile was to bring. */
    protected override standing(
        context: TurnContext,
        steps: readonly FeedStep[]
    ): readonly FeedStep[] {
        return standingIn(context, steps)
    }

    /** R-4.3.3 */
    protected override withAutos(
        stages: StagedSelectionState<NourishValues>,
        context: TurnContext
    ): StagedSelectionState<NourishValues> {
        const standing = super.withAutos(stages, context)
        const asks = getStagedSelectionValue<NourishValues, 'asks'>(standing, 'asks')
        const steps = getStagedSelectionValue<NourishValues, 'steps'>(standing, 'steps') ?? []
        return asks && !asksNow(context, steps)
            ? clearStagedSelectionAtOrAfter(standing, StepsStageOrder, 'asks')
            : standing
    }

    private tiles = $derived(tilesIn(this.steps))

    private offer = $derived.by(() => {
        const context = this.contextOf()
        return context && nourishOffer(context.state, context.playerId, this.tiles)
    })

    private answers = $derived(answersIn(this.steps))

    private input = $derived.by(() => {
        const fedBy = (feed: Feed) =>
            this.answers.filter((answer) => answer.feed === feed).map(({ pawn }) => pawn)
        return {
            wineFed: fedBy('wine'),
            unfed: fedBy('unfed'),
            ...(this.tiles.length > 0 ? { wildTiles: [...this.tiles] } : {})
        }
    })

    /** R-4.10-H4 The send goes in the round's simultaneous group. */
    play: FlowPlay | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { offer, answers, input } = this
        if (!context || !offer || answers.length < offer.pawns.length) {
            return undefined
        }
        const { refused } = nourishPreview(context.state, context.playerId, input)
        return playUnless(refused, (maker) =>
            maker.createPlayerAction(Nourish, {
                ...input,
                simultaneousGroupId: nourishGroup(context.state)
            })
        )
    })

    /** R-4.10.1 */
    open: readonly PawnNumber[] = $derived(
        (this.offer?.pawns ?? [])
            .map(({ n }) => n)
            .filter((n) => !this.answers.some(({ pawn }) => pawn === n))
    )

    /** R-4.10.1 */
    meals: ReadonlyMap<PawnNumber, PawnMeal> = $derived(
        new Map(
            this.answers.flatMap(({ pawn, feed, tileId }): [PawnNumber, PawnMeal][] => {
                const good = GoodOf[feed]
                return good ? [[pawn, { good, ...(tileId ? { tileId } : {}) }]] : []
            })
        )
    )

    get tabled(): HydratedFeudumGameState | undefined {
        return this.leaving
    }

    private leaving = $derived(this.after([...this.meals.values()]))

    get beforeLast(): EarlierMeals {
        const last = this.answers.at(-1)?.pawn
        const earlier = [...this.meals].filter(([n]) => n !== last)
        const state = this.after(earlier.map(([, meal]) => meal))
        return {
            ...(state ? { state } : {}),
            fed: earlier.map(([n]) => n),
            tiles: earlier.flatMap(([, { tileId }]) => tileId ?? [])
        }
    }

    /** R-4.10.1, R-4.3-H3 Food eaten goes back to the haversack. */
    private after(meals: readonly PawnMeal[]): HydratedFeudumGameState | undefined {
        const context = this.contextOf()
        const own = meals.filter(({ tileId }) => tileId === undefined)
        if (!context || own.length === 0) {
            return undefined
        }
        const { state, playerId } = context
        const eaten = own.filter(({ good }) => good === 'food').length
        return changedCopy(state, (copy) => {
            payGoods(copy, playerId, { food: eaten })
            copy.getPlayerState(playerId).barrel -= own.length - eaten
        })
    }

    /** R-4.10.1 */
    feed(n: PawnNumber, feed: Feed) {
        const way = this.panel?.pawns
            .find((pawn) => pawn.n === n)
            ?.ways.find((one) => one.feed === feed)
        if (way && !way.spent) {
            const others = this.answersBut(n)
            const tileId = this.tileFor(feed, others)
            this.restack([...others, { pawn: n, feed, ...(tileId ? { tileId } : {}) }])
        }
    }

    /** R-4.3-H3 The seat's own goods go first; then the tiles', in the order they were pressed. */
    private tileFor(feed: Feed, others: readonly FeedStep[]): TileId | undefined {
        const context = this.contextOf()
        const good = GoodOf[feed]
        if (!context || !good || ownLeft(context, others)[feed] > 0) {
            return undefined
        }
        const had = others.flatMap((step) => ('pawn' in step ? (step.tileId ?? []) : []))
        return tilesIn(others).find((spend) => spend.good === good && !had.includes(spend.tileId))
            ?.tileId
    }

    reopen(n: PawnNumber) {
        this.restack(this.answersBut(n))
    }

    private answersBut(n: PawnNumber): FeedStep[] {
        return this.steps.filter((step) => 'tile' in step || step.pawn !== n)
    }

    /** R-4.3.3 */
    tilePays(tileId: TileId): TilePays | undefined {
        const context = this.contextOf()
        if (!context) {
            return undefined
        }
        const pays = (does: string, press: () => void, more: Partial<TilePays> = {}): TilePays => ({
            label: `${tileName(tileId)} tile ${does}`,
            does,
            press,
            ...more
        })
        const spent = this.tiles.find((spend) => spend.tileId === tileId)
        if (spent) {
            const good = spent.good === 'food' ? spent.good : 'sulfur'
            // The last meal flies with the send, so until then it is still on its tile.
            const fed = this.play ? this.beforeLast.tiles : this.tilesEaten
            return pays(BringsWords[good], () => this.takeOff(tileId), {
                brings: good,
                ...(fed.includes(tileId) ? { eaten: true } : {})
            })
        }
        const feeds = broughtNow(context, this.steps)
        const [one] = feeds
        if (!one) {
            return undefined
        }
        const asking = this.value('asks') === tileId
        return asksNow(context, this.steps)
            ? pays(
                  bringsAny(feeds, suppliedNow(context, this.steps).length > 0),
                  () => (asking ? this.clearFrom('asks') : this.set('asks', tileId)),
                  { asking }
              )
            : pays(BringsWords[one], () => this.bring(spendOf(tileId, one)))
    }

    /** R-4.3.3, R-4.4-H1 */
    get tileAsked(): TileAsked | undefined {
        const context = this.contextOf()
        const tileId = this.value('asks')
        const { offer } = this
        if (!context || !tileId || !offer) {
            return undefined
        }
        const feeds = broughtNow(context, this.steps).map((good): PlateGood => {
            const press = () => this.bring(spendOf(tileId, good))
            const food = `food ${offer.haversackFor.food}, to feed a pawn`
            return good === 'food'
                ? { good, feeds: true, ...draftChoice(food, false, press) }
                : {
                      good,
                      feeds: true,
                      intoBarrel: true,
                      ...draftChoice('Into the barrel, to feed a pawn', false, press)
                  }
        })
        return { tileId, feeds, others: suppliedNow(context, this.steps) }
    }

    /** R-4.3.3 */
    tileRoom: { readonly asked: GoodsAsked; readonly ways: number } | undefined = $derived.by(
        () => {
            const context = this.contextOf()
            const goods = context ? broughtNow(context, []) : []
            if (!context || goods.length === 0) {
                return undefined
            }
            const own = ownLeft(context, [])
            const ways = FeedOrder.filter((feed) => {
                const good = GoodOf[feed]
                return !good || own[feed] > 0 || goods.includes(good)
            })
            return {
                asked: { feeds: goods.length, others: suppliedNow(context, []).length },
                ways: ways.length
            }
        }
    )

    /** R-4.3.3 */
    tilesFeed: boolean = $derived.by(() => {
        const context = this.contextOf()
        return context !== undefined && broughtNow(context, this.steps).length > 0
    })

    private get tilesEaten(): readonly TileId[] {
        return [...this.meals.values()].flatMap(({ tileId }) => tileId ?? [])
    }

    private bring(tile: WildTileSpend) {
        this.restack([...this.steps, { tile }])
    }

    private takeOff(tileId: TileId) {
        this.restack(this.steps.filter((step) => !('tile' in step) || step.tile.tileId !== tileId))
    }

    panel: NourishPanel | undefined = $derived.by(() => {
        const context = this.contextOf()
        const { offer, answers } = this
        if (!context || !offer) {
            return undefined
        }
        const room = roomFor(offer)
        const given = (feed: Feed) => answers.filter((answer) => answer.feed === feed).length
        // R-4.10.2
        const ways = FeedOrder.filter((feed) => feed === 'unfed' || room[feed] > 0)
        return {
            pawns: offer.pawns.map((pawn): HungryPawn => {
                const name = nameOf(pawn, offer.pawns)
                const answer = answers.find((one) => one.pawn === pawn.n)
                return {
                    ...pawn,
                    name,
                    ...(answer
                        ? { answer: { feed: answer.feed, label: AnswerLabels[answer.feed](name) } }
                        : {}),
                    ways: ways.map((feed) => ({
                        feed,
                        label: WayLabels[feed](name),
                        spent: given(feed) >= room[feed]
                    }))
                }
            })
        }
    })

    /** R-4.10-H4 The map pick names its decider: several seats decide at once. */
    get pick(): NourishPick | undefined {
        return this.pickWith({ asksAgain: true })
    }

    get stillPick(): NourishPick | undefined {
        return this.pickWith({ still: true })
    }

    private pickWith(answered: Pick<PickTarget, 'asksAgain' | 'still'>): NourishPick | undefined {
        const context = this.contextOf()
        const pawns = this.panel?.pawns ?? []
        if (!context || pawns.length === 0) {
            return undefined
        }
        const targetOf = ({ n }: HungryPawn) => pawnTarget(context.playerId, n)
        return {
            deciderId: context.playerId,
            targets: pawns.map((pawn) => ({
                target: targetOf(pawn),
                ...(pawn.answer ? answered : { still: true as const }),
                ...(pawn.answer?.feed === 'unfed' ? { leaves: true as const } : {})
            })),
            picked: pawns.filter(({ answer }) => answer && answer.feed !== 'unfed').map(targetOf)
        }
    }

    /** R-4.10.1 */
    pawnAt(target: BoardTarget): PawnNumber | undefined {
        const context = this.contextOf()
        return (
            context &&
            this.answers.find(({ pawn }) => pawnTarget(context.playerId, pawn) === target)?.pawn
        )
    }
}

/** R-4.10.2 */
const GoodOf: Readonly<Record<Feed, TileGood | undefined>> = {
    food: 'food',
    wine: 'sulfur',
    unfed: undefined
}

const tilesIn = (steps: readonly FeedStep[]): WildTileSpend[] =>
    steps.flatMap((step) => ('tile' in step ? [step.tile] : []))

/** R-4.10-H3 A seat sends home no more pawns than it has no food or wine for. */
function roomFor({ pawns, food, barrel }: NourishOffer): Readonly<Record<Feed, number>> {
    return { food, wine: barrel, unfed: Math.max(0, pawns.length - food - barrel) }
}

/** R-4.3.3 */
function tilesHeld({ state, playerId }: TurnContext, steps: readonly FeedStep[]): WildTileSpend[] {
    return tilesIn(steps).reduce<WildTileSpend[]>((held, spend) => {
        const { food = 0, sulfur = 0 } = nourishOffer(state, playerId, held)?.haversackFor ?? {}
        return (spend.good === 'food' ? food : sulfur) > 0 ? [...held, spend] : held
    }, [])
}

const answersIn = (steps: readonly FeedStep[]): FeedAnswer[] =>
    steps.flatMap((step) => ('pawn' in step ? [step] : []))

/** R-4.3-H3 */
function ownLeft(
    { state, playerId }: TurnContext,
    steps: readonly FeedStep[]
): Readonly<Record<Feed, number>> {
    const { goods, barrel } = state.getPlayerState(playerId)
    const had = (feed: Feed) =>
        answersIn(steps).filter((answer) => answer.feed === feed && !answer.tileId).length
    return { food: goods.food - had('food'), wine: barrel - had('wine'), unfed: 0 }
}

/** R-4.3.3, R-4.10-H3 */
function broughtNow(context: TurnContext, steps: readonly FeedStep[]): readonly TileGood[] {
    const offer = nourishOffer(context.state, context.playerId, tilesIn(steps))
    const home = answersIn(steps).filter(({ feed }) => feed === 'unfed').length
    if (!offer?.wildTileNeeded || home >= roomFor(offer).unfed) {
        return []
    }
    return [
        ...(offer.haversackFor.food > 0 ? ['food' as const] : []),
        ...(offer.sulfurToBarrel ? ['sulfur' as const] : [])
    ]
}

/** R-4.3.3, R-4.4-H1 A good the staged tiles take is not there for another. */
function suppliedNow(
    { state, playerId }: TurnContext,
    steps: readonly FeedStep[]
): readonly Good[] {
    const [offer] = spendRegionTileOffers(state, playerId)
    const { sulfur = 0 } = nourishOffer(state, playerId, tilesIn(steps))?.haversackFor ?? {}
    return (offer?.goods ?? []).filter(
        (good) => good !== 'food' && (good !== 'sulfur' || sulfur > 0)
    )
}

/** R-4.3.3 */
function asksNow(context: TurnContext, steps: readonly FeedStep[]): boolean {
    const feeds = broughtNow(context, steps).length
    return feeds > 0 && feeds + suppliedNow(context, steps).length > 1
}

function bringsAny(feeds: readonly TileGood[], others: boolean): string {
    const named = [
        ...feeds.map((good) => (good === 'food' ? 'food' : 'wine')),
        ...(others ? ['another good'] : [])
    ]
    return `brings ${named.slice(0, -1).join(', ')} or ${named.at(-1)}`
}

const spendOf = (tileId: TileId, good: TileGood): WildTileSpend =>
    good === 'food' ? { tileId, good } : { tileId, good, sulfurToBarrel: true }

/** R-4.10.1 */
function standingIn(context: TurnContext, steps: readonly FeedStep[]): readonly FeedStep[] {
    const tiles = tilesHeld(context, steps)
    if (!nourishOffer(context.state, context.playerId, tiles)) {
        return []
    }
    const left = { ...ownLeft(context, []) }
    return steps.filter((step) => {
        if ('tile' in step) {
            return tiles.includes(step.tile)
        }
        if (step.tileId) {
            return tiles.some(({ tileId }) => tileId === step.tileId)
        }
        // R-4.10-H3 A tile gone sends home no fewer, so one sent home still goes.
        if (step.feed === 'unfed') {
            return true
        }
        left[step.feed] -= 1
        return left[step.feed] >= 0
    })
}

function nameOf(
    { n, character, spaceId }: NourishOffer['pawns'][number],
    pawns: NourishOffer['pawns']
): string {
    const alike = pawns.filter((pawn) => pawn.character === character && pawn.spaceId === spaceId)
    const which = alike.length > 1 ? ` ${alike.findIndex((pawn) => pawn.n === n) + 1}` : ''
    return `${character}${which} at ${spaceLabel(spaceId)}`
}

/** R-4.10.2, R-4.10-H3 */
const WayLabels: Readonly<Record<Feed, (name: string) => string>> = {
    food: (name) => `Food for the ${name}`,
    wine: (name) => `Wine for the ${name}: fed this round and the next, no strength while drunk`,
    unfed: (name) => `Send the ${name} home`
}

/** R-4.3.3, R-4.10.2 */
const BringsWords: Readonly<Record<TileGood, string>> = {
    food: 'pays 1 food',
    sulfur: 'puts 1 sulfur into the barrel'
}

const AnswerLabels: Readonly<Record<Feed, (name: string) => string>> = {
    food: (name) => `The ${name} has food: take it back`,
    wine: (name) => `The ${name} has wine: take it back`,
    unfed: (name) => `The ${name} goes home: take it back`
}
