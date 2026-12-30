import { isCallGameAction, type GameAction } from '@tabletop/common'
import {
    Phase,
    addGood,
    isAcceptExchange,
    isAcceptTrade,
    isAddToLot,
    isAnswerPrayer,
    isBid,
    isBuyBrick,
    isCallForOrder,
    isChooseHome,
    isChooseSlot,
    isEndPhase,
    isEndTurn,
    isFinishGame,
    isFirePlant,
    isPlaceHolder,
    isSinkLand,
    isSkipPhase,
    lastPhaseOf,
    isStartTurn,
    mergeGoods,
    paidGoods,
    phaseAfter,
    phaseRank,
    type Bid,
    type BuildingType,
    type EndPhase,
    type Exchange,
    type FinishDetails,
    type FirePlant,
    type FloodReport,
    type Good,
    type Bargain,
    type Goods,
    type HolderId,
    type Laid,
    type Made,
    type SkipPhase,
    type StartTurn,
    type TurnReport
} from '@tabletop/roads-and-boats'
import { deedOf, saysSomething, withDeed, type Deed, type Told } from './deeds.js'

export type LotBid = { lotId: string; goods: Goods; price: number; playerId: string }
export type Brick = { id: string; playerId: string | null; row: number; paid: Goods }
export type Fire = { playerId: string; good: Good }
export type Passed = { playerId: string; verb: 'ferried' | 'took'; goods: Goods }

// What happened somewhere on the map names the actions that did it: an entry as a whole, or each of
// its deeds.
export type HistoryEntry = { id: string; actionIds?: readonly string[] } & (
    | { kind: 'lots'; filledBy: string[]; goods: Goods }
    | { kind: 'auction'; bids: LotBid[] }
    | { kind: 'homes'; playerIds: string[] }
    | { kind: 'turn'; turn: number }
    | { kind: 'land'; yields: Yield[]; geese: number; burned: Goods; wasted: Goods }
    | { kind: 'fires'; fires: Fire[] }
    | { kind: 'work'; playerId: string; phase: Phase; deeds: Deed[] }
    | { kind: 'order'; callerId: string; gaveUp: string[]; phase: Phase; order?: string[] }
    | { kind: 'deal'; bargain: Bargain; passed: Passed[] }
    | { kind: 'wonder'; bricks: Brick[]; irrigates: boolean; floods?: boolean }
    | { kind: 'flood'; report: FloodReport }
    | { kind: 'end'; details?: FinishDetails }
    | { kind: 'call'; action: GameAction }
)

// What the buildings of a kind made of their own accord.
export type Yield = { type: BuildingType; goods: Goods }

function yieldsOf(runs: readonly Made[]): Yield[] {
    const types = new Set(runs.map(({ type }) => type))
    return [...types].map((type) => ({
        type,
        goods: mergeGoods(...runs.filter((run) => run.type === type).map(({ goods }) => goods))
    }))
}

export type EntryKind = HistoryEntry['kind']
export type EntryOf<Kind extends EntryKind> = Extract<HistoryEntry, { kind: Kind }>

function isEntry<Kind extends EntryKind>(
    entry: HistoryEntry | undefined,
    kind: Kind
): entry is EntryOf<Kind> {
    return entry?.kind === kind
}

// Of a part of the history that does not begin with a turn it takes the phases of the players.
export function historyEntries(
    actions: readonly GameAction[],
    phases: ReadonlyMap<string, Phase> = new Map()
): HistoryEntry[] {
    const story = new Story(phases)
    for (const action of actions) story.tell(action)
    return story
        .told()
        .map((entry) =>
            isEntry(entry, 'work') ? { ...entry, deeds: entry.deeds.filter(saysSomething) } : entry
        )
        .filter((entry) => !isEntry(entry, 'work') || entry.deeds.length > 0)
}

class Story {
    private readonly entries: HistoryEntry[] = []
    private phases: Map<string, Phase>
    private lit: EntryOf<'fires'> | undefined

    constructor(phases: ReadonlyMap<string, Phase>) {
        this.phases = new Map(phases)
    }

    told(): HistoryEntry[] {
        return this.lit ? [...this.entries, this.lit] : this.entries
    }

    tell(action: GameAction) {
        const { id, playerId } = action
        if (isStartTurn(action)) this.startTurn(action)
        else if (isEndPhase(action) || isSkipPhase(action)) this.leavePhase(action)
        else if (isFirePlant(action)) this.burn(action)
        else if (isBuyBrick(action) || isEndTurn(action)) {
            const paid = isBuyBrick(action) ? paidGoods(action.payment) : []
            if (action.metadata?.laid) this.lay(id, playerId, action.metadata.laid, paid)
        } else if (isAcceptTrade(action)) {
            if (action.metadata) {
                const { offer: bargain } = action.metadata
                this.entries.push({ id, kind: 'deal', bargain, passed: [] })
            }
        } else if (isAcceptExchange(action)) {
            if (action.metadata) {
                const deal = dealOf(action.metadata.exchange)
                this.entries.push({ id, kind: 'deal', ...deal, actionIds: [id] })
            }
        } else if (isSinkLand(action)) {
            if (action.metadata) {
                this.entries.push({
                    id,
                    kind: 'flood',
                    report: action.metadata,
                    actionIds: [id]
                })
            }
        } else if (isFinishGame(action)) {
            this.entries.push({ id, kind: 'end', details: action.metadata })
        } else if (isCallGameAction(action)) {
            this.entries.push({ id, kind: 'call', action })
        } else if (!this.setUp(action) && !this.setOrder(action) && playerId !== undefined) {
            const deed = deedOf(action)
            if (deed) this.addDeed(id, playerId, this.phaseOf(playerId), deed)
        }
    }

    private thisTurn(): HistoryEntry[] {
        return this.entries.slice(this.entries.findLastIndex(({ kind }) => kind === 'turn') + 1)
    }

    private open<Kind extends EntryKind>(kind: Kind, start: () => EntryOf<Kind>): EntryOf<Kind> {
        const last = this.thisTurn().findLast((entry) => isEntry(entry, kind))
        if (isEntry(last, kind)) return last
        const started = start()
        this.entries.push(started)
        return started
    }

    private phaseOf(playerId: string): Phase {
        return this.phases.get(playerId) ?? Phase.Production
    }

    private startTurn({ id, metadata: report }: StartTurn) {
        this.phases = new Map()
        this.entries.push({ id, kind: 'turn', turn: report?.turn ?? 1 })
        if (this.lit) this.entries.push(this.lit)
        this.lit = undefined
        if (report) this.tellLand(id, report)
    }

    private tellLand(id: string, { output, unattended, bred, burned, wasted }: TurnReport) {
        const reported = [output, unattended, bred, burned, wasted]
        if (reported.every(({ length }) => length === 0)) return
        this.entries.push({
            id: `${id} land`,
            kind: 'land',
            actionIds: [id],
            yields: yieldsOf([...output, ...unattended]),
            geese: bred.length,
            burned: burned.reduce<Goods>((goods, { good }) => addGood(goods, good), []),
            wasted: mergeGoods(...wasted.map(({ goods }) => goods))
        })
    }

    private burn({ id, playerId, good }: FirePlant) {
        this.lit ??= { id, kind: 'fires', fires: [] }
        this.lit.fires.push({ playerId, good })
    }

    private leavePhase(action: EndPhase | SkipPhase) {
        const { id, playerId, phase, metadata } = action
        this.phases.set(playerId, phaseAfter(isEndPhase(action) ? lastPhaseOf(action) : phase))
        const goodsOf = (runs: readonly { goods: Goods }[] = []) =>
            mergeGoods(...runs.map(({ goods }) => goods))
        const made = goodsOf(metadata?.made)
        const wasted = goodsOf(metadata?.wasted)
        const tell = (told: Told) => this.addDeed(id, playerId, phase, { ...told, actionIds: [id] })
        tell({ kind: 'unattended', goods: made })
        tell({ kind: 'wasted', goods: wasted })
        if (metadata?.crashed) tell({ kind: 'crashed' })
    }

    private addDeed(id: string, playerId: string, phase: Phase, deed: Deed) {
        if (!saysSomething(deed)) return
        const work = this.thisTurn().find(
            (entry): entry is EntryOf<'work'> =>
                isEntry(entry, 'work') && entry.playerId === playerId && entry.phase === phase
        )
        if (work) work.deeds = withDeed(work.deeds, deed)
        else this.entries.push({ id, kind: 'work', playerId, phase, deeds: [deed] })
    }

    private setUp(action: GameAction): boolean {
        const { id } = action
        if (isAddToLot(action)) {
            const lots = this.open('lots', () => ({ id, kind: 'lots', filledBy: [], goods: [] }))
            if (!lots.filledBy.includes(action.playerId)) lots.filledBy.push(action.playerId)
            lots.goods = addGood(lots.goods, action.good)
            return true
        }
        if (isBid(action)) {
            this.addBid(action)
            return true
        }
        if (!isChooseHome(action)) return false
        const homes = this.open('homes', () => ({ id, kind: 'homes', playerIds: [] }))
        homes.playerIds.push(action.playerId)
        homes.actionIds = [...(homes.actionIds ?? []), id]
        return true
    }

    private addBid({ id, lotId, price, playerId, metadata }: Bid) {
        const auction = this.open('auction', () => ({ id, kind: 'auction', bids: [] }))
        auction.bids = [
            ...auction.bids.filter((other) => other.lotId !== lotId),
            { lotId, price, playerId, goods: metadata?.goods ?? [] }
        ].toSorted((a, b) => a.lotId.localeCompare(b.lotId))
    }

    private setOrder(action: GameAction): boolean {
        if (isCallForOrder(action)) {
            const { id, playerId: callerId } = action
            const phase = action.metadata?.phase ?? this.phaseOf(callerId)
            this.entries.push({ id, kind: 'order', callerId, gaveUp: [], phase })
            return true
        }
        if (isAnswerPrayer(action)) {
            if (!action.stays) this.orderBeingSet()?.gaveUp.push(action.playerId)
            return true
        }
        if (!isChooseSlot(action)) return false
        const setting = this.orderBeingSet()
        if (setting && action.metadata) setting.order = action.metadata.order
        return true
    }

    private orderBeingSet(): EntryOf<'order'> | undefined {
        return this.thisTurn()
            .filter((entry): entry is EntryOf<'order'> => isEntry(entry, 'order') && !entry.order)
            .toSorted((a, b) => phaseRank(a.phase) - phaseRank(b.phase))
            .at(0)
    }

    private lay(
        id: string,
        playerId: string | undefined,
        { row, irrigates, floods }: Laid,
        paid: Goods
    ) {
        const wonder = this.open('wonder', () => ({
            id,
            kind: 'wonder',
            bricks: [],
            irrigates: false
        }))
        wonder.bricks.push({ id, playerId: playerId ?? null, row, paid })
        wonder.irrigates ||= irrigates === true
        wonder.floods = floods ?? wonder.floods
    }
}

function dealOf({ fromId, toId, transporterId, otherId, handovers }: Exchange): {
    bargain: Bargain
    passed: Passed[]
} {
    const goodsFrom = (holder: HolderId) =>
        mergeGoods(...handovers.filter(({ from }) => from === holder).map(({ goods }) => goods))
    return {
        bargain: { fromId, toId, give: goodsFrom(transporterId), take: goodsFrom(otherId) },
        passed: handovers
            .filter(({ from }) => isPlaceHolder(from))
            .map(({ to, goods }): Passed => {
                if (isPlaceHolder(to)) return { playerId: toId, verb: 'ferried', goods }
                return { playerId: to === transporterId ? fromId : toId, verb: 'took', goods }
            })
    }
}
