import {
    isBankrupt,
    allPlayersPassed,
    activeDescendingSale,
    solventPlayerCount,
    RedeemingSoldSharesState,
    StockMarketMove,
    abandonOperatingTurn,
    certificatesOwnedBy,
    closePrivate,
    controllingOwner,
    eliminatePlayer,
    nextOperatingCompany,
    preparePhaseChange,
    releaseTrains,
    sameOwner,
    stateWith,
    TrainPurchase,
    titleAction,
    type EveryStateActions,
    type ActionDefinition,
    type EliminationRules
} from '@tabletop/18xx'
import { ActionSource, assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import { dropKabinetRequestOf } from './kabinetRequest.js'
import { BrownPrivateIds, isPublicCompany } from './companies.js'
import { firstTrain } from './companyFees.js'
import { recordConversions } from './conversions.js'
import { BankPoolId1839, IpoPoolId1839 } from './names.js'
import { Nationalization1839, mayNationalize, nationalize } from './nationalization.js'
import { marketOrder1839 } from './order.js'
import { DescendingSaleRules1839 } from './opening.js'
import { Redemption1839 } from './redemption.js'
import { requireState1839, type HydratedState1839 } from './state.js'
import { DiepenbrockTrain1839, Phases1839, TrainDepot1839 } from './trains.js'
import { TrainRules1839 } from './trainRules.js'

const Id = Type.String({ minLength: 1 })
const DepotTrain = Type.Object({ trainId: Id, definitionId: Id }, { additionalProperties: false })
type DepotTrain = Type.Static<typeof DepotTrain>

const ForcedSale1839 = Type.Object(
    {
        companyId: Id,
        certificateIds: Type.Array(Id),
        shares: Type.Integer({ minimum: 1 }),
        marketMove: Type.Optional(StockMarketMove)
    },
    { additionalProperties: false }
)

/** What a player's bankruptcy or concession does (§9). */
export const Elimination1839 = Type.Object(
    {
        closedPrivateIds: Type.Array(Id),
        nationalizations: Type.Array(Nationalization1839),
        forcedSales: Type.Array(ForcedSale1839),
        /** The train their company failed to buy, taken as bought and out of the game. */
        failedTrain: Type.Optional(DepotTrain),
        /** One train of the rank on sale, and one of every second rank after it. */
        discardedTrains: Type.Array(DepotTrain),
        /** Diepenbrock's train, which leaves with its owner, and the company that held it. */
        diepenbrockTrain: Type.Optional(
            Type.Object(
                { definitionId: Id, companyId: Type.Optional(Id) },
                { additionalProperties: false }
            )
        )
    },
    { additionalProperties: false }
)
export type Elimination1839 = Type.Static<typeof Elimination1839>

const RankStep = 2

/** Discards from the supply one train of the rank on sale and every second after it (§9). */
function discardTrains(state: HydratedState1839): DepotTrain[] {
    const ranks = TrainDepot1839.definition.supply
    const current = TrainDepot1839.nextDefinitionId(state.trainInventory)
    const start = ranks.findIndex((rank) => rank.definitionId === current)
    if (start < 0) return []
    const last = ranks.length - 1
    const discarded: DepotTrain[] = []
    for (let index = start; index <= last; index += RankStep) {
        // A gray train goes in a purple one's place.
        const { definitionId } = ranks[index === last ? last - 1 : index]
        if (TrainDepot1839.remaining(state.trainInventory, definitionId) === 0) continue
        const train = TrainDepot1839.export(state.trainInventory, definitionId)
        discarded.push({ trainId: train.id, definitionId })
    }
    return discarded
}

/** Whether the game goes on once the player has left it (§10.1). */
function leavesOthersPlaying(state: HydratedState1839, playerId: string): boolean {
    const left = state.players.filter(
        (player) => player.playerId !== playerId && !isBankrupt(state, player.playerId)
    )
    return left.length > 1
}

/** Takes a train a bankrupt player's company failed to buy as bought, and out of play (§9). */
function failTrain(state: HydratedState1839, playerId: string, definitionId: string): DepotTrain {
    const train = TrainDepot1839.export(state.trainInventory, definitionId)
    if (leavesOthersPlaying(state, playerId))
        preparePhaseChange(
            state,
            train.id,
            definitionId,
            Phases1839.phaseAfterPurchase(state.phaseId, definitionId),
            { machineState: 'OperatingSet' }
        )
    return { trainId: train.id, definitionId }
}

function closePrivates(state: HydratedState1839, playerId: string): string[] {
    const ids = certificatesOwnedBy(state, { kind: 'player', playerId }).flatMap((certificate) =>
        certificate.kind === 'private' ? [certificate.companyId] : []
    )
    for (const id of ids) closePrivate(state, id)
    state.conversions = state.conversions.filter((entry) => entry.playerId !== playerId)
    return ids
}

/**
 * Diepenbrock's train leaves the game with the player it was made for, held or given away
 * (§9, §14.2.3.2.2).
 */
function discardDiepenbrockTrain(
    state: HydratedState1839,
    playerId: string
): Elimination1839['diepenbrockTrain'] {
    if (state.diepenbrockOwnerId !== playerId) return undefined
    delete state.diepenbrockOwnerId
    const train = state.trainInventory.trains.find(({ id }) => id === DiepenbrockTrain1839.id)
    if (train?.status !== 'owned') return undefined
    releaseTrains(state.trainInventory, [train.id], 'removed')
    return {
        definitionId: train.definitionId,
        ...(train.owner.kind === 'company' ? { companyId: train.owner.companyId } : {})
    }
}

function nationalizeAll(
    state: HydratedState1839,
    playerId: string,
    operatingId: string | undefined
): Nationalization1839[] {
    return marketOrder1839(state)
        .filter((companyId) => controllingOwner(state, companyId)?.playerId === playerId)
        .map((companyId) => {
            const nationalization = nationalize(state, companyId, operatingId)
            const privateId = BrownPrivateIds.find((id) => state.privateMajors[id] === companyId)
            if (!privateId || !recordConversions(state, [privateId]).length) return nationalization
            closePrivate(state, privateId)
            return { ...nationalization, closedPrivateId: privateId }
        })
}

/** Their other shares go to the pool as any sale does, directors redeeming them (§7.2, §9). */
function sellHoldings(state: HydratedState1839, playerId: string) {
    const held = certificatesOwnedBy(state, { kind: 'player', playerId }).flatMap((certificate) =>
        certificate.kind === 'share' ? [certificate] : []
    )
    for (const certificate of held) {
        certificate.owner = { kind: 'bank' }
        certificate.poolId = isStarted(state, certificate.companyId)
            ? BankPoolId1839
            : IpoPoolId1839
    }
    return marketOrder1839(state).flatMap((companyId) => {
        const sold = held.filter((certificate) => certificate.companyId === companyId)
        if (!sold.length) return []
        const certificateIds = sold.map(({ id }) => id)
        const shares = sold.reduce((sum, certificate) => sum + certificate.shares, 0)
        const marketMove = Redemption1839.settlePooled(state, {
            companyId,
            certificateIds: [...certificateIds],
            shares
        })
        return [{ companyId, certificateIds, shares, ...(marketMove ? { marketMove } : {}) }]
    })
}

function isStarted(state: HydratedState1839, companyId: string): boolean {
    return (
        isPublicCompany(companyId) &&
        state.stockMarket.stacks.some((stack) => stack.companyIds.includes(companyId))
    )
}

/** Hands a stock turn under way to the next player, or leaves the round to end (§7.1). */
function leaveStockTurn(state: HydratedState1839, playerId: string): void {
    const turn = state.turnManager.currentTurn()
    if (state.stockRound.completed || turn?.playerId !== playerId) return
    const next = state.turnManager.nextPlayer(playerId)
    state.turnManager.endTurn(state.actionCount)
    const others = state.turnManager.turnOrder.filter((id) => id !== playerId)
    if (!others.every((id) => state.stockRound.passedPlayerIds.includes(id)))
        state.turnManager.startTurn(next, state.actionCount + 1)
    state.stockRound.turn = {
        acted: false,
        bought: false,
        soldBeforeBuying: false,
        companiesSold: []
    }
    if (state.companyFee) state.companyFee.resumePlayerIds = [next]
}

/** Whether the machine is in a company's own turn, which ends as its director leaves. */
function operatingCompanyOf(state: HydratedState1839, playerId: string): string | undefined {
    const companyId = nextOperatingCompany(state)
    return companyId &&
        state.stockRound.completed &&
        state.turnManager.currentTurn() &&
        controllingOwner(state, companyId)?.playerId === playerId
        ? companyId
        : undefined
}

/** The company whose turn is ending stays in the round's order until it has ended. */
function keepInOrder(state: HydratedState1839, companyId: string): void {
    const set = state.operatingSet
    if (!set || set.companyOrder.includes(companyId)) return
    const completed = set.companyOrder.filter((id) => set.completedCompanyIds.includes(id))
    const rest = set.companyOrder.filter((id) => !set.completedCompanyIds.includes(id))
    set.companyOrder = [...completed, companyId, ...rest]
}

function leaveGame(
    state: HydratedState1839,
    playerId: string,
    failedDefinitionId: string | undefined
): Elimination1839 {
    const failedTrain = failedDefinitionId
        ? failTrain(state, playerId, failedDefinitionId)
        : undefined
    const operatingId = operatingCompanyOf(state, playerId)
    const closedPrivateIds = closePrivates(state, playerId)
    const diepenbrockTrain = discardDiepenbrockTrain(state, playerId)
    const nationalizations = nationalizeAll(state, playerId, operatingId)
    const forcedSales = sellHoldings(state, playerId)
    const discardedTrains = discardTrains(state)
    if (operatingId) keepInOrder(state, operatingId)
    if (state.nationalizing) {
        // A company that held only Diepenbrock's train has no train left to nationalize.
        const left = state.nationalizing.filter(
            (id) => isStarted(state, id) && mayNationalize(state, id)
        )
        if (left.length) state.nationalizing = left
        else delete state.nationalizing
    }
    leaveStockTurn(state, playerId)
    // A player who leaves on another's turn leaves the game waiting on whom it was.
    if (!state.activePlayerIds.includes(playerId)) return changesOf()
    state.activePlayerIds = [
        state.turnManager.currentTurn()?.playerId === playerId
            ? state.turnManager.nextPlayer(playerId)
            : (state.turnManager.currentTurn()?.playerId ?? state.turnManager.nextPlayer(playerId))
    ]
    return changesOf()
    function changesOf(): Elimination1839 {
        return {
            closedPrivateIds,
            nationalizations,
            forcedSales,
            ...(failedTrain ? { failedTrain } : {}),
            discardedTrains,
            ...(diepenbrockTrain ? { diepenbrockTrain } : {})
        }
    }
}

export const EliminationRules1839: EliminationRules<typeof Elimination1839> = {
    schema: Elimination1839,
    eliminate(stateObject, playerId, settling) {
        const state = requireState1839(stateObject)
        // A debt for a company's first train fails that train; the family's funding names its own.
        const failing = settling?.debt.companyId ? firstTrain(state)?.definitionId : undefined
        const operating = settling ? operatingCompanyOf(state, playerId) : undefined
        const changes = leaveGame(
            state,
            playerId,
            failing ?? state.trainFunding?.purchase.definitionId
        )
        if (operating && state.cashCrisis) {
            abandonOperatingTurn(state, operating)
            delete state.companyFee
            state.cashCrisis.continuation = 'OperatingSet'
        }
        return changes
    }
}

const ConcessionMetadata = Type.Optional(
    Type.Object({ changes: Elimination1839, machineState: Id }, { additionalProperties: false })
)
const ConcedeAction = titleAction('Concede', { metadata: ConcessionMetadata })
export const Concede = ConcedeAction.schema
export type Concede = Type.Static<typeof Concede>
export const isConcede = ConcedeAction.is

/** A concession from a player the game is not waiting on, placed exactly in play (§9). */
const ConcedeOutOfTurnAction = titleAction('ConcedeOutOfTurn', {
    outOfTurn: Type.Literal(true),
    sequenced: Type.Literal(true),
    metadata: ConcessionMetadata
})
export const ConcedeOutOfTurn = ConcedeOutOfTurnAction.schema
export type ConcedeOutOfTurn = Type.Static<typeof ConcedeOutOfTurn>
export const isConcedeOutOfTurn = ConcedeOutOfTurnAction.is

/** Whether the player may leave the game now: at any time while it goes on (§9). */
function stillPlaying(state: HydratedState1839, playerId: string): boolean {
    return (
        state.machineState !== 'GameOver' &&
        state.players.some((player) => player.playerId === playerId) &&
        !isBankrupt(state, playerId)
    )
}

export function mayConcede(state: HydratedState1839, playerId: string): boolean {
    return stillPlaying(state, playerId) && state.activePlayerIds.includes(playerId)
}

export function mayConcedeOutOfTurn(state: HydratedState1839, playerId: string): boolean {
    return (
        stillPlaying(state, playerId) &&
        state.activePlayerIds.length > 0 &&
        !state.activePlayerIds.includes(playerId)
    )
}

/**
 * The decisions a leaving player was asked for, or their companies were part of, go away, as do
 * those of a company whose turn ``ended`` with them.
 */
function dropDecisions(
    state: HydratedState1839,
    playerId: string,
    ended: (companyId: string) => boolean = () => false
): void {
    const gone = (companyId: string) => ended(companyId) || !isStarted(state, companyId)
    const proposal = state.stationProposal
    if (proposal && (proposal.answeringPlayerId === playerId || gone(proposal.companyId))) {
        delete state.stationProposal
        const director = controllingOwner(state, proposal.companyId)?.playerId
        if (director) state.activePlayerIds = [director]
    }
    if (state.stationReturns) {
        const left = state.stationReturns.filter((entry) => !gone(entry.companyId))
        if (left.length) state.stationReturns = left
        else delete state.stationReturns
    }
    const gift = state.trainGift
    if (gift && (gift.playerId === playerId || gift.answeringPlayerId === playerId)) {
        state.activePlayerIds = gift.resume.activePlayerIds.filter((id) => id !== playerId)
        delete state.trainGift
    }
    if (state.purchaseOffer && state.purchaseOffer.sellerPlayerId === playerId)
        delete state.purchaseOffer
    // Shares sold in a company that has gone wait for no redemption, nor move its price.
    if (state.heldSales)
        state.heldSales.sales = state.heldSales.sales.filter((sale) => !gone(sale.companyId))
    // A brown private's company they had still to par was nationalized unparred (§6, §9).
    if (state.pendingPar?.playerId === playerId) delete state.pendingPar
    dropKabinetRequestOf(state, playerId, gone)
}

/** Where play goes after a player left in a machine state, the game still going on. */
function resumeAfterLeaving(
    state: HydratedState1839,
    playerId: string,
    { machineState, operatingId, giftResume }: LeftFrom
): string {
    if (operatingId) {
        // Their company's turn ends with them, whatever it awaited.
        abandonOperatingTurn(state, operatingId)
        dropDecisions(state, playerId, (companyId) => companyId === operatingId)
        delete state.purchaseOffer
        // A gift of Diepenbrock's train still to be answered was to resume the turn just ended:
        // it lapses, and its owner may give the train again.
        delete state.trainGift
        if (state.companyFee?.companyId === operatingId) delete state.companyFee
        if (state.trainFunding?.purchase.companyId === operatingId) delete state.trainFunding
        return 'OperatingSet'
    }
    dropDecisions(state, playerId)
    switch (machineState) {
        case 'StockRound':
            // Everyone left has passed since their last act: the round ends (§7.1).
            if (
                !state.stockRound.completed &&
                allPlayersPassed(state) &&
                state.turnManager.currentTurn()
            )
                state.turnManager.endTurn(state.actionCount)
            return machineState
        case 'Nationalizing':
            return state.nationalizing ? machineState : 'OperatingSet'
        case 'TakingLocal':
            return state.conversions.length ? machineState : 'OperatingSet'
        case 'AnsweringStation':
        case 'ReturningStation':
            if (state.stationProposal) return 'AnsweringStation'
            return state.stationReturns ? 'ReturningStation' : 'PlacingStation'
        case 'AnsweringTrain':
            return state.trainGift ? machineState : (giftResume ?? machineState)
        case 'PayingFee': {
            const fee = state.companyFee
            if (!fee || isStarted(state, fee.companyId)) return machineState
            // A fee for their own company, floated on their stock turn, goes with it.
            delete state.companyFee
            return fee.continuation
        }
        default:
            return machineState
    }
}
/** Where play stood as the player left. */
type LeftFrom = {
    machineState: string
    /** Their company whose turn was under way. */
    operatingId: string | undefined
    /** Where a gift of Diepenbrock's train, waiting on its answer, returns play. */
    giftResume: string | undefined
}

/** States that end the game on entry once one player is left in it. */
const EndingStates: readonly string[] = ['StockRound', 'DescendingSale', 'OperatingSet']

/**
 * A leaving player's debt goes with them, and play goes where the crisis was to resume. 1839's
 * crises, a fee or the Handelsvereeniging's charge, each fall on one player.
 */
function dropDebtsOf(state: HydratedState1839, playerId: string): string | undefined {
    const crisis = state.cashCrisis
    if (!crisis?.debts.some((debt) => debt.playerId === playerId)) return undefined
    delete state.cashCrisis
    // Redemptions the crisis waited behind resume where it was to.
    const held = state.heldSales?.resume
    if (held?.machineState === 'RaisingCash') held.machineState = crisis.continuation
    return crisis.continuation
}

/** The player leaves the game, as a bankrupt player does, wherever play stands (§9). */
function concede(state: HydratedState1839, playerId: string): ConcessionResult {
    const raising = state.machineState === 'RaisingCash'
    const afterDebts = dropDebtsOf(state, playerId)
    const from: LeftFrom = {
        machineState: (raising && afterDebts) || state.machineState,
        operatingId: operatingCompanyOf(state, playerId),
        giftResume: state.trainGift?.resume.machineState
    }
    // In the private auction their turn passes on and their pass goes (§6).
    if (state.machineState === 'DescendingSale')
        activeDescendingSale(state, DescendingSaleRules1839)?.leave(playerId)
    const changes = leaveGame(state, playerId, undefined)
    eliminatePlayer(
        state,
        playerId,
        { schema: Elimination1839, eliminate: () => changes },
        { kind: 'bank' }
    )
    state.concededPlayerIds = [...(state.concededPlayerIds ?? []), playerId]
    state.activePlayerIds = state.activePlayerIds.filter((id) => id !== playerId)
    const resumed = resumeAfterLeaving(state, playerId, from)
    fundTrainOnSale(state, changes.discardedTrains)
    // With one player left, play goes where the game's end is noticed (§10.1).
    const next =
        solventPlayerCount(state) < 2 && !EndingStates.includes(resumed) ? 'OperatingSet' : resumed
    // Their shares sold to the pool wait for their directors' redemptions first (§7.2).
    const held = state.heldSales
    if (held && !held.resume) {
        held.resume = { machineState: next, activePlayerIds: [...state.activePlayerIds] }
        return { changes, machineState: RedeemingSoldSharesState }
    }
    return { changes, machineState: held ? RedeemingSoldSharesState : next }
}
type ConcessionResult = { changes: Elimination1839; machineState: string }

/**
 * A director raising money for the train on sale, which a concession discarded, raises it for the
 * train now on sale instead, at its price (§9).
 */
function fundTrainOnSale(state: HydratedState1839, discarded: readonly DepotTrain[]): void {
    const funding = state.trainFunding
    if (!funding || !discarded.some(({ trainId }) => trainId === funding.purchase.trainId)) return
    const projected = stateWith(state, {
        cash: state.cash.map((cash) =>
            sameOwner(cash.owner, { kind: 'company', companyId: funding.purchase.companyId })
                ? { ...cash, amount: 'unlimited' as const }
                : cash
        )
    })
    const offers = new TrainPurchase(projected, TrainRules1839)
        .offers()
        .flatMap(({ evaluation }) => (evaluation.details ? [evaluation.details] : []))
    const cheapest = Math.min(...offers.map(({ price }) => price))
    const onSale = offers.filter(({ price }) => price === cheapest)
    const next =
        onSale.find(({ definitionId }) => definitionId === funding.purchase.definitionId) ??
        onSale[0]
    assertExists(next, 'A train remains on sale for the funding')
    funding.purchase = next
}

export class HydratedConcede extends ConcedeAction.Base implements Concede {
    declare type: 'Concede'
    declare playerId: string
    declare metadata?: Concede['metadata']
    isValid(state: HydratedState1839): boolean {
        return this.source === ActionSource.User && mayConcede(state, this.playerId)
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'A player concedes while the game goes on')
        this.metadata = concede(state, this.playerId)
    }
}

export class HydratedConcedeOutOfTurn
    extends ConcedeOutOfTurnAction.Base
    implements ConcedeOutOfTurn
{
    declare type: 'ConcedeOutOfTurn'
    declare playerId: string
    declare outOfTurn: true
    declare sequenced: true
    declare metadata?: ConcedeOutOfTurn['metadata']
    isValid(state: HydratedState1839): boolean {
        return this.source === ActionSource.User && mayConcedeOutOfTurn(state, this.playerId)
    }
    apply(state: HydratedState1839): void {
        assert(this.isValid(state), 'A player concedes on another’s turn while the game goes on')
        this.metadata = concede(state, this.playerId)
    }
}

/** Conceding, open to every player still in the game in every state (§9). */
export const ConcessionEveryState: EveryStateActions<HydratedState1839> = {
    owns: (action) =>
        action instanceof HydratedConcede || action instanceof HydratedConcedeOutOfTurn,
    isValid: (action, state) =>
        (action instanceof HydratedConcede || action instanceof HydratedConcedeOutOfTurn) &&
        action.isValid(state),
    types(state, playerId) {
        if (mayConcede(state, playerId)) return ['Concede']
        return mayConcedeOutOfTurn(state, playerId) ? ['ConcedeOutOfTurn'] : []
    },
    next(action) {
        assert(
            action instanceof HydratedConcede || action instanceof HydratedConcedeOutOfTurn,
            'A concession records where play goes'
        )
        assertExists(action.metadata, 'A concession records where play goes')
        return action.metadata.machineState
    }
}

export const ConcessionActions1839: ActionDefinition[] = [
    ConcedeAction.define((action) => new HydratedConcede(action)),
    ConcedeOutOfTurnAction.define((action) => new HydratedConcedeOutOfTurn(action))
]
