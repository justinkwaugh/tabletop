// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Each is a bot game played with real actions up to the position, so Undo and the history work.
// Build the logic package first: node scripts/build-scenarios.mjs [slug]
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ActionSource, PlayerStatus, Prng, scenarioJson } from '@tabletop/common'
import {
    ActionType,
    Definition,
    HEX_IDS,
    HydratedDissolveCalah,
    MachineState,
    NationId,
    UrRuntime,
    WaterworkKind,
    assimilableNations,
    assimilationRange,
    CardUse,
    InvasionRisk,
    availableEra,
    calahSites,
    canAffordCard,
    canRaiseMoney,
    crewShortfall,
    forecastWith,
    idleCrews,
    invasionForecast,
    invasionRisk,
    laterNationIds,
    minimumOffer,
    nationController,
    needsCrew,
    pendingFrame,
    pendingHarvest,
    placementBlock,
    removableWaterworks,
    turnKingdomId,
    usableWater,
    waterTargets
} from '@tabletop/ur-1830-bc'
import {
    SEATS,
    botAction,
    engine,
    masterSeed,
    strategistAction
} from '@tabletop/ur-1830-bc/testing'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')

function newGame(slug, count) {
    return UrRuntime.initializer.initializeGame(
        {
            id: `scenario-${slug}`,
            typeId: Definition.info.id,
            ownerId: 'owner',
            seed: 11,
            config: {},
            players: SEATS.slice(0, count).map((name) => ({
                id: name.toLowerCase(),
                name,
                isHuman: true,
                status: PlayerStatus.Joined
            }))
        },
        Definition
    )
}

// Plays bots until `stop` holds for the state, at or after the given round.
const only = process.argv[2]

// `steer` may choose an action in place of the bot's, to bring about a rare position. The
// strategist plays a believable game, for positions to show; the random bot reaches odd corners.
function play(
    slug,
    { count = 4, round = 1, stop, botSeed = 7, steer = () => undefined, bot = strategistAction }
) {
    if (only && only !== slug) return
    // BOT_SEED tries another game when a position is not reached.
    if (process.env.BOT_SEED) botSeed = Number(process.env.BOT_SEED)
    const game = newGame(slug, count)
    let state = engine.startGame(game, { masterSeed }).initialState
    const random = new Prng({ seed: botSeed, invocations: 0 })
    const actions = []
    for (let step = 0; step < 6000; step++) {
        if (state.rounds.series.length >= round && stop(state)) break
        if (state.result !== undefined) throw Error(`${slug}: the game ended before the position`)
        const [playerId] = state.activePlayerIds
        const action =
            steer(state, playerId) ??
            bot(UrRuntime.hydrator.hydrateState(structuredClone(state)), playerId, random)
        const result = engine.executeCanonicalAction({ game, state, action })
        state = result.updatedState
        actions.push(...result.processedActions)
    }
    if (state.rounds.series.length < round || !stop(state))
        throw Error(`${slug}: position not reached`)
    writeFileSync(join(OUT, `${slug}.json`), scenarioJson({ game, state, actions }))
    console.log(
        slug,
        'round',
        state.rounds.series.length,
        state.machineState,
        actions.length,
        'actions'
    )
}

const at = (machineState) => (state) => state.machineState === machineState
const round8 = (state) => state.rounds.series.length >= 8
const hydrate = (state) => UrRuntime.hydrator.hydrateState(structuredClone(state))

// A state's turn where the state can afford to assimilate Calah; `asking` also needs Calah to
// belong to another player, who must agree the price.
function canAssimilateCalah(state, { asking = false } = {}) {
    if (state.machineState !== MachineState.StateTurn || state.development?.request) return false
    const hydrated = hydrate(state)
    const kingdomId = turnKingdomId(hydrated)
    return (
        assimilableNations(hydrated, kingdomId).includes(NationId.Calah) &&
        hydrated.kingdom(kingdomId).treasury >= assimilationRange(NationId.Calah).max &&
        (!asking || nationController(hydrated, NationId.Calah) !== state.activePlayerIds[0])
    )
}

// A state's turn, the rain still safe, where the state can afford a reservoir that would let the
// Southern Peoples invade.
function invasionWithinReach(state) {
    if (state.machineState !== MachineState.StateTurn || state.development?.request) return false
    const hydrated = hydrate(state)
    if (invasionRisk(invasionForecast(hydrated)) !== InvasionRisk.None) return false
    const kingdomId = turnKingdomId(hydrated)
    if (!canAffordCard(hydrated, kingdomId, CardUse.Reservoir)) return false
    const era = availableEra(hydrated)
    const kind = WaterworkKind.Reservoir
    return HEX_IDS.some(
        (hexId) =>
            placementBlock(hydrated, kingdomId, kind, hexId) === undefined &&
            invasionRisk(forecastWith(hydrated, { hexId, kingdomId, kind, era })) !==
                InvasionRisk.None
    )
}

// A state's turn, the rain still safe, where the state can afford a reservoir and its open
// sites are a mix: some safe, some making a Southern invasion possible, some making it certain.
function riskySites(state) {
    if (state.machineState !== MachineState.StateTurn || state.development?.request) return false
    const hydrated = hydrate(state)
    if (invasionRisk(invasionForecast(hydrated)) !== InvasionRisk.None) return false
    const kingdomId = turnKingdomId(hydrated)
    if (!canAffordCard(hydrated, kingdomId, CardUse.Reservoir)) return false
    const era = availableEra(hydrated)
    const kind = WaterworkKind.Reservoir
    const risks = HEX_IDS.filter(
        (hexId) => placementBlock(hydrated, kingdomId, kind, hexId) === undefined
    ).map((hexId) => invasionRisk(forecastWith(hydrated, { hexId, kingdomId, kind, era })))
    const count = (risk) => risks.filter((candidate) => candidate === risk).length
    return (
        count(InvasionRisk.None) >= 4 &&
        count(InvasionRisk.Possible) >= 2 &&
        count(InvasionRisk.Certain) >= 1
    )
}

// A state's turn where the state has no crew and cannot pay for one, and its monarch must sell
// land to raise the money.
function crewMoneyShort(state) {
    if (state.machineState !== MachineState.StateTurn || state.development?.request) return false
    const hydrated = hydrate(state)
    const kingdomId = turnKingdomId(hydrated)
    return (
        needsCrew(hydrated, kingdomId) &&
        crewShortfall(hydrated, kingdomId) > 0 &&
        canRaiseMoney(hydrated, kingdomId)
    )
}

// A state's turn where the state owns Calah and could dissolve it for a waterwork.
function canDissolveCalah(state) {
    if (state.machineState !== MachineState.StateTurn || state.development?.request) return false
    const hydrated = hydrate(state)
    const kingdomId = turnKingdomId(hydrated)
    return (
        HydratedDissolveCalah.owns(hydrated, kingdomId) &&
        calahSites().some(
            (hexId) =>
                placementBlock(hydrated, kingdomId, WaterworkKind.Reservoir, hexId) === undefined
        )
    )
}

// The opening players each offer on Der, at the least they may: one offer for the division,
// two for an auction once Der's turn comes.
function offerOnDer(offers) {
    return (state, playerId) => {
        const der = state.nations.find((nation) => nation.id === NationId.Der)
        if (state.machineState !== MachineState.DividingNations) return undefined
        if (!laterNationIds(hydrate(state)).includes(NationId.Der)) return undefined
        if (der.offers.length >= offers || der.offers.some((offer) => offer.playerId === playerId))
            return undefined
        return {
            id: `steer-${state.actionCount}`,
            gameId: state.gameId,
            source: ActionSource.User,
            playerId,
            type: ActionType.OfferForNation,
            nationId: NationId.Der,
            amount: minimumOffer(hydrate(state), NationId.Der)
        }
    }
}
const derOffered = (state) =>
    state.machineState === MachineState.DividingNations &&
    state.nations.some((nation) => nation.id === NationId.Der && nation.offers.length > 0)
play('dividing-the-nations', { round: 0, stop: derOffered, steer: offerOnDer(1) })
play('nation-auction', {
    round: 0,
    stop: at(MachineState.NationAuction),
    steer: offerOnDer(2)
})
play('settlement-second-round', { round: 2, stop: at(MachineState.Settlement) })
play('state-turn-mid-game', {
    round: 8,
    stop: (state) => {
        if (state.machineState !== MachineState.StateTurn || state.development?.request)
            return false
        const hydrated = hydrate(state)
        const kingdomId = turnKingdomId(hydrated)
        return (
            idleCrews(hydrated, kingdomId).length > 0 && hydrated.kingdom(kingdomId).treasury > 100
        )
    }
})
// Enough water and places to send it for a real choice.
play('water-to-distribute', {
    round: 8,
    stop: (state) => {
        if (state.machineState !== MachineState.DistributingWater) return false
        const hydrated = hydrate(state)
        const { frame } = pendingFrame(hydrated)
        const targets = waterTargets(hydrated, frame)
        return (
            usableWater(hydrated, frame) >= 3 &&
            targets.lands.length + targets.pumps.length >= 4 &&
            targets.pumps.length > 0
        )
    }
})
// A harvest whose monarch has more than one waterwork to give up if it is stored.
play('harvest-to-use', {
    round: 8,
    stop: (state) => {
        if (state.machineState !== MachineState.ChoosingHarvestUse) return false
        const hydrated = hydrate(state)
        const harvest = pendingHarvest(hydrated)
        return harvest.amount > 0 && removableWaterworks(hydrated, harvest.kingdomId).length > 1
    }
})
play('game-end', { botSeed: 11, stop: (state) => state.result !== undefined })
play('assimilation', { round: 8, stop: (state) => canAssimilateCalah(state, { asking: true }) })
// The first state that can afford Calah assimilates it at the top price, which its owner accepts.
play('calah', {
    round: 8,
    stop: canDissolveCalah,
    steer: (state, playerId) => {
        const fields = (type, rest) => ({
            id: `steer-${state.actionCount}`,
            gameId: state.gameId,
            source: ActionSource.User,
            playerId,
            type,
            ...rest
        })
        const request = state.development?.request
        if (request?.nationId === NationId.Calah) {
            return fields(ActionType.AnswerRequest, { accept: true })
        }
        if (round8(state) && canAssimilateCalah(state)) {
            const { max } = assimilationRange(NationId.Calah)
            return fields(ActionType.ProposeAssimilation, { nationId: NationId.Calah, price: max })
        }
        return undefined
    }
})
play('invasion-within-reach', { botSeed: 11, round: 8, stop: invasionWithinReach })
// The strategist never leaves this mix of sites open; the random bot does.
play('risky-sites', { botSeed: 4, stop: riskySites, bot: botAction })
play('raising-money-for-a-crew', { botSeed: 1, stop: crewMoneyShort })
