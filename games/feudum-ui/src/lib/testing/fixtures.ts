import {
    addPawn,
    buildFeudum,
    canonical,
    ruleFarm,
    firstEpochRegions,
    giveMonster,
    giveSeal,
    giveTile,
    holdWrit,
    setBarn,
    setCarts,
    setMarket,
    setRowMarkers,
    setScrolls,
    setShillings,
    showOnStacks,
    abandonVessel,
    giveVessel,
    landscapeOn,
    sellOut,
    serfOn,
    showLocation,
    type StackShowing
} from '@tabletop/feudum/testing'
import { assert, assertExists, createCallGameAction, GameEngine, Prng } from '@tabletop/common'
import {
    type ActionCardKind,
    ActionType,
    cardTurnSeat,
    collectGroup,
    collectLandscapesOffer,
    harvestOffers,
    ChickenSpaces,
    exploreDrawCount,
    fillLandscape,
    FeudumDiscs,
    FeudumRuntime,
    putWritsUnderInView,
    ranksInPlay,
    RoyalWrits,
    writDeckCount,
    type Character,
    collectTopTile,
    type DiscId,
    type Good,
    Goods,
    type GuildFunctionName,
    type GuildFunctionParams,
    GuildById,
    type GuildId,
    GuildIds,
    HydratedFeudumGameState,
    leaveBoard,
    type HydratedFeudumPlayerState,
    keepWritsOffer,
    knightRows,
    type LocationKind,
    locationKindOf,
    MachineState,
    Mandates,
    moveBead,
    nourishOffer,
    placeMarker,
    type PouchGood,
    type RegionId,
    RegionIds,
    removeTopTile,
    replaceLocationDisc,
    Routes,
    type SpaceId,
    Spaces,
    stackTop,
    RegionTiles,
    sum,
    takeInfluenceMarkers,
    type VesselType,
    VesselTypes,
    type WritId,
    WineBarrelCapacity
} from '@tabletop/feudum'
import { aloneLeft, fillBarrel, holdFood, noSulfurLeft, threePawns } from './followUpTable.js'
import { seatRowIndex } from './guildTable.js'
import { hydrated } from './sessionSteps.js'
import { recordedTable } from './recordedGame.js'
import { tendLandscape } from './roundEndTable.js'
import { holdRank } from './reeves.js'
import { FeudumHost } from './sessionHarness.js'
import {
    emptySpace,
    emptySpaces,
    giveBead,
    giveGood,
    returnGoods,
    ruleOutpost,
    ruleTown,
    takeEvery
} from './turnTable.js'

export const SeatNames = ['Ana', 'Bram', 'Cleo', 'Dov', 'Esme'] as const

export const LongNames = [
    'Annabelle-Clementine of the Northern Lakes',
    'Bartholomew of the Western Marshes and the Seven Bridges of Kent',
    'Clementinawilhelminafredericatheodosiamaximilianaalexandrinaanna',
    'Dovestone77',
    'Esmeralda Whitcombe-Featherstonehaugh the Younger'
] as const

export const LongerNames = [
    'Annabelle Featherstone',
    'Bartholomew the Younger of Kent',
    'Cleo',
    'Dov van der Hooghe',
    'Esmeralda-Josephine'
] as const

interface SeatPlan {
    readonly goods: readonly Good[]
    readonly sulfurToBarrel?: boolean
    readonly character?: Character
    readonly on?: LocationKind
    readonly space?: SpaceId
    readonly hand?: readonly ActionCardKind[]
    readonly pouch?: PouchGood
}

const Plain: readonly Good[] = ['iron', 'wood', 'food']
const FillerHand: readonly ActionCardKind[] = ['tax', 'guild', 'harvest', 'migrate']

function startingSpaceShowing(host: FeudumHost, kind: LocationKind): SpaceId {
    const space = Spaces.find(
        ({ id, startingSpace }) =>
            startingSpace && locationKindOf(host.state.spaces[id].location) === kind
    )
    assertExists(space, `R-1.4 A starting space shows a ${kind}`)
    return space.id
}

/** R-1.4.8 */
async function chooseGoods(host: FeudumHost, plans: readonly SeatPlan[]) {
    await host.playStartingGoods((playerId) => {
        const { goods, sulfurToBarrel } = planOf(host, plans, playerId)
        return { goods: [...goods], ...(sulfurToBarrel ? { sulfurToBarrel } : {}) }
    })
}

function planOf(host: FeudumHost, plans: readonly SeatPlan[], playerId: string): SeatPlan {
    const plan = plans[host.game.players.findIndex(({ id }) => id === playerId)]
    assertExists(plan, `Seat ${playerId} has a plan`)
    return plan
}

/** R-1.4.9 */
async function placePawns(host: FeudumHost, plans: readonly SeatPlan[]) {
    while (host.state.machineState === MachineState.PlacingStartingPawn) {
        const playerId = host.setupSeat
        const { character, on, space } = planOf(host, plans, playerId)
        await host.send(playerId, {
            type: ActionType.PlaceStartingPawn,
            character: character ?? 'monk',
            spaceId: space ?? startingSpaceShowing(host, on ?? 'outpost')
        })
    }
}

/** R-3.1 In turn order, as a shared screen asks. */
async function finalise(host: FeudumHost, plans: readonly SeatPlan[]) {
    while (host.state.machineState === MachineState.SelectingHands) {
        const [playerId] = host.state.activePlayerIds
        assertExists(playerId, 'R-3.1-H1 A seat is yet to finalise')
        const { hand, pouch } = planOf(host, plans, playerId)
        await host.send(playerId, {
            type: ActionType.FinaliseHand,
            revealsInfo: true,
            cards: [...(hand ?? FillerHand)],
            ...(pouch ? { pouchGood: pouch } : {})
        })
    }
}

function askedSeat(host: FeudumHost): string {
    const playerId = cardTurnSeat(host.state)
    assertExists(playerId, 'R-3.2 A seat is asked for a card')
    return playerId
}

function handOf(host: FeudumHost, playerId: string): readonly ActionCardKind[] {
    const hand = new HydratedFeudumGameState(host.state).getPlayerState(playerId).hand
    assertExists(hand, `The host holds ${playerId}'s hand`)
    return hand
}

async function othersForfeitUntil(host: FeudumHost, playerId: string) {
    while (askedSeat(host) !== playerId) {
        const asked = askedSeat(host)
        await host.send(asked, { type: ActionType.ForfeitCard, kind: handOf(host, asked)[0] })
    }
}

/** R-3.6 */
async function migrateToForest2(
    host: FeudumHost,
    playerId: string,
    pawn: number,
    character: Character
) {
    await othersForfeitUntil(host, playerId)
    await host.send(playerId, {
        type: ActionType.Migrate,
        pawn,
        onto: { character, spaceId: Forest2 }
    })
}

async function atHands(
    plans: readonly SeatPlan[],
    names: readonly string[] = SeatNames
): Promise<FeudumHost> {
    const host = new FeudumHost(plans.length, names.slice(0, plans.length))
    await chooseGoods(host, plans)
    await placePawns(host, plans)
    return host
}

async function atCards(
    plans: readonly SeatPlan[],
    names: readonly string[] = SeatNames
): Promise<FeudumHost> {
    const host = await atHands(plans, names)
    await finalise(host, plans)
    return host
}

const first = (host: FeudumHost) => host.order[0]
const second = (host: FeudumHost) => host.order[1]

/** R-3.3 The saltpeter is in its pouch. */
async function handOfFive() {
    const host = await atCards(
        seats(
            {
                goods: ['saltpeter', 'iron', 'wood'],
                character: 'farmer',
                space: Forest2,
                hand: ['migrate', 'move', 'tax', 'guild', 'harvest'],
                pouch: 'saltpeter'
            },
            plain,
            plain
        )
    )
    return { host, seat: first(host) }
}

async function holdingTiles(tiles: number, vessels: readonly VesselType[]) {
    const { host, seat } = await handOfFive()
    host.edit((state) => {
        for (let more = 0; more < tiles; more += 1) {
            giveTile(state, seat)
        }
        for (const vessel of vessels) {
            giveVessel(state, seat, vessel)
        }
    })
    return { host, seat }
}

/** R-4.4.2 `paid`, a wood beside its food. */
const MatWrits = ['writ.mandate.5', 'writ.mandate.3', 'writ.charter.central-kingdom'] as const

async function limitDrawn(mandates: readonly WritId[]) {
    const host = await atCards(seats(plain, plain, plain))
    const seat = first(host)
    host.edit((state) => {
        returnGoods(state, seat)
        holdFood(state, seat, 1)
        for (const writId of [...mandates, 'writ.charter.central-kingdom'] as const) {
            holdWrit(state, seat, writId)
        }
        giveTile(state, seat)
    })
    return { host, seat }
}

async function matHeld(
    paid: boolean,
    writs: readonly WritId[] = MatWrits,
    {
        tiles = 2,
        plan = plain,
        nextHolds = 'writ.mandate.8'
    }: { readonly tiles?: number; readonly plan?: SeatPlan; readonly nextHolds?: WritId } = {}
) {
    const host = await atCards(seats(plan, plain, plain))
    const seat = first(host)
    host.edit((state) => {
        returnGoods(state, seat)
        holdFood(state, seat, 1)
        if (paid) {
            giveGood(state, seat, 'wood')
        }
        for (const writId of writs) {
            holdWrit(state, seat, writId)
        }
        for (let held = 0; held < tiles; held += 1) {
            giveTile(state, seat)
        }
        giveVessel(state, seat, 'ship')
        holdWrit(state, second(host), nextHolds)
    })
    return { host, seat }
}

async function matBare(tiles: number) {
    const { host, seat } = await matHeld(false, MatWrits, { tiles })
    host.edit((state) => returnGoods(state, seat))
    return { host, seat }
}

/** R-4.4-H4 Mandate 6 paid three ways at once, the Alchemist's by any of the three vessels. */
const matManyWays = () =>
    matThreeStars(['writ.mandate.6', 'writ.mandate.3'], ['farmer', 'merchant', 'alchemist'])

/** R-4.4.2 With 3★ in each of these guilds. */
async function matThreeStars(
    writs: readonly WritId[],
    guilds: readonly GuildId[],
    nextHolds?: WritId
) {
    const { host, seat } = await matHeld(false, writs, { nextHolds })
    host.edit((state) => {
        threePawns(state, seat)
        const player = state.getPlayerState(seat)
        player.influenceSupply += state.supply.influence[seat]
        state.supply.influence[seat] = 0
        const standing = player.pawns.filter(({ spaceId }) => spaceId)
        for (const [index, guild] of guilds.entries()) {
            standing[index].character = guild
            // R-4.5.1 A star for the pawn and one for each location.
            const { relatedLocation } = GuildById[guild]
            placeMarker(state, seat, emptySpace(state, relatedLocation))
            placeMarker(state, seat, emptySpace(state, relatedLocation))
        }
        state.recomputeRanks()
    })
    return { host, seat }
}

/** R-3.8 */
async function influenceThenBack(host: FeudumHost, playerId: string) {
    await othersForfeitUntil(host, playerId)
    await host.send(playerId, { type: ActionType.Influence })
    await othersForfeitUntil(host, playerId)
}

/**
 * R-3.2, R-4.10-H4, R-4.11 Every seat forfeits and feeds as preselected, unless `stopAt` is asked.
 */
export async function forfeitRound(host: FeudumHost, stopAt?: string) {
    while (host.state.machineState === MachineState.PlayingCards) {
        const asked = askedSeat(host)
        await host.send(asked, { type: ActionType.ForfeitCard, kind: handOf(host, asked)[0] })
    }
    while (host.state.machineState === MachineState.Nourishing) {
        if (stopAt !== undefined && host.state.activePlayerIds.includes(stopAt)) {
            return
        }
        const [asked] = host.state.activePlayerIds
        const offer = nourishOffer(new HydratedFeudumGameState(host.state), asked)
        assertExists(offer, 'R-4.10-H4 The seat nourishing waits on decides its feeding')
        await host.send(asked, { type: ActionType.Nourish, ...offer.preselected })
    }
}

/** R-4.1 */
function pawnsAt(
    state: HydratedFeudumGameState,
    playerId: string,
    spaces: readonly SpaceId[]
): void {
    for (const { n, spaceId } of state.getPlayerState(playerId).pawns) {
        if (spaceId) {
            leaveBoard(state, playerId, n)
        }
    }
    const characters = ['farmer', 'merchant', 'knight'] as const
    spaces.forEach((spaceId, index) => addPawn(state, playerId, characters[index], spaceId))
    state.recomputeRanks()
}

/** R-4.10 */
async function nourishing(
    arrange: (state: HydratedFeudumGameState, seat: string, order: readonly string[]) => void,
    plans: readonly SeatPlan[] = seats(plain, plain, plain)
): Promise<FixtureTable> {
    const host = await atCards(plans)
    const seat = first(host)
    host.edit((state) => arrange(state, seat, host.order))
    await forfeitRound(host, seat)
    return { host, seat }
}

/** R-4.10-H3 Food for one and wine for another. */
function shortNourishing(spaces: readonly SpaceId[]): Promise<FixtureTable> {
    return nourishing((state, seat) => {
        pawnsAt(state, seat, spaces)
        holdFood(state, seat, 1)
        fillBarrel(state, seat, 1)
    })
}

export interface FixtureTable {
    readonly host: FeudumHost
    readonly seat: string
}

export interface Fixture {
    readonly arranged?: string
    build(): Promise<FixtureTable>
}

const seats = (...plans: readonly SeatPlan[]): readonly SeatPlan[] => plans
const plain: SeatPlan = { goods: Plain }

function townRegion(host: FeudumHost): RegionId {
    const { region } = Spaces.find(({ id }) => id === startingSpaceShowing(host, 'town')) ?? {}
    assertExists(region, 'R-1.4 A starting space shows a town')
    return region
}

/** R-3.3 The first seat could pouch a saltpeter, the second a sulfur. */
const Pouches = seats(
    { goods: ['saltpeter', 'iron', 'wood'] },
    { goods: ['sulfur', 'iron', 'wood'] },
    plain
)

/** R-4.2 */
function roadNeighbour(host: FeudumHost, playerId: string): SpaceId {
    const from = new HydratedFeudumGameState(host.state).getPlayerState(playerId).pawns[0].spaceId
    const route = Routes.find(({ medium, a, b }) => medium === 'road' && (a === from || b === from))
    assertExists(route, `R-4.2 A road leaves ${from}`)
    return route.a === from ? route.b : route.a
}

/** R-3.8 */
async function rulingTown(character: Character, hand: readonly ActionCardKind[]) {
    const host = await atCards(seats({ goods: Plain, character, on: 'town', hand }, plain, plain))
    const seat = first(host)
    await influenceThenBack(host, seat)
    return { host, seat }
}

/** R-3.6.1 Its pawn on island 3 and its marker on island 4. */
async function migrateByTheIslands(plan: Pick<SeatPlan, 'goods' | 'pouch'>) {
    const host = await atCards(
        seats(
            {
                ...plan,
                character: 'alchemist',
                on: 'outpost',
                hand: ['migrate', 'tax', 'guild', 'harvest']
            },
            { goods: Plain, character: 'knight' },
            { goods: Plain, character: 'knight' }
        )
    )
    const seat = first(host)
    host.edit((state) => {
        addPawn(state, seat, 'farmer', 'space.island.3')
        placeMarker(state, seat, 'space.island.4')
        state.recomputeRanks()
    })
    return { host, seat }
}

/** R-4.3.1 One of the tiles is an orchard. */
async function tendingTable(tiles: 1 | 2 | 5) {
    const host = await atCards(
        seats(
            { goods: Plain, on: 'outpost', hand: ['influence', 'tax', 'guild', 'harvest'] },
            {
                goods: Plain,
                on: 'outpost',
                hand: ['influence', 'improve', 'tax', 'guild']
            },
            plain
        )
    )
    const seat = second(host)
    await host.send(first(host), { type: ActionType.Influence })
    await host.send(seat, { type: ActionType.Influence })
    await othersForfeitUntil(host, seat)
    host.edit((state) => {
        const region = RegionIds.find((id) => {
            const top = stackTop(state, id)
            return top && state.requireVault().tileLandscapes[top.id] === 'orchard'
        })
        assertExists(region, 'R-1.4-H2 A stack shows an orchard')
        const others = RegionIds.filter((id) => id !== region)
        for (const id of [region, ...others].slice(0, tiles)) {
            collectTopTile(state, seat, id)
        }
    })
    return { host, seat }
}

/** R-3.8 */
async function rulingFarm(character: Character, hand: readonly ActionCardKind[]) {
    const host = await atCards(seats({ goods: Plain, character, on: 'farm', hand }, plain, plain))
    const seat = first(host)
    await influenceThenBack(host, seat)
    return { host, seat }
}

const Forest1: SpaceId = 'space.forest.1'
const Forest2: SpaceId = 'space.forest.2'
const Forest3: SpaceId = 'space.forest.3'
const Desert1: SpaceId = 'space.desert.1'
const Desert3: SpaceId = 'space.desert.3'
const NextToDesert3: SpaceId = 'space.desert.1'
const Desert4: SpaceId = 'space.desert.4'
const Desert5: SpaceId = 'space.desert.5'
const Mountain1: SpaceId = 'space.mountain.1'
const Mountain2: SpaceId = 'space.mountain.2'
const Island3: SpaceId = 'space.island.3'
/** R-4.2 Reached only by submersible: a pawn there with none stays put, and still counts a step. */
const Sea3: SpaceId = 'space.sea.3'
const Desert2: SpaceId = 'space.desert.2'
const Badlands3: SpaceId = 'space.badlands.3'

/** R-1.1 The rest go back in the haversack. */
function goodsOnly(state: HydratedFeudumGameState, spaceId: SpaceId, ...goods: readonly Good[]) {
    const held = state.spaces[spaceId].goods
    for (const good of Goods) {
        state.supply.haversack[good] += held[good]
        held[good] = 0
    }
    for (const good of goods) {
        state.supply.haversack[good] -= 1
        held[good] += 1
    }
}

/** R-1.4 Its disc and that of a free space which shows one change places. */
function showAt(state: HydratedFeudumGameState, spaceId: SpaceId, kind: LocationKind): void {
    const here = state.spaces[spaceId]
    if (locationKindOf(here.location) !== kind) {
        const there = state.spaces[emptySpace(state, kind)]
        const { location } = here
        here.location = there.location
        there.location = location
    }
}

/** R-3.11-H2 The haversack keeps `left`; the rest go to another seat's supply, the totals kept. */
function shortHaversack(state: HydratedFeudumGameState, holder: string, left: number): void {
    const { haversack } = state.supply
    const { goods } = state.getPlayerState(holder)
    let keep = left
    for (const good of Goods) {
        const kept = Math.min(haversack[good], keep)
        keep -= kept
        goods[good] += haversack[good] - kept
        haversack[good] = kept
    }
}

function othersOf(state: HydratedFeudumGameState, seat: string): readonly string[] {
    return state.players.map(({ playerId }) => playerId).filter((playerId) => playerId !== seat)
}

const mover = (character: Character, space: SpaceId): SeatPlan => ({
    goods: Plain,
    character,
    space,
    hand: ['move', 'tax', 'guild', 'harvest']
})

async function moverArranged(
    character: Character,
    space: SpaceId,
    arrange: (state: HydratedFeudumGameState, seat: string) => void
) {
    const host = await atCards(seats(mover(character, space), plain, plain))
    const seat = first(host)
    host.edit((state) => {
        arrange(state, seat)
        state.recomputeRanks()
    })
    return { host, seat }
}

function godspeedTable(state: HydratedFeudumGameState, seat: string): void {
    const [serf, ruler] = othersOf(state, seat)
    addPawn(state, seat, 'farmer', Desert3)
    addPawn(state, seat, 'farmer', Forest2)
    placeMarker(state, seat, Forest1)
    serfOn(state, Forest3, ruler, serf)
    landscapeOn(state, Forest3, 'archery-butt')
}

/** R-3.7.5 */
async function movedOnce(host: FeudumHost, seat: string) {
    await othersForfeitUntil(host, seat)
    await host.send(seat, {
        type: ActionType.Move,
        steps: [{ piece: { kind: 'pawn', playerId: seat, n: 1 }, to: Forest3, medium: 'road' }]
    })
    await othersForfeitUntil(host, seat)
}

const VoyagePlans = seats(
    { goods: Plain, character: 'farmer', hand: ['move', 'repeat', 'tax', 'guild'] },
    plain,
    plain
)

/** R-4.8 The defender's knight, the attacker's knight, a third seat on a space of its own. */
const combatSeats = (
    defenderHand: readonly ActionCardKind[],
    attackerHand: readonly ActionCardKind[],
    attackerGoods: readonly Good[]
) =>
    seats(
        { goods: Plain, character: 'knight', space: Forest2, hand: defenderHand },
        { goods: attackerGoods, character: 'knight', space: Forest2, hand: attackerHand },
        { goods: Plain, space: Desert3 }
    )

const ChargeGoods: readonly Good[] = ['saltpeter', 'iron', 'food']
const NoDefend: readonly ActionCardKind[] = ['tax', 'guild', 'harvest', 'migrate']
const HoldsDefend: readonly ActionCardKind[] = ['tax', 'guild', 'harvest', 'defend']

/** R-3.6, R-4.8.2 Two rounds of Migrate bring the attacker three pawns on the defender's space. */
async function threeAgainstOne(plans: readonly SeatPlan[]) {
    const host = await atCards(plans)
    const defender = first(host)
    const attacker = second(host)
    await migrateToForest2(host, attacker, 2, 'merchant')
    await forfeitRound(host)
    await finalise(host, plans)
    await migrateToForest2(host, attacker, 3, 'alchemist')
    return { host, defender, attacker }
}

const conquerPawn = (host: FeudumHost, attacker: string, defender: string, asks: boolean) =>
    host.send(attacker, {
        type: ActionType.Conquer,
        spaceId: Forest2,
        target: { kind: 'pawn', playerId: defender, n: 1 },
        ...(asks ? { revealsInfo: true } : {})
    })

async function behemothBesideKnight(more: readonly Good[] = []) {
    const host = await atCards(
        combatSeats(NoDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
    )
    const defender = first(host)
    const attacker = second(host)
    await othersForfeitUntil(host, attacker)
    host.edit((state) => {
        giveMonster(state, defender, 'behemoth', Forest2)
        for (const good of more) {
            giveGood(state, attacker, good)
        }
    })
    return { host, seat: attacker }
}

/** R-3.14.1 */
async function askedDefender(defenderHand: readonly ActionCardKind[], goods = ChargeGoods) {
    const plans = combatSeats(defenderHand, ['migrate', 'conquer', 'tax', 'guild'], goods)
    const table = await threeAgainstOne(plans)
    await othersForfeitUntil(table.host, table.attacker)
    await conquerPawn(table.host, table.attacker, table.defender, true)
    return { ...table, seat: table.defender }
}

/** R-3.14.1 */
async function defendPlayed() {
    const { host, defender, attacker } = await threeAgainstOne(
        combatSeats(HoldsDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
    )
    await othersForfeitUntil(host, defender)
    await host.send(defender, { type: ActionType.PlayDefend })
    await othersForfeitUntil(host, attacker)
    return { host, defender, attacker }
}

/** R-3.13.2 A Noble and a farmer share an outpost as ruler and serf; the Noble's seat is asked. */
const StarvePlans = seats(
    {
        goods: Plain,
        character: 'noble',
        space: Forest2,
        hand: ['influence', 'conquer', 'migrate', 'tax']
    },
    {
        goods: Plain,
        character: 'farmer',
        space: Forest2,
        hand: ['influence', 'defend', 'migrate', 'tax']
    },
    { goods: Plain, space: Desert3 }
)

const StarveNoDefendPlans = StarvePlans.map((plan, index): SeatPlan =>
    index === 1 ? { ...plan, hand: ['influence', 'harvest', 'migrate', 'tax'] } : plan
)

async function starvingTable(plans = StarvePlans) {
    const host = await atCards(plans)
    const noble = first(host)
    const served = second(host)
    await host.send(noble, { type: ActionType.Influence })
    await host.send(served, { type: ActionType.Influence })
    await othersForfeitUntil(host, noble)
    return { host, noble, served }
}

/** R-3.14.2 */
async function starveAsked(plans = StarvePlans) {
    const table = await starvingTable(plans)
    await table.host.send(table.noble, {
        type: ActionType.StarveThePeople,
        spaceId: Forest2,
        targetPlayerId: table.served,
        role: 'serf',
        revealsInfo: true
    })
    return table
}

/** R-3.14.2 */
async function immunityAnswered() {
    const table = await starvingTable()
    const { host, noble, served } = table
    await host.send(noble, {
        type: ActionType.StarveThePeople,
        spaceId: Forest2,
        targetPlayerId: served,
        role: 'serf',
        revealsInfo: true
    })
    await host.send(served, {
        type: ActionType.AnswerStarve,
        revealsInfo: true,
        royalImmunity: true
    })
    return table
}

const guildSeat = (character: Character, extra: Partial<SeatPlan> = {}): SeatPlan => ({
    goods: Plain,
    character,
    hand: ['guild', 'tax', 'harvest', 'migrate'],
    ...extra
})

/** R-4.5.3 The first seat placed takes a guild's top, the second its journeyman's place below. */
const masterAndJourneyman = (guild: Character) => seats(guildSeat(guild), guildSeat(guild), plain)

const guildAction = (
    host: FeudumHost,
    playerId: string,
    guildId: GuildId,
    fn: GuildFunctionName,
    params: GuildFunctionParams = {}
) => host.send(playerId, { type: ActionType.GuildAction, guildId, fn, params })

/** R-3.16.1 */
async function atGuild(plans: readonly SeatPlan[]) {
    const host = await atCards(plans)
    return { host, seat: first(host) }
}

function castPawns(host: FeudumHost, state: HydratedFeudumGameState, cast: readonly Character[][]) {
    host.order.forEach((playerId, index) => {
        const { pawns } = state.getPlayerState(playerId)
        const standing = pawns.find(({ spaceId }) => spaceId !== undefined)?.spaceId
        pawns.forEach((pawn, own) => {
            pawn.character = cast[index][own]
            pawn.spaceId = standing
        })
    })
}

/** R-4.5.2 A seat with no influence marker in supply can't join a guild's track. */
function spendMarkers(state: HydratedFeudumGameState, playerId: string) {
    const player = state.getPlayerState(playerId)
    state.supply.influence[playerId] += player.influenceSupply
    player.influenceSupply = 0
}

/** R-4.5.3 All five in the Merchants', two of them outranked. */
async function waitingTable() {
    const { host, seat } = await atGuild(
        seats(...SeatNames.slice(0, 5).map(() => guildSeat('merchant')))
    )
    host.edit((state) => {
        castPawns(host, state, [
            ['merchant', 'merchant', 'merchant'],
            ['merchant', 'merchant', 'knight'],
            ['merchant', 'merchant', 'noble'],
            ['merchant', 'farmer', 'farmer'],
            ['merchant', 'monk', 'alchemist']
        ])
        state.recomputeRanks()
    })
    return { host, seat }
}

const WestGuilds = ['alchemist', 'merchant', 'farmer'] as const
const EastGuilds = ['knight', 'noble', 'monk'] as const

/** R-4.5.2, R-4.5.3 So many hold no place there. */
async function waitingOn(guilds: readonly Character[], numPlayers: number, waiting: number) {
    const { host, seat } = await atGuild(
        seats(...SeatNames.slice(0, numPlayers).map(() => guildSeat(guilds[0])))
    )
    host.edit((state) => {
        for (const guild of GuildIds) {
            for (const holder of Object.values(state.guilds.tracks[guild])) {
                if (holder) {
                    state.getPlayerState(holder.playerId).influenceSupply += 1
                }
            }
            state.guilds.tracks[guild] = {}
        }
        castPawns(
            host,
            state,
            host.order.map(() => [...guilds])
        )
        const places = ranksInPlay(numPlayers).length
        if (numPlayers - waiting < places) {
            host.order.slice(numPlayers - waiting).forEach((one) => spendMarkers(state, one))
        }
        state.recomputeRanks()
    })
    return { host, seat }
}

const WaitingArranged =
    'R-4.5.2, R-4.5.3 Every seat has a star in each guild down one side of the map; the seats with no place there are outranked or out of markers.'

/**
 * R-3.8, R-4.5.3 The first, outranked, takes the apprentice's place from the fourth; the fifth
 * stays outranked.
 */
async function influenceTakesAPlace() {
    const host = await atCards(
        seats(
            {
                goods: Plain,
                character: 'farmer',
                on: 'town',
                hand: ['influence', 'tax', 'guild', 'harvest']
            },
            ...SeatNames.slice(1, 5).map(() => guildSeat('merchant'))
        )
    )
    const seat = first(host)
    host.edit((state) => {
        const [, second, third] = host.order
        for (const [playerId, stars] of [
            [second, 3],
            [third, 2]
        ] as const) {
            const { pawns } = state.getPlayerState(playerId)
            const standing = pawns.find(({ spaceId }) => spaceId !== undefined)?.spaceId
            pawns.slice(0, stars).forEach((pawn) => {
                pawn.character = 'merchant'
                pawn.spaceId = standing
            })
        }
        state.recomputeRanks()
        state.getPlayerState(seat).pawns[0].character = 'merchant'
        state.recomputeRanks()
    })
    return { host, seat }
}

async function guildMarks() {
    const { host, seat } = await atGuild(
        seats(...GuildIds.slice(0, 5).map((guild) => guildSeat(guild)))
    )
    const [purse, coffer] = [12, 5]
    const barn = { saltpeter: 1, sulfur: 1, iron: 3, wood: 3, food: 2 }
    host.edit((state) => {
        host.order.forEach((playerId, index) => {
            const { pawns } = state.getPlayerState(playerId)
            const standing = pawns.find(({ spaceId }) => spaceId !== undefined)?.spaceId
            pawns.forEach((pawn, own) => {
                pawn.character = GuildIds[(index * pawns.length + own) % GuildIds.length]
                pawn.spaceId = standing
            })
        })
        state.recomputeRanks()
        for (const guild of ['alchemist', 'knight'] as const) {
            const { master } = state.guilds.tracks[guild]
            assertExists(master, `R-4.5.3 ${guild} has a master`)
            master.reeve = true
        }
        for (const good of Goods) {
            state.supply.haversack[good] -= barn[good] - state.guilds.farmer.barn[good]
        }
        state.guilds.farmer.barn = barn
        state.supply.shillings -= purse + coffer
        state.guilds.farmer.purse += purse
        state.guilds.monk.coffer += coffer
    })
    return { host, seat }
}

async function journeymanAtGuild(guild: Character) {
    const host = await atCards(masterAndJourneyman(guild))
    const seat = second(host)
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-4.6.3 Two bins are two short at the same spaces. */
async function marketTwoShort() {
    const plans = seats(guildSeat('merchant'), guildSeat('merchant'), guildSeat('monk'))
    const host = await atCards(plans)
    const [master, journeyman, third] = host.order
    await guildAction(host, master, 'merchant', 'trade', { goods: ['iron', 'iron'] })
    await host.send(journeyman, { type: ActionType.ForfeitCard, kind: 'tax' })
    await guildAction(host, third, 'merchant', 'trade', { goods: ['wood', 'wood'] })
    await othersForfeitUntil(host, journeyman)
    return { host, seat: journeyman }
}

/**
 * R-4.4-H1 With no food for it. `hoard`: three writs and a vessel of each kind beside the tiles.
 */
async function shortOfPayment(tiles: number, hoard = false, plan: Partial<SeatPlan> = {}) {
    const host = await atCards(
        seats(
            {
                goods: Plain,
                character: 'farmer',
                space: Desert3,
                hand: ['migrate', 'guild', 'tax', 'harvest'],
                ...plan
            },
            { goods: Plain, character: 'merchant', space: Desert3 },
            plain
        )
    )
    const seat = first(host)
    host.edit((state) => {
        returnGoods(state, seat)
        setShillings(state, seat, 0)
        for (let more = 0; more < tiles; more += 1) {
            giveTile(state, seat)
        }
        if (hoard) {
            for (const vessel of VesselTypes) {
                giveVessel(state, seat, vessel)
            }
            holdWrit(state, seat, 'writ.mandate.5')
            holdWrit(state, seat, 'writ.mandate.3')
            holdWrit(state, seat, 'writ.charter.central-kingdom')
        }
    })
    return { host, seat }
}

/** R-4.3-H3 */
async function improveShort(tiles: number) {
    const host = await atCards(
        seats(
            { goods: Plain, on: 'farm', hand: ['improve', 'guild', 'tax', 'harvest'] },
            plain,
            plain
        )
    )
    const seat = first(host)
    host.edit((state) => {
        const [{ spaceId }] = state.getPlayerState(seat).pawns
        assertExists(spaceId, 'R-1.4.9 The starting pawn stands on the map')
        placeMarker(state, seat, spaceId)
        state.recomputeRanks()
        returnGoods(state, seat)
        for (let more = 0; more < tiles; more += 1) {
            giveTile(state, seat)
        }
    })
    return { host, seat }
}

/** R-3.9.1 As another's Improve leaves it. */
function improveBefore(state: HydratedFeudumGameState, seat: string, discId: DiscId): void {
    const farm = Spaces.find(({ id }) => {
        const { location, ruler } = state.spaces[id]
        return locationKindOf(location) === 'farm' && ruler?.playerId !== seat
    })
    assertExists(farm, 'R-3.9.1 Another farm stands')
    replaceLocationDisc(state, farm.id, discId, 'town')
}

/** R-3.9.3, R-4.3-H3 */
async function tendShort(tiles: 1 | 2) {
    const { host, seat } = await tendingTable(tiles)
    host.edit((state) => returnGoods(state, seat))
    return { host, seat }
}

/** R-3.15.2, R-4.3-H3 */
async function dejaVuShort(tiles: number) {
    const host = await atCards(
        seats({ goods: Plain, hand: ['improve', 'repeat', 'tax', 'guild'] }, plain, plain)
    )
    const seat = first(host)
    host.edit((state) => {
        ruleOutpost(state, seat)
        returnGoods(state, seat)
        for (let more = 0; more < tiles; more += 1) {
            giveTile(state, seat)
        }
    })
    await host.send(seat, { type: ActionType.ForfeitCard, kind: 'improve' })
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-3.10.1 */
async function exploring(hand: readonly ActionCardKind[]) {
    const host = await atCards(seats({ goods: Plain, on: 'outpost', hand }, plain, plain))
    const seat = first(host)
    await influenceThenBack(host, seat)
    return { host, seat }
}

/** R-4.4.1, R-4.4.4 It knows the two writs under the deck. */
async function charterKept() {
    const { host, seat } = await exploring(['influence', 'explore', 'guild', 'tax'])
    await host.send(seat, { type: ActionType.Explore, revealsInfo: true })
    await host.send(seat, {
        type: ActionType.KeepWrits,
        keep: ['writ.charter.central-kingdom']
    })
    await othersForfeitUntil(host, seat)
    await guildAction(host, seat, 'noble', 'trade', {
        scrollSpaces: ['guild.noble.scroll.r1c1']
    })
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-3.2 */
async function forfeitAllButOne(host: FeudumHost) {
    const left = () =>
        sum(new HydratedFeudumGameState(host.state).players.map(({ handCount }) => handCount))
    while (left() > 1) {
        const asked = askedSeat(host)
        await host.send(asked, { type: ActionType.ForfeitCard, kind: handOf(host, asked)[0] })
    }
}

/** R-4.11.2 Epoch I stacks set so the die's only legal face is Desert's tile I. */
const DesertLast = [2, 2, 2, 1, 3, 3] as const
/** R-4.11.2 As much in epoch II. */
const DesertLastOfTwo = [3, 3, 3, 2, 4, 4] as const
/** R-4.11.2 As much in epoch III. */
const DesertLastOfThree = [4, 4, 4, 3, 4, 4] as const

/** R-4.12 One roll from epoch II. */
const ThreeWrits = ['writ.mandate.3', 'writ.mandate.4', 'writ.mandate.5'] as const

async function dawnNext(
    arrange: (state: HydratedFeudumGameState, seats: readonly string[]) => void,
    {
        plans = seats(plain, plain, plain),
        names,
        tops = DesertLast
    }: {
        readonly plans?: readonly SeatPlan[]
        readonly names?: readonly string[]
        readonly tops?: readonly StackShowing[]
    } = {}
) {
    const host = await atCards(plans, names)
    host.edit((state) => {
        arrange(state, host.order)
        showOnStacks(state, tops)
        state.recomputeRanks()
    })
    return host
}

/** R-4.11.2 The landscapes took Desert's own: the tile I left is on another stack. */
function lastFirstTile(state: HydratedFeudumGameState): readonly StackShowing[] {
    const [left] = firstEpochRegions(state)
    assertExists(left, 'R-4.11.2 A tile I is left for the die')
    return RegionIds.map((region) => (region === left ? 1 : 2))
}

/** R-4.12 One roll from epoch II. */
async function fiveSeatsNext(
    first: { readonly filled?: boolean } = {},
    tops: (state: HydratedFeudumGameState) => readonly StackShowing[] = () => DesertLast
): Promise<FixtureTable> {
    const { host, seat } = await guildMarks()
    host.edit((state) => {
        const [ana, bram, cleo, dov, esme] = host.order
        tendLandscape(state, bram, ana, first)
        tendLandscape(state, bram, ana)
        tendLandscape(state, ana, cleo)
        tendLandscape(state, dov, esme)
        buildFeudum(state, bram, emptySpace(state, 'town'))
        showOnStacks(state, tops(state))
        state.recomputeRanks()
    })
    return { host, seat }
}

/** R-4.11.2, R-6.1 Epoch IV stacks, one run out: the next roll brings epoch V. */
const LastTileOfFive = ['V', 4, 4, 4, 4, 4] as const

function fourthEpoch(state: HydratedFeudumGameState) {
    state.epoch = 'track.epoch.iv'
}

/** R-4.3.4 On this farm or the first one free. */
function tendMine(
    state: HydratedFeudumGameState,
    ruler: string,
    serf: string,
    spaceId = emptySpace(state, 'farm')
) {
    serfOn(state, spaceId, ruler, serf)
    landscapeOn(state, spaceId, 'sulfur-mine', 0)
    fillLandscape(state, spaceId)
}

/** R-4.12.3 All asked at once. */
async function fourSerfsAsked(
    names?: readonly string[],
    vessels: readonly VesselType[] = []
): Promise<FixtureTable> {
    const host = await dawnNext(
        (state, [ruler, ...serfs]) => {
            for (const serf of serfs) {
                tendLandscape(state, ruler, serf)
            }
            for (const vessel of vessels) {
                giveVessel(state, ruler, vessel)
            }
        },
        { plans: seats(plain, plain, plain, plain, plain), ...(names ? { names } : {}) }
    )
    await forfeitRound(host)
    return { host, seat: first(host) }
}

/**
 * R-4.11.1 The die's first roll names a stack with no tile it may remove, its second names Desert.
 */
function refuseOnce(state: HydratedFeudumGameState) {
    const seed = [...Array(1000).keys()].find((one) => {
        const { randInt } = new Prng({ seed: one, invocations: 0 })
        const faces = [0, 1].map(() => RegionIds[randInt(RegionIds.length)])
        return faces[0] !== 'desert' && faces[1] === 'desert'
    })
    assertExists(seed, 'R-4.11.1 A seed rolls another stack, then Desert')
    state.protectedPrng = { seed, invocations: 0 }
}

/** R-4.12.5 Each guild short of what the third dawn gives back, in every place it does. */
function sellOutGuilds(state: HydratedFeudumGameState, owner: string) {
    setMarket(state, { food: 1, wood: 1 })
    setCarts(state, {})
    setBarn(state, { saltpeter: 1, food: 1 })
    setRowMarkers(
        state,
        knightRows(state).map(() => 1)
    )
    setScrolls(state, [])
    const { alchemist, farmer, monk } = state.guilds
    for (const vessel of alchemist.vesselsForSale.splice(0)) {
        state.supply.vessels[vessel] += 1
    }
    const seat = { kind: 'player', playerId: owner } as const
    for (const sealId of [...monk.rosary]) {
        moveBead(state, sealId, { kind: 'rosary' }, seat)
    }
    for (const { id: space } of ChickenSpaces) {
        const sealId = farmer.chickens[space]
        if (sealId) {
            moveBead(state, sealId, { kind: 'chicken', space }, seat)
        }
    }
}

const SulfurCharter: WritId = 'writ.charter.sulfur-barrel'

/** R-6.1, R-6.3, R-4.4.3 The lifts tie the first two seats, the first's barrel fuller. */
async function gameEnding(lift: readonly number[]) {
    const host = await atCards(
        seats({ goods: ['sulfur', 'iron', 'food'], sulfurToBarrel: true }, plain, plain)
    )
    const [ana, bram] = host.order
    host.edit((state) => {
        state.epoch = 'track.epoch.iv'
        showOnStacks(state, ['V', 4, 4, 4, 4, 4])
        fillBarrel(state, ana, 1)
        fillBarrel(state, bram, 1)
        giveSeal(state, ana)
        holdWrit(state, ana, SulfurCharter)
        host.order.forEach((playerId, index) => {
            state.getPlayerState(playerId).score += lift[index] ?? 0
        })
    })
    await forfeitRound(host)
    await feedWithFood(host)
    return host
}

async function piecesToRead(): Promise<FixtureTable> {
    const host = await atCards(seats(plain, plain, plain, plain, plain))
    host.edit((state) => {
        const [ana, bram, cleo, dov, esme] = host.order
        state.epoch = 'track.epoch.iii'
        const plays = (playerId: string, ...played: HydratedFeudumPlayerState['played']) => {
            const player = state.getPlayerState(playerId)
            const left = (player.hand ?? [])
                .filter((held) => played.every(({ kind }) => kind !== held))
                .slice(0, 4 - played.length)
            player.played = played
            player.hand = left
            player.handCount = left.length
        }
        plays(ana, { kind: 'harvest', use: 'special' }, { kind: 'tax', use: 'regular' })
        plays(
            bram,
            { kind: 'tax', use: 'forfeited' },
            { kind: 'repeat', use: 'regular', replayedKind: 'influence' },
            { kind: 'defend', use: 'defend-flip' }
        )
        plays(cleo, { kind: 'conquer', use: 'regular' })
        plays(dov, { kind: 'influence', use: 'regular' })
        plays(esme, { kind: 'guild', use: 'special' })
        const scores = [96, 104, 104, 71, 38]
        const shillings = [7, 14, 9, 3, 0]
        host.order.forEach((playerId, index) => {
            state.getPlayerState(playerId).score = scores[index]
            setShillings(state, playerId, shillings[index])
        })
        for (const good of [
            'iron',
            'iron',
            'wood',
            'sulfur',
            'saltpeter',
            'food',
            'food'
        ] as const) {
            giveGood(state, bram, good)
        }
        for (let tile = 0; tile < 5; tile += 1) {
            giveTile(state, bram)
        }
        for (const vessel of VesselTypes) {
            giveVessel(state, bram, vessel)
        }
        giveVessel(state, cleo, 'ship')
        giveTile(state, dov)
        giveTile(state, ana)
        for (let each = 0; each < 2; each += 1) {
            giveSeal(state, bram)
            giveBead(state, bram)
        }
        giveSeal(state, ana)
        giveBead(state, cleo)
        for (const { id } of Mandates.slice(0, 3)) {
            holdWrit(state, bram, id)
        }
        holdWrit(state, ana, 'writ.mandate.4')
        holdWrit(state, dov, 'writ.mandate.5')
        fillBarrel(state, bram, 2)
        state.militaryService[bram] = 'track.military.2'
        state.voyageTrack[ana] = 'track.voyage.2'
        buildFeudum(state, bram, emptySpace(state, 'town'))
        holdWrit(state, ana, 'writ.charter.central-kingdom')
        holdWrit(state, ana, 'writ.charter.monster-defeat')
        const crowd = [
            [ana, ['farmer', 'knight']],
            [bram, ['merchant', 'noble']],
            [cleo, ['monk']],
            [dov, ['alchemist']]
        ] as const
        for (const [playerId, characters] of crowd) {
            const { pawns } = state.getPlayerState(playerId)
            characters.forEach((character, index) => {
                pawns[index].character = character
                pawns[index].spaceId = Forest2
            })
        }
        giveMonster(state, esme, 'behemoth', Forest2)
        abandonVessel(state, Forest2, 'ship')
        for (const spaceId of [Forest2, Forest1, Desert1] as const) {
            if (!state.spaces[spaceId].ruler) {
                placeMarker(state, ana, spaceId)
            }
        }
        placeMarker(state, dov, Forest2)
        tendLandscape(state, bram, ana)
        tendLandscape(state, cleo, dov)
        state.recomputeRanks()
    })
    return { host, seat: first(host) }
}

/** R-4.10.1 */
async function feedWithFood(host: FeudumHost) {
    while (host.state.machineState === MachineState.Nourishing) {
        const [playerId] = host.state.flow.nourish?.pending ?? []
        assertExists(playerId, 'R-4.10 A seat is asked to nourish')
        await host.send(playerId, { type: ActionType.Nourish, wineFed: [], unfed: [] })
    }
}

/** R-3.6 Each round as each character in turn. */
async function migratedOnto(characters: readonly Character[]) {
    const plans = seats(
        {
            goods: Plain,
            character: 'alchemist',
            on: 'outpost',
            hand: ['migrate', 'tax', 'guild', 'harvest']
        },
        { goods: Plain, character: 'knight' },
        { goods: Plain, character: 'knight' }
    )
    const host = await atCards(plans)
    const seat = first(host)
    for (const [index, character] of characters.entries()) {
        await othersForfeitUntil(host, seat)
        const { spaceId } = new HydratedFeudumGameState(host.state).getPlayerState(seat).pawns[0]
        assertExists(spaceId, 'R-1.4.7 The first pawn stands where it was placed')
        await host.send(seat, {
            type: ActionType.Migrate,
            pawn: index + 2,
            onto: { character, spaceId }
        })
        await forfeitRound(host)
        await finalise(host, plans)
    }
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-4.6.3, R-4.2.4 Four markers in its Knight row, its pawns on three spaces. */
async function knightTradeTable() {
    const { host, seat } = await atGuild(seats(guildSeat('farmer'), plain, plain))
    host.edit((state) => {
        threePawns(state, seat)
        const markers = knightRows(state).map(({ row }) => row.markers)
        markers[seatRowIndex(state, seat)] = 4
        setRowMarkers(state, markers)
    })
    return { host, seat }
}

/** R-4.6.3 Four markers in its Knight row, its pawn on one space only. */
async function knightTameOne() {
    const { host, seat } = await atGuild(seats(guildSeat('farmer'), plain, plain))
    host.edit((state) => {
        const markers = knightRows(state).map(({ row }) => row.markers)
        markers[seatRowIndex(state, seat)] = 4
        setRowMarkers(state, markers)
    })
    return { host, seat }
}

/** R-4.6.3 The haversack keeps `food` food, if given. */
async function farmerTradeTable(
    farms: number,
    { food, rank = 'merchant' }: { food?: number; rank?: GuildId } = {}
) {
    const { host, seat } = await atGuild(seats(guildSeat(rank), plain, plain))
    host.edit((state) => {
        ruleFarm(state, seat, emptySpace(state, 'farm'), { food: 2, wood: 2 })
        if (farms > 1) {
            ruleFarm(state, seat, emptySpace(state, 'farm'), { iron: 3 })
        }
        if (food !== undefined) {
            const [other] = othersOf(state, seat)
            assertExists(other, 'R-1.4 Another seat holds the food the haversack gives up')
            state.getPlayerState(other).goods.food += state.supply.haversack.food - food
            state.supply.haversack.food = food
        }
    })
    return { host, seat }
}

/** R-6.3 From a game played out without them. */
async function tyingLifts(): Promise<number[]> {
    const played = await gameEnding([0, 0, 0])
    const totals = new HydratedFeudumGameState(played.state).players.map(({ score }) => score)
    const top = Math.max(...totals) + 5
    return totals.map((total, index) => (index < 2 ? top - total : 0))
}

/** R-3.15 Conquer forfeited, then Defend, Move and Explore played. */
async function repeatRound(): Promise<FixtureTable> {
    const host = await atCards(
        seats(
            {
                goods: ['saltpeter', 'iron', 'wood'],
                on: 'farm',
                hand: ['conquer', 'defend', 'move', 'explore', 'repeat'],
                pouch: 'saltpeter'
            },
            plain,
            plain
        )
    )
    const seat = first(host)
    host.edit((state) => {
        giveGood(state, seat, 'saltpeter')
        ruleOutpost(state, seat)
    })
    await host.send(seat, { type: ActionType.ForfeitCard, kind: 'conquer' })
    await othersForfeitUntil(host, seat)
    await host.send(seat, { type: ActionType.PlayDefend })
    await othersForfeitUntil(host, seat)
    await host.send(seat, {
        type: ActionType.Move,
        steps: [
            {
                piece: { kind: 'pawn', playerId: seat, n: 1 },
                to: roadNeighbour(host, seat),
                medium: 'road'
            }
        ]
    })
    await othersForfeitUntil(host, seat)
    await host.send(seat, { type: ActionType.Explore, revealsInfo: true })
    const offer = keepWritsOffer(new HydratedFeudumGameState(host.state), seat)
    assertExists(offer, 'R-4.4.1 The drawer is asked to keep')
    await host.send(seat, {
        type: ActionType.KeepWrits,
        keep: offer.drawn.slice(0, offer.keep)
    })
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-3.16.3 The seat shares a space with `guild`'s master (pushes) or journeyman (pulls). */
async function feastWith(guild: Character, rank: 'master' | 'journeyman') {
    const met: SeatPlan = { goods: Plain, character: guild, space: Desert3 }
    const feaster = guildSeat(guild === 'knight' ? 'monk' : 'knight', {
        goods: ['sulfur', 'iron', 'food'],
        sulfurToBarrel: true,
        space: Desert3
    })
    const host = await atCards(
        rank === 'master' ? seats(met, plain, feaster) : seats(guildSeat(guild), met, feaster)
    )
    const seat = host.order[2]
    assertExists(seat, 'R-1.4 A third seat')
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

const FeastShortArranged =
    'R-4.3-H3 As guild-feast, with no sulfur in the barrel and two region tiles, which a seat collects over rounds.'

/** R-4.3-H3 */
function emptyBarrel(state: HydratedFeudumGameState, seat: string, tiles: number): void {
    const player = state.getPlayerState(seat)
    state.supply.haversack.sulfur += player.barrel
    player.barrel = 0
    for (let given = 0; given < tiles; given += 1) {
        giveTile(state, seat)
    }
}

/** R-3.16.2 Its shillings are spent, and its own guild used this round. */
function onlyFeasts(state: HydratedFeudumGameState, seat: string): void {
    setShillings(state, seat, 0)
    state.getPlayerState(seat).guildsUsed = ['knight']
}

/** R-3.16.3, R-4.3-H3 */
async function feastShort(): Promise<FixtureTable> {
    const host = await atCards(
        seats(
            { goods: Plain, character: 'merchant', space: Desert3 },
            guildSeat('knight', { goods: Plain, space: Desert3 }),
            plain
        )
    )
    const seat = second(host)
    assertExists(seat, 'R-1.4 A second seat')
    await othersForfeitUntil(host, seat)
    host.edit((state) => {
        giveTile(state, seat)
        giveTile(state, seat)
    })
    return { host, seat }
}

/** R-4.6.4 */
function merchantPullGoods(state: HydratedFeudumGameState) {
    setBarn(state, { iron: 2, wood: 1 })
    setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
}

const BesideOwnArranged =
    "R-4.6.4 Two iron and a wood in the barn, the market's iron and wood bins with room, and the seat's shillings spent: only Farmer trades fill the barn, trades empty the market's bins, and shillings go on trades."

async function feastOnMerchantPull(): Promise<FixtureTable> {
    const { host, seat } = await feastWith('merchant', 'journeyman')
    host.edit(merchantPullGoods)
    return { host, seat }
}

/** R-3.15, R-3.16.3 */
async function feastByRepeat(): Promise<FixtureTable> {
    const host = await atCards(
        seats(
            { goods: Plain, character: 'merchant', space: Desert3 },
            guildSeat('knight', {
                space: Desert3,
                hand: ['guild', 'repeat', 'tax', 'harvest']
            }),
            plain
        )
    )
    const seat = second(host)
    await othersForfeitUntil(host, seat)
    await host.send(seat, { type: ActionType.ForfeitCard, kind: 'guild' })
    await othersForfeitUntil(host, seat)
    host.edit((state) => {
        returnGoods(state, seat)
        for (let given = 0; given < 3; given += 1) {
            giveTile(state, seat)
        }
    })
    return { host, seat }
}

/** R-3.16.3 */
async function feastsOnTwoSpaces(other: SpaceId): Promise<FixtureTable> {
    const host = await atCards(
        seats(
            { goods: Plain, character: 'merchant', space: Desert3 },
            guildSeat('knight', {
                goods: ['sulfur', 'iron', 'food'],
                sulfurToBarrel: true,
                space: Desert3
            }),
            { goods: Plain, character: 'farmer', space: Desert3 },
            { goods: Plain, character: 'alchemist' },
            plain
        )
    )
    const seat = second(host)
    const alchemist = host.order[3]
    assertExists(alchemist, 'R-1.4 A fourth seat')
    host.edit((state) => {
        merchantPullGoods(state)
        addPawn(state, seat, 'knight', other)
        addPawn(state, alchemist, 'alchemist', other)
        state.recomputeRanks(seat)
        state.recomputeRanks(alchemist)
    })
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-3.16.3 Its own pull beside a feast on the master's push. */
async function besideOwn(): Promise<FixtureTable> {
    const host = await atCards(
        seats(
            { goods: Plain, character: 'merchant', space: Desert3 },
            guildSeat('merchant', {
                goods: ['sulfur', 'iron', 'food'],
                sulfurToBarrel: true,
                space: Desert3
            }),
            plain
        )
    )
    const seat = second(host)
    assertExists(seat, 'R-1.4 A second seat')
    host.edit((state) => {
        merchantPullGoods(state)
        setShillings(state, seat, 0)
    })
    await othersForfeitUntil(host, seat)
    return { host, seat }
}

/** R-4.7 */
async function reeveOfferWith(
    arrange: (state: HydratedFeudumGameState, seat: string) => void
): Promise<FixtureTable> {
    const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
    host.edit((state) => arrange(state, seat))
    return { host, seat }
}

const ScoringPush = {
    goods: ['food', 'food', 'sulfur', 'sulfur']
} as const satisfies GuildFunctionParams

/** R-1.4, R-4.7 Stored as sent: its reeve offer waits. */
async function reeveAsked(viewer: 'first' | 'second'): Promise<FixtureTable> {
    const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
    await guildAction(host, seat, 'merchant', 'push', ScoringPush)
    const watcher = second(host)
    assertExists(watcher, 'R-1.4 A second seat')
    return { host, seat: viewer === 'first' ? seat : watcher }
}

const LateScores = [96, 104, 104, 71, 38] as const
const LateArranged =
    'R-3.2, R-3.15, R-4.5 Epoch III part way through a round: the second seat holds five tiles, every kind of vessel, three writs, two seals and two beads, rules a feudum and has two service spaces covered; between them the seats have played a special, a forfeited Tax, a Repeat on Influence and a flipped Defend. A game earns all that over many rounds.'

type CardsPlayed = readonly HydratedFeudumPlayerState['played'][]
const LateCards: CardsPlayed = [
    [{ kind: 'harvest', use: 'special' }],
    [
        { kind: 'tax', use: 'forfeited' },
        { kind: 'repeat', use: 'regular', replayedKind: 'influence' },
        { kind: 'defend', use: 'defend-flip' }
    ],
    [{ kind: 'conquer', use: 'regular' }],
    [{ kind: 'influence', use: 'regular' }],
    [{ kind: 'guild', use: 'special' }]
]
const EveryUse: CardsPlayed = [
    [
        { kind: 'harvest', use: 'regular' },
        { kind: 'conquer', use: 'forfeited' }
    ],
    [
        { kind: 'guild', use: 'special' },
        { kind: 'tax', use: 'forfeited' },
        { kind: 'repeat', use: 'regular', replayedKind: 'explore', dejaVu: true },
        { kind: 'defend', use: 'defend-flip' }
    ],
    [{ kind: 'move', use: 'special' }],
    [
        { kind: 'influence', use: 'regular' },
        { kind: 'repeat', use: 'regular', replayedKind: 'influence' }
    ],
    [{ kind: 'repeat', use: 'regular' }]
]

async function lateTable(
    scores: readonly number[],
    names: readonly string[] = SeatNames,
    rounds = LateCards
): Promise<FixtureTable> {
    const host = await atCards(seats(...scores.map(() => plain)), names)
    host.edit((state) => {
        const [holder, full, sulfured, tiled] = host.order
        const shillings = [7, 14, 9, 3, 0]
        state.epoch = 'track.epoch.iii'
        host.order.forEach((playerId, index) => {
            const player = state.getPlayerState(playerId)
            player.played = [...rounds[index]]
            player.hand = (player.hand ?? []).slice(0, -rounds[index].length)
            player.handCount = player.hand.length
            player.score = scores[index]
            setShillings(state, playerId, shillings[index])
        })
        for (const good of [
            'iron',
            'iron',
            'wood',
            'sulfur',
            'saltpeter',
            'food',
            'food'
        ] as const) {
            giveGood(state, full, good)
        }
        for (let more = 0; more < 5; more += 1) {
            giveTile(state, full)
        }
        for (const vessel of VesselTypes) {
            giveVessel(state, full, vessel)
        }
        for (let more = 0; more < 2; more += 1) {
            giveSeal(state, full)
            giveBead(state, full)
        }
        for (const { id } of Mandates.slice(0, 3)) {
            holdWrit(state, full, id)
        }
        fillBarrel(state, full, 2)
        state.militaryService[full] = 'track.military.2'
        giveTile(state, holder)
        giveSeal(state, holder)
        holdWrit(state, holder, Mandates[3].id)
        state.voyageTrack[holder] = 'track.voyage.2'
        if (sulfured) {
            giveVessel(state, sulfured, 'ship')
            giveBead(state, sulfured)
            state.supply.haversack.sulfur -= 1
            state.getPlayerState(sulfured).pouch = 'sulfur'
        }
        if (tiled) {
            giveTile(state, tiled)
            holdWrit(state, tiled, Mandates[4].id)
        }
        buildFeudum(state, full, emptySpace(state, 'town'))
        state.recomputeRanks()
    })
    return { host, seat: first(host) }
}

/** R-6.2, R-6.3 */
interface EndPlan {
    readonly names?: readonly string[]
    readonly viewer?: number
    readonly barrels?: readonly number[]
    readonly scores?: readonly number[]
    /**
     * R-4.4.3 One charter more than its seals for the second seat, and one with no seal for the
     * last, which the last dawn costs points (R-4.9.2).
     */
    readonly unsealed?: boolean
    /** R-4.12.3 One alone has a silver mine's shillings. */
    readonly serfs?: 'none' | 'silver'
    /** R-4.7 */
    readonly ashore?: boolean
    /** R-6.2 */
    readonly sets?: boolean
    /** R-4.4.3 Seven at five seats. */
    readonly charters?: 'seven' | 'none'
}

const EndScores = [80, 80, 65, 71, 58] as const
const EndArranged =
    'R-6.1, R-6.2, R-6.3 Epoch IV with a stack empty, seats on the voyage track, a large empire with a set, charters with a seal each, and the scores lifted to where they end: the game runs to its end over many rounds.'

/** R-6.1 `lift` is added to the scores. */
async function lastRound(
    count: number,
    {
        names,
        barrels = [2, 1],
        unsealed = false,
        serfs,
        ashore = false,
        sets = false,
        charters
    }: EndPlan,
    lift: readonly number[]
): Promise<FeudumHost> {
    const host = await atCards(seats(...Array.from({ length: count }, () => plain)), names)
    host.edit((state) => {
        const [ana, bram, cleo, dov] = host.order
        fourthEpoch(state)
        const stands = [Forest2, Forest3, Desert1, Badlands3, Forest1]
        host.order.forEach((playerId, index) => {
            const player = state.getPlayerState(playerId)
            player.pawns.forEach((pawn, own) => {
                pawn.character = GuildIds[(index * 2 + own) % GuildIds.length]
                pawn.spaceId = stands[(index + own) % stands.length]
            })
            holdFood(state, playerId, player.pawns.length)
            player.influenceSupply += state.supply.influence[playerId]
            state.supply.influence[playerId] = 0
        })
        if (cleo && !serfs) {
            tendLandscape(state, bram, ana)
            tendLandscape(state, ana, cleo)
        }
        if (cleo && serfs === 'silver') {
            const mine = emptySpace(state, 'farm')
            serfOn(state, mine, ana, cleo)
            landscapeOn(state, mine, 'silver-mine', 0)
            fillLandscape(state, mine)
            holdWrit(state, cleo, 'writ.mandate.1')
            holdWrit(state, cleo, 'writ.mandate.2')
        }
        for (let outposts = 0; outposts < 3; outposts += 1) {
            ruleOutpost(state, ana)
        }
        if (sets) {
            ruleOutpost(state, ana)
            ruleFarm(state, ana, emptySpace(state, 'farm'), {})
            ruleFarm(state, ana, emptySpace(state, 'farm'), {})
            buildFeudum(state, ana, emptySpace(state, 'outpost'), 'disc.feudum.monk-1', 'monk')
        }
        ruleTown(state, bram)
        ruleTown(state, bram)
        buildFeudum(state, bram, emptySpace(state, 'town'))
        const last = host.order[count - 1]
        for (const other of host.order.slice(2)) {
            if (unsealed && other === last) {
                buildFeudum(state, last, emptySpace(state, 'outpost'), 'disc.feudum.monk-1', 'monk')
            } else {
                ruleOutpost(state, other)
            }
        }
        const voyages = ['5', '3', '4', '3'] as const
        for (const [index, space] of (ashore ? [] : voyages).entries()) {
            const afloat = host.order.at(index)
            if (afloat && index < count) {
                state.voyageTrack[afloat] = `track.voyage.${space}`
            }
        }
        state.militaryService[bram] = 'track.military.1'
        const shillings = [7, 11, 8, 14, 2]
        host.order.forEach((playerId, index) => {
            setShillings(state, playerId, shillings[index])
            fillBarrel(state, playerId, barrels[index] ?? 0)
        })
        const seal = (playerId: string, writId: WritId) => {
            holdWrit(state, playerId, writId)
            giveSeal(state, playerId)
        }
        if (charters !== 'none') {
            seal(ana, SulfurCharter)
            seal(ana, 'writ.charter.central-kingdom')
            seal(bram, 'writ.charter.southern-kingdom')
            holdWrit(state, bram, 'writ.mandate.4')
        }
        if (dov && charters !== 'none') {
            seal(dov, 'writ.charter.northern-kingdom')
        }
        if (charters === 'seven') {
            seal(cleo, 'writ.charter.monster-defeat')
            seal(last, 'writ.charter.western-kingdom')
            seal(last, 'writ.charter.isolated-kingdom')
        }
        if (unsealed) {
            holdWrit(state, bram, 'writ.charter.western-kingdom')
            holdWrit(state, last, 'writ.charter.eastern-kingdom')
            for (const pawn of state.getPlayerState(last).pawns) {
                pawn.spaceId = undefined
            }
        }
        showOnStacks(state, [...LastTileOfFive].toReversed())
        state.recomputeRanks()
        host.order.forEach((playerId, index) => {
            state.getPlayerState(playerId).score += lift[index] ?? 0
        })
    })
    return host
}

/** R-6.1 */
async function endPlayed(...late: Parameters<typeof lastRound>): Promise<FeudumHost> {
    const host = await lastRound(...late)
    await forfeitRound(host)
    while (!host.state.result) {
        const [playerId] = host.state.activePlayerIds
        await host.send(playerId, { type: ActionType.CollectLandscapes, spaceIds: [] })
    }
    return host
}

async function liftsOf(count: number, plan: EndPlan): Promise<readonly number[]> {
    const { scores = EndScores } = plan
    const untouched = await endPlayed(count, plan, [])
    return untouched.state.players.map(({ score }, index) => scores[index] - score)
}

function looking(host: FeudumHost, { viewer = 0 }: EndPlan): FixtureTable {
    const seat = host.order[viewer]
    assertExists(seat, 'R-1.4 The seat that looks is in the game')
    return { host, seat }
}

async function gameEnded(count: number, plan: EndPlan = {}): Promise<FixtureTable> {
    return looking(await endPlayed(count, plan, await liftsOf(count, plan)), plan)
}

/** R-6.1 One card is left, whose forfeit brings the last dawn. */
async function gameEndsNext(count: number, plan: EndPlan = {}): Promise<FixtureTable> {
    const host = await lastRound(count, plan, await liftsOf(count, plan))
    await forfeitAllButOne(host)
    return looking(host, plan)
}

async function gameCalled(named: boolean): Promise<FixtureTable> {
    const { host, seat } = await lateTable(LateScores.slice(0, 4))
    const action = createCallGameAction({
        gameId: host.game.id,
        index: host.state.actionCount,
        ballot: {
            initiatorPlayerId: seat,
            ...(named ? { declaredWinnerId: host.order[1] } : {}),
            approvingPlayerIds: host.order,
            decliningPlayerIds: []
        },
        players: host.game.players
    })
    const result = new GameEngine(FeudumRuntime).executeCanonicalAction({
        game: host.game,
        state: host.state,
        action
    })
    host.state = canonical(result.updatedState)
    host.actions.push(...result.processedActions)
    return { host, seat }
}

export const Fixtures = {
    'setup-goods': {
        build: () => {
            const host = new FeudumHost(3, SeatNames.slice(0, 3))
            return Promise.resolve({ host, seat: host.setupSeat })
        }
    },
    'log-turn': {
        async build() {
            const { host, next } = recordedTable('Move')
            return { host, seat: next }
        }
    },
    'log-draw': {
        async build() {
            const { host, next } = recordedTable('KeepWrits')
            return { host, seat: host.order.find((playerId) => playerId !== next) ?? next }
        }
    },
    'log-long-names': {
        async build() {
            const { host, next } = recordedTable('Move', LongNames)
            return { host, seat: next }
        }
    },
    'log-whole-game': {
        async build() {
            const { host, next } = recordedTable()
            return { host, seat: next }
        }
    },
    'setup-pawn': {
        build: async () => {
            const plans = seats(plain, plain, plain)
            const host = new FeudumHost(3, SeatNames.slice(0, 3))
            await chooseGoods(host, plans)
            return { host, seat: host.setupSeat }
        }
    },
    'setup-third-knight': {
        build: async () => {
            const plans = seats(plain, plain, plain, plain)
            const host = new FeudumHost(4, SeatNames.slice(0, 4))
            await chooseGoods(host, plans)
            for (const _ of [1, 2]) {
                await host.send(host.setupSeat, {
                    type: ActionType.PlaceStartingPawn,
                    character: 'knight',
                    spaceId: startingSpaceShowing(host, 'outpost')
                })
            }
            return { host, seat: host.setupSeat }
        }
    },
    'hands-second-sulfur': {
        build: async () => {
            const host = await atHands(Pouches)
            return { host, seat: second(host) }
        }
    },
    'hands-first-saltpeter': {
        build: async () => {
            const host = await atHands(Pouches)
            return { host, seat: first(host) }
        }
    },
    'hands-first-sulfur': {
        build: async () => {
            const host = await atHands(seats({ goods: ['sulfur', 'iron', 'wood'] }, plain, plain))
            return { host, seat: first(host) }
        }
    },
    /** R-3.3 Never both in the pouch. */
    'hands-both': {
        build: async () => {
            const host = await atHands(
                seats({ goods: ['saltpeter', 'sulfur', 'iron'] }, plain, plain)
            )
            return { host, seat: first(host) }
        }
    },
    'hands-five-seats': {
        build: async () => {
            const host = await atHands(seats(plain, plain, plain, plain, plain))
            return { host, seat: first(host) }
        }
    },
    'hands-long-names': {
        build: async () => {
            const host = await atHands(seats(plain, plain, plain, plain, plain), LongNames)
            return { host, seat: first(host) }
        }
    },
    /** R-4.4 */
    'hands-writs': {
        arranged:
            'R-4.4.4 Three writs held while hands are chosen: a seat draws them over Explores in earlier rounds.',
        build: async () => {
            const host = await atHands(Pouches)
            const seat = first(host)
            host.edit((state) => {
                for (const writId of ThreeWrits) {
                    holdWrit(state, seat, writId)
                }
            })
            return { host, seat }
        }
    },
    'hands-tiles': {
        arranged:
            'R-4.3.1 Five seats choose their hands, the first holding six region tiles and a vessel of each kind: it collects them over earlier rounds.',
        build: async () => {
            const host = await atHands(seats(plain, plain, plain, plain, plain))
            const seat = first(host)
            host.edit((state) => {
                for (let more = 0; more < 6; more += 1) {
                    giveTile(state, seat)
                }
                for (const vessel of VesselTypes) {
                    giveVessel(state, seat, vessel)
                }
            })
            return { host, seat }
        }
    },
    'hands-barrel-sulfur': {
        build: async () => {
            const host = await atHands(
                seats({ goods: ['sulfur', 'iron', 'wood'], sulfurToBarrel: true }, plain, plain)
            )
            return { host, seat: first(host) }
        }
    },
    'cards-merchant-under-marker': {
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, on: 'outpost', hand: ['influence', 'tax', 'guild', 'harvest'] },
                    {
                        goods: Plain,
                        character: 'merchant',
                        on: 'outpost',
                        hand: ['influence', 'tax', 'guild', 'harvest']
                    },
                    plain
                )
            )
            await host.send(first(host), { type: ActionType.Influence })
            return { host, seat: second(host) }
        }
    },
    'cards-influence-two': {
        arranged:
            'R-3.8-H1 A second pawn on an empty outpost: two spaces take a marker, so each may be left out.',
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, on: 'outpost', hand: ['influence', 'tax', 'guild', 'harvest'] },
                    plain,
                    plain
                )
            )
            const seat = first(host)
            host.edit((state) => {
                addPawn(state, seat, 'farmer', emptySpace(state, 'outpost'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-influence-short': {
        arranged:
            'R-1.1 One marker left for two spaces, the rest in the general supply: a seat gets that low late in the game.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-influence-two').build()
            host.edit((state) => {
                const player = state.getPlayerState(seat)
                state.supply.influence[seat] += player.influenceSupply - 1
                player.influenceSupply = 1
            })
            return { host, seat }
        }
    },
    'cards-influence-money-two': {
        arranged:
            "R-3.8.3, R-3.8-H1 A second pawn on a farm: the merchant's space may be left out beside another.",
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-merchant-under-marker').build()
            host.edit((state) => {
                addPawn(state, seat, 'farmer', 'space.desert.4')
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-influence-money-short': {
        arranged:
            "R-1.1, R-3.8.3 Two markers left for three spaces, one of them the merchant's under a lone marker: a seat gets that low late in the game.",
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-influence-money-two').build()
            host.edit((state) => {
                addPawn(state, seat, 'monk', Forest3)
                const player = state.getPlayerState(seat)
                state.supply.influence[seat] += player.influenceSupply - 2
                player.influenceSupply = 2
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-influence-low': {
        arranged:
            "R-3.8 Three pawns on the lowest spaces of the map, the first two under another seat's markers: walking there takes rounds.",
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, hand: ['influence', 'tax', 'guild', 'harvest'] },
                    plain,
                    plain
                )
            )
            const seat = first(host)
            host.edit((state) => {
                const [other] = othersOf(state, seat)
                state.getPlayerState(seat).pawns[0].spaceId = Desert2
                addPawn(state, seat, 'farmer', Desert3)
                addPawn(state, seat, 'farmer', Desert5)
                showAt(state, Desert2, 'outpost')
                showAt(state, Desert3, 'farm')
                placeMarker(state, other, Desert2)
                placeMarker(state, other, Desert3)
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-last-conquer': {
        build: async () => {
            const host = await atCards(
                seats({ goods: Plain, hand: ['tax', 'guild', 'harvest', 'conquer'] }, plain, plain)
            )
            const seat = first(host)
            for (const _ of [1, 2, 3]) {
                await othersForfeitUntil(host, seat)
                await host.send(seat, {
                    type: ActionType.ForfeitCard,
                    kind: handOf(host, seat)[0]
                })
            }
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    /** R-3.6 It is picked for the seat. */
    'cards-last-migrate': {
        build: async () => {
            const host = await atCards(
                seats(
                    {
                        goods: Plain,
                        character: 'alchemist',
                        on: 'outpost',
                        hand: ['tax', 'guild', 'harvest', 'migrate']
                    },
                    { goods: Plain, character: 'knight' },
                    { goods: Plain, character: 'knight' }
                )
            )
            const seat = first(host)
            for (const _ of [1, 2, 3]) {
                await othersForfeitUntil(host, seat)
                await host.send(seat, {
                    type: ActionType.ForfeitCard,
                    kind: handOf(host, seat)[0]
                })
            }
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'cards-sulfur-pouch': {
        build: async () => {
            const host = await atCards(
                seats(
                    {
                        goods: ['sulfur', 'iron', 'wood'],
                        on: 'town',
                        hand: ['influence', 'tax', 'guild', 'explore'],
                        pouch: 'sulfur'
                    },
                    plain,
                    plain
                )
            )
            const seat = first(host)
            await influenceThenBack(host, seat)
            return { host, seat }
        }
    },
    'cards-migrate': {
        build: async () => {
            const host = await atCards(
                seats(
                    {
                        goods: Plain,
                        character: 'alchemist',
                        on: 'outpost',
                        hand: ['migrate', 'tax', 'guild', 'harvest']
                    },
                    { goods: Plain, character: 'knight' },
                    { goods: Plain, character: 'knight' }
                )
            )
            return { host, seat: first(host) }
        }
    },
    /** R-3.6 One waits in supply. */
    'cards-migrate-two-on': {
        build: () => migratedOnto(['merchant'])
    },
    /** R-1.1, R-3.6.1 */
    'cards-migrate-all-on': {
        build: () => migratedOnto(['merchant', 'monk'])
    },
    'cards-migrate-islands': {
        arranged:
            "R-3.6.1 The seat's pawn on island 3 and its marker on island 4, by the map's lower-left corner: Migrate lights both.",
        build: () => migrateByTheIslands({ goods: Plain })
    },
    'cards-sulfur-migrate-islands': {
        arranged:
            "R-3.3, R-3.6.1 The seat's pawn on island 3 and its marker on island 4, and a sulfur in the pouch: Migrate, the second of two cards, lights both.",
        build: () => migrateByTheIslands({ goods: ['sulfur', 'food', 'iron'], pouch: 'sulfur' })
    },
    'cards-improve-town': {
        arranged:
            'R-3.9 The seal: every way to one runs through a guild board or a Harvest with beads.',
        build: async () => {
            const { host, seat } = await rulingTown('monk', [
                'influence',
                'improve',
                'tax',
                'guild'
            ])
            host.edit((state) => giveSeal(state, seat))
            return { host, seat }
        }
    },
    'cards-improve-farm': {
        arranged: 'R-3.9-H1 An iron: a guild board or a Harvest gives one.',
        build: async () => {
            const { host, seat } = await rulingFarm('monk', [
                'influence',
                'improve',
                'tax',
                'guild'
            ])
            host.edit((state) => giveGood(state, seat, 'iron'))
            return { host, seat }
        }
    },
    'cards-improve-two-farms': {
        arranged:
            'R-3.9.1 A second farm ruled, so two spaces light with one step: a short game rules one.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-improve-farm').build()
            host.edit((state) => {
                placeMarker(state, seat, emptySpace(state, 'farm'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-improve-low': {
        arranged:
            'R-3.9.1 Every space of the desert ruled, a seal and a good of each kind: a seat rules so many over most of a game.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-improve-farm').build()
            host.edit((state) => {
                giveSeal(state, seat)
                for (const good of Goods) {
                    giveGood(state, seat, good)
                }
                for (const id of [Desert1, Desert2, Desert3, Desert4, Desert5]) {
                    if (!state.spaces[id].ruler) {
                        placeMarker(state, seat, id)
                    }
                }
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-tile-gone-epoch-1': {
        arranged:
            "R-4.11.1 The region's first tile gone, as the progress die's removal does after a round like the one played here, and the seal.",
        build: async () => {
            const plans = seats(
                { goods: Plain, on: 'town', hand: ['influence', 'improve', 'tax', 'guild'] },
                plain,
                plain
            )
            const host = await atCards(plans)
            const seat = first(host)
            await influenceThenBack(host, seat)
            await forfeitRound(host)
            await finalise(host, plans)
            await othersForfeitUntil(host, seat)
            host.edit((state) => {
                giveSeal(state, seat)
                const region = townRegion(host)
                if (firstEpochRegions(state).includes(region)) {
                    removeTopTile(state, region)
                }
            })
            return { host, seat }
        }
    },
    'cards-tile-gone-epoch-3': {
        arranged:
            'R-4.11.2 Epoch III with the stacks as the die could leave them: playing there takes most of the game. And the seal.',
        build: async () => {
            const { host, seat } = await rulingTown('monk', [
                'influence',
                'improve',
                'tax',
                'guild'
            ])
            host.edit((state) => {
                giveSeal(state, seat)
                state.epoch = 'track.epoch.iii'
                const town = townRegion(host)
                const others = RegionIds.filter((region) => region !== town)
                const threes = others.slice(0, 2)
                showOnStacks(
                    state,
                    RegionIds.map((region) =>
                        region === town ? 4 : threes.includes(region) ? 3 : 2
                    )
                )
            })
            return { host, seat }
        }
    },
    'cards-tend-landscape': {
        arranged:
            'R-4.3.1 Two collected tiles, one an orchard: Improve takes one, but spends the card this scenario plays.',
        build: () => tendingTable(2)
    },
    'cards-tend-five-tiles': {
        arranged:
            'R-4.3.1 Five collected tiles, one an orchard: Improve takes one a card, and a seat may keep them all.',
        build: () => tendingTable(5)
    },
    'cards-tend-one-tile': {
        arranged:
            'R-4.3.1 One collected tile, an orchard: Improve takes one, but spends the card this scenario plays.',
        build: () => tendingTable(1)
    },
    'cards-improve-or-tend': {
        arranged:
            'R-3.9.1, R-3.9.3 Two collected tiles, a serf space and a ruled farm with an iron at once: Improve or Tend Landscape on one card.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-tend-landscape').build()
            host.edit((state) => {
                placeMarker(state, seat, emptySpace(state, 'farm'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-explore': {
        arranged: 'R-3.9.1 The feudum: building one takes a seal and a second pawn first.',
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, on: 'outpost', hand: ['influence', 'explore', 'tax', 'guild'] },
                    plain,
                    plain
                )
            )
            const seat = first(host)
            await influenceThenBack(host, seat)
            host.edit((state) => {
                buildFeudum(state, seat, emptySpace(state, 'town'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-explore-no-iron': {
        arranged:
            'R-3.10.2 No iron and no tile, so Shovels & Swords is not offered: the iron is spent elsewhere.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore').build()
            host.edit((state) => {
                const { goods } = state.getPlayerState(seat)
                state.supply.haversack.iron += goods.iron
                goods.iron = 0
            })
            return { host, seat }
        }
    },
    'cards-sulfur-explore': {
        arranged: 'R-3.3 As cards-explore-no-iron, with a sulfur in the pouch to play two cards.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-no-iron').build()
            host.edit((state) => {
                state.supply.haversack.sulfur -= 1
                state.getPlayerState(seat).pouch = 'sulfur'
            })
            return { host, seat }
        }
    },
    'cards-sulfur-explore-tiles': {
        arranged: 'R-3.3 As cards-explore-two-tiles, with a sulfur in the pouch to play two cards.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-two-tiles').build()
            host.edit((state) => {
                state.supply.haversack.sulfur -= 1
                state.getPlayerState(seat).pouch = 'sulfur'
            })
            return { host, seat }
        }
    },
    'cards-explore-six': {
        arranged:
            'R-3.10.1 Four outposts and a feudum ruled, so Explore draws six: a game rules them over several rounds.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-no-iron').build()
            host.edit((state) => {
                for (const spaceId of emptySpaces(state, 'outpost').slice(0, 3)) {
                    placeMarker(state, seat, spaceId)
                }
                state.recomputeRanks()
                assert(exploreDrawCount(state, seat) === 6, 'R-3.10.1 Explore draws six')
            })
            return { host, seat }
        }
    },
    'cards-explore-most': {
        arranged:
            'R-3.10.1 Every writ in the deck and outposts and feudums enough to draw them all: the most Explore can draw.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-no-iron').build()
            host.edit((state) => {
                for (const player of state.players) {
                    putWritsUnderInView(state, player.writs?.splice(0) ?? [])
                }
                assert(
                    writDeckCount(state) === RoyalWrits.length,
                    'R-1.4.3 Every writ is in the deck'
                )
                const ruler = state.getPlayerState(seat)
                ruler.influenceSupply += state.supply.influence[seat]
                state.supply.influence[seat] = 0
                while (exploreDrawCount(state, seat) < writDeckCount(state)) {
                    const [outpost] = emptySpaces(state, 'outpost')
                    if (outpost) {
                        placeMarker(state, seat, outpost)
                        continue
                    }
                    const [place] = [...emptySpaces(state, 'town'), ...emptySpaces(state, 'farm')]
                    const disc = FeudumDiscs.find(
                        ({ id }) =>
                            !Spaces.some((space) => state.spaces[space.id].location.discId === id)
                    )
                    assertExists(place, 'R-1.4 A town or farm is free')
                    assertExists(disc, 'R-1.2.4 A feudum disc is in supply')
                    buildFeudum(state, seat, place, disc.id, disc.guild)
                }
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-explore-two-tiles': {
        arranged:
            'R-4.4-H1 No iron but two collected tiles to bring one: a seat collects them over the game.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-no-iron').build()
            host.edit((state) => {
                const [one, another] = RegionIds.filter((id) => stackTop(state, id))
                assertExists(one, 'R-1.4 A stack shows a tile')
                assertExists(another, 'R-1.4 Another stack shows a tile')
                collectTopTile(state, seat, one)
                collectTopTile(state, seat, another)
            })
            return { host, seat }
        }
    },
    'cards-explore-five': {
        arranged:
            'R-3.10.1 Two more outposts ruled, so Explore draws five: a game rules them over several rounds.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-explore-no-iron').build()
            host.edit((state) => {
                placeMarker(state, seat, emptySpace(state, 'outpost'))
                placeMarker(state, seat, emptySpace(state, 'outpost'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-harvest-beads': {
        arranged:
            'R-3.11, R-4.10-H2 The two beads, and no sulfur in the haversack, so the turn passes once the favours land: a seat draws them at a guild board, a game away.',
        build: async () => {
            const { host, seat } = await rulingFarm('monk', [
                'influence',
                'harvest',
                'tax',
                'guild'
            ])
            host.edit((state) => {
                giveBead(state, seat)
                giveBead(state, seat)
                noSulfurLeft(state, seat)
            })
            return { host, seat }
        }
    },
    'cards-harvest-farmer': {
        arranged:
            'R-3.11.1 Two more farms ruled, for a total of 7 and two favours: a short game rules one.',
        build: async () => {
            const { host, seat } = await rulingFarm('farmer', [
                'influence',
                'harvest',
                'tax',
                'guild'
            ])
            host.edit((state) => {
                placeMarker(state, seat, emptySpace(state, 'farm'))
                placeMarker(state, seat, emptySpace(state, 'farm'))
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-harvest-bead': {
        arranged:
            'R-3.11 The Farmer and three farms, and a +2 bead, for a total of 9 and three favours: the bead is drawn at a guild board, a game away.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-harvest-farmer').build()
            host.edit((state) => giveBead(state, seat))
            return { host, seat }
        }
    },
    'cards-harvest-sulfur': {
        arranged:
            'R-3.11-H1, R-4.10.2 Three farms and a +2 bead but no Farmer, for three favours taken unseen, and sulfur alone left in the haversack: over most of a game.',
        build: async () => {
            const { host, seat } = await rulingFarm('merchant', [
                'influence',
                'harvest',
                'tax',
                'guild'
            ])
            host.edit((state) => {
                placeMarker(state, seat, emptySpace(state, 'farm'))
                placeMarker(state, seat, emptySpace(state, 'farm'))
                state.recomputeRanks()
                giveBead(state, seat)
                aloneLeft(state, seat, 'sulfur')
            })
            return { host, seat }
        }
    },
    'store-sulfur': {
        arranged: 'R-4.10.2 As cards-harvest-sulfur, its favours taken unseen.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-harvest-sulfur').build()
            const [{ spaceId }] = harvestOffers(hydrated(host.state), seat).farms
            await host.send(seat, {
                type: ActionType.Harvest,
                revealsInfo: true,
                spaceId,
                mode: 'favours'
            })
            return { host, seat }
        }
    },
    'cards-harvest-short': {
        arranged:
            'R-3.11-H2 The haversack holds 6 goods for a harvest of 7: one favour is left to take. Emptying it takes many harvests.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-harvest-farmer').build()
            host.edit((state) => shortHaversack(state, othersOf(state, seat)[0], 6))
            return { host, seat }
        }
    },
    'cards-harvest-none-left': {
        arranged:
            'R-3.11-H2 The haversack holds 5 goods for a harvest of 7: the farm takes them all and no favour is left.',
        build: async () => {
            const { host, seat } = await fixtureNamed('cards-harvest-farmer').build()
            host.edit((state) => shortHaversack(state, othersOf(state, seat)[0], 5))
            return { host, seat }
        }
    },
    'cards-tax-knight': {
        arranged:
            'R-3.12.1 Two more towns ruled, for +4s: a short game holds one pawn on one town.',
        build: async () => {
            const { host, seat } = await rulingTown('knight', [
                'influence',
                'tax',
                'guild',
                'harvest'
            ])
            host.edit((state) => {
                ruleTown(state, seat)
                ruleTown(state, seat)
            })
            return { host, seat }
        }
    },
    'cards-tax-plain': {
        arranged:
            'R-3.12.1 Two more towns ruled, for +4s, and no Knight on the board, so nothing is asked: a short game holds one pawn on one town.',
        build: async () => {
            const { host, seat } = await rulingTown('merchant', [
                'influence',
                'tax',
                'guild',
                'harvest'
            ])
            host.edit((state) => {
                ruleTown(state, seat)
                ruleTown(state, seat)
            })
            return { host, seat }
        }
    },
    'cards-tax-knight-six-places': {
        arranged:
            "R-3.12.1 Every town on the map ruled, and a farm improved to the Knight's feudum and ruled, for six places on the Tax's scroll: a short game holds one pawn on one town.",
        build: async () => {
            const { host, seat } = await rulingTown('knight', [
                'influence',
                'tax',
                'guild',
                'harvest'
            ])
            host.edit((state) => {
                for (const _ of [1, 2, 3, 4]) {
                    ruleTown(state, seat)
                }
                const farm = emptySpace(state, 'farm')
                replaceLocationDisc(state, farm, 'disc.feudum.knight-1', 'feudum', 'knight')
                placeMarker(state, seat, farm)
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-tax-knight-low': {
        arranged:
            "R-3.12.1 Every town on the map ruled, for five places on the Tax's scroll, and the Knight moved to the lowest space of the map: a short game holds one pawn on one town.",
        build: async () => {
            const { host, seat } = await rulingTown('knight', [
                'influence',
                'tax',
                'guild',
                'harvest'
            ])
            host.edit((state) => {
                for (const _ of [1, 2, 3, 4]) {
                    ruleTown(state, seat)
                }
                state.getPlayerState(seat).pawns[0].spaceId = Desert2
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-tax-eight': {
        arranged:
            "R-3.12.1 Every town on the map ruled, and two farms improved to the Knight's feudums and ruled, for 8 shillings, with a marker more than a seat starts with: a short game holds one pawn on one town.",
        build: async () => {
            const { host, seat } = await rulingTown('knight', [
                'influence',
                'tax',
                'guild',
                'harvest'
            ])
            host.edit((state) => {
                takeInfluenceMarkers(state, seat, 1)
                for (const _ of [1, 2, 3, 4]) {
                    ruleTown(state, seat)
                }
                for (const disc of ['disc.feudum.knight-1', 'disc.feudum.knight-2'] as const) {
                    const farm = emptySpace(state, 'farm')
                    replaceLocationDisc(state, farm, disc, 'feudum', 'knight')
                    placeMarker(state, seat, farm)
                }
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'cards-repeat': {
        arranged:
            'R-3.3 A second saltpeter, for Déjà Vu after the pouch took the first, and an outpost ruled, so five cards can all be played before Repeat.',
        build: repeatRound
    },
    'cards-defend': {
        build: async () => {
            const host = await atCards(
                seats({ goods: Plain, hand: ['defend', 'tax', 'guild', 'harvest'] }, plain, plain)
            )
            return { host, seat: first(host) }
        }
    },
    'repeat-forfeited-move': {
        build: async () => {
            const host = await atCards(
                seats({ goods: Plain, hand: ['move', 'repeat', 'tax', 'guild'] }, plain, plain)
            )
            const seat = first(host)
            await host.send(seat, { type: ActionType.ForfeitCard, kind: 'move' })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'repeat-nothing': {
        build: async () => {
            const host = await atCards(
                seats({ goods: Plain, hand: ['defend', 'repeat', 'tax', 'guild'] }, plain, plain)
            )
            const seat = first(host)
            await host.send(seat, { type: ActionType.PlayDefend })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'repeat-deja-vu-migrate': {
        build: async () => {
            const host = await atCards(
                seats(
                    {
                        goods: ['saltpeter', 'food', 'iron'],
                        hand: ['migrate', 'repeat', 'tax', 'guild']
                    },
                    plain,
                    plain
                )
            )
            const seat = first(host)
            await host.send(seat, { type: ActionType.ForfeitCard, kind: 'migrate' })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'repeat-deja-vu-short': {
        arranged:
            'R-4.3-H3 A wild tile and an outpost ruled, with no saltpeter: the tile is a round of Explores away.',
        build: async () => {
            const host = await atCards(
                seats({ goods: Plain, hand: ['explore', 'repeat', 'tax', 'guild'] }, plain, plain)
            )
            const seat = first(host)
            host.edit((state) => {
                ruleOutpost(state, seat)
                giveTile(state, seat)
            })
            await host.send(seat, { type: ActionType.ForfeitCard, kind: 'explore' })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'repeat-deja-vu-dealt': {
        arranged: 'As cards-repeat, then Explore replayed by Déjà Vu: the writs wait on the keep.',
        build: async () => {
            const { host, seat } = await repeatRound()
            await host.send(seat, {
                type: ActionType.Explore,
                asRepeat: 'deja-vu',
                revealsInfo: true
            })
            return { host, seat }
        }
    },
    'move-trail': {
        arranged:
            'R-3.7.1 A second pawn, a monster and a ship: the Knight and Alchemist Guilds give them, over rounds this table has no need of.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'farmer', Forest1)
                giveMonster(state, seat, 'behemoth', Mountain1)
                giveVessel(state, seat, 'ship')
            })
    },
    'move-trail-writ': {
        arranged:
            'R-4.4-H5 As the trail, another seat holding a writ it may discard at any time: a draw gives it, by chance.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'farmer', Forest1)
                giveVessel(state, seat, 'ship')
                holdWrit(state, othersOf(state, seat)[0], 'writ.mandate.5')
            })
    },
    'move-reach-two': {
        arranged:
            'R-3.7.1 A second pawn stranded at sea gives the farmer two steps: walking there takes rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'farmer', Sea3)
                goodsOnly(state, Desert1)
            })
    },
    'move-reach-three': {
        arranged:
            'R-3.7.1 Two pawns stranded at sea give the farmer three steps: walking there takes rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'farmer', Sea3)
                addPawn(state, seat, 'farmer', Sea3)
                goodsOnly(state, Desert1)
            })
    },
    'move-two-monks': {
        arranged:
            'R-3.7.3 Two monks and a farmer on the board: a second and third pawn come from the guilds, over rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'monk', Desert4)
                addPawn(state, seat, 'monk', Forest2)
                goodsOnly(state, Desert1)
                goodsOnly(state, Forest1)
                goodsOnly(state, Forest3, 'wood')
            })
    },
    'move-pilfers': {
        arranged:
            'R-3.7.4 Three goods on the space the farmer walks to: goods gather there over rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state) => {
                goodsOnly(state, Desert1, 'iron', 'wood', 'food')
            })
    },
    'move-pilfers-four': {
        arranged:
            'R-3.7.4 Four goods on the space the farmer walks to: goods gather there over rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state) => {
                goodsOnly(state, Desert1, 'saltpeter', 'iron', 'wood', 'food')
            })
    },
    'move-pilfers-six': {
        arranged:
            "R-3.7.4 All five goods and another seat's landscape on the space the farmer walks to: more than any one round leaves on a space.",
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                const [serf, ruler] = othersOf(state, seat)
                goodsOnly(state, Desert1, ...Goods)
                serfOn(state, Desert1, ruler, serf)
                landscapeOn(state, Desert1, 'archery-butt')
            })
    },
    'move-sulfur-pilfer': {
        arranged:
            'R-3.7.4, R-4.10.2 A lone sulfur on the space the farmer walks to, with room in the barrel.',
        build: () =>
            moverArranged('farmer', Desert3, (state) => {
                goodsOnly(state, Desert1, 'sulfur')
            })
    },
    'move-sulfur-among': {
        arranged:
            'R-3.7.4, R-4.10.2 A sulfur between two other goods on the space the farmer walks to, with room in the barrel: goods gather there over rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state) => {
                goodsOnly(state, Desert1, 'saltpeter', 'sulfur', 'iron')
            })
    },
    'move-way-popup': {
        arranged:
            'R-4.2 A flying machine, and a pawn where a road and a machine both reach: the Alchemist Guild sells the one, and walking there takes rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                addPawn(state, seat, 'farmer', Mountain1)
                giveVessel(state, seat, 'flying-machine')
            })
    },
    'move-ferry': {
        arranged:
            "R-4.2.3 The Alchemist's vessels sold out, which the ferries wait on: buying both takes two guild actions and the shillings for them.",
        build: () => moverArranged('farmer', Desert4, sellOut)
    },
    'move-vessel-for-sale': {
        build: async () => {
            const host = await atCards(seats(mover('farmer', Desert4), plain, plain))
            return { host, seat: first(host) }
        }
    },
    'move-port': {
        arranged:
            'R-4.2.2 A ship in supply at a port: the Alchemist Guild sells it, and the pawn has to walk to the port first.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                state.getPlayerState(seat).pawns[0].spaceId = Desert1
                giveVessel(state, seat, 'ship')
            })
    },
    'move-port-abandoned': {
        arranged:
            'R-4.2.2 As at the port, with a submersible abandoned there: a rider has to leave it behind in an earlier Move.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                state.getPlayerState(seat).pawns[0].spaceId = Desert1
                giveVessel(state, seat, 'ship')
                abandonVessel(state, Desert1, 'submersible')
            })
    },
    'move-board-or-place': {
        arranged:
            'R-4.2.2 A ship in supply and another abandoned at the port: the Alchemist Guild sells the one, and a rider leaves the other there in an earlier Move.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                state.getPlayerState(seat).pawns[0].spaceId = Desert1
                giveVessel(state, seat, 'ship')
                abandonVessel(state, Desert1, 'ship')
            })
    },
    'move-ways-crowded': {
        arranged:
            'R-4.2.2 Every vessel kind at hand and vessels left on the spaces around the port, a second pawn riding a ship beside it: the Alchemist Guild sells them over rounds.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                state.getPlayerState(seat).pawns[0].spaceId = Desert1
                giveVessel(state, seat, 'ship')
                giveVessel(state, seat, 'flying-machine')
                abandonVessel(state, Desert1, 'submersible')
                abandonVessel(state, Desert2, 'submersible')
                abandonVessel(state, Sea3, 'ship')
                abandonVessel(state, Badlands3, 'flying-machine')
                addPawn(state, seat, 'farmer', Desert2)
                const rider = state
                    .getPlayerState(seat)
                    .pawns.find(({ spaceId }) => spaceId === Desert2)
                if (rider) {
                    rider.vessel = 'ship'
                    state.supply.vessels.ship -= 1
                }
            })
    },
    'move-monster-route': {
        arranged:
            'R-4.2.4 The seat controls the sea serpent at sea: Tame the Beast gives it, over rounds this table has no need of.',
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                giveMonster(state, seat, 'sea-serpent', Sea3)
            })
    },
    'move-pinned': {
        arranged:
            "R-4.2.4 An opponent's monster on the pawn's space: it comes by Tame the Beast and its own Move.",
        build: () =>
            moverArranged('farmer', Forest3, (state, seat) => {
                addPawn(state, seat, 'farmer', Desert3)
                addPawn(state, seat, 'farmer', Forest1)
                giveMonster(state, othersOf(state, seat)[0], 'behemoth', Forest3)
            })
    },
    'move-none': {
        arranged:
            "R-4.2.4 The seat's one pawn on the map under an opponent's monster: it comes by Tame the Beast and its own Move.",
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                giveMonster(state, othersOf(state, seat)[0], 'behemoth', Desert3)
            })
    },
    'move-none-off-map': {
        arranged:
            "R-4.8 The seat's one pawn went to an opponent's Conquer: none of its own stands on the map.",
        build: () =>
            moverArranged('farmer', Desert3, (state, seat) => {
                const [pawn] = state.getPlayerState(seat).pawns
                pawn.spaceId = undefined
                pawn.character = undefined
            })
    },
    'move-godspeed': {
        arranged:
            "R-3.7.3, R-3.7.4 Three pawns, a farm the seat rules and an opponent's landscape: three of a game's slowest things to bring together on one table.",
        build: () => moverArranged('monk', Desert4, godspeedTable)
    },
    'move-godspeed-sulfur': {
        arranged:
            'R-3.7.3, R-3.7.4, R-4.10.2 The Godspeed table, with a sulfur between two other goods on the space Godspeed reaches: goods gather there over rounds.',
        build: () =>
            moverArranged('monk', Desert4, (state, seat) => {
                godspeedTable(state, seat)
                goodsOnly(state, Forest3, 'saltpeter', 'sulfur', 'iron')
            })
    },
    'move-last-step-monk': {
        build: async () => {
            const host = await atCards(seats(mover('monk', Forest2), plain, plain))
            return { host, seat: first(host) }
        }
    },
    'move-last-step-farmer': {
        build: async () => {
            const host = await atCards(seats(mover('farmer', Forest2), plain, plain))
            return { host, seat: first(host) }
        }
    },
    'voyage-repeat': {
        build: async () => {
            const host = await atCards(VoyagePlans)
            const seat = first(host)
            await movedOnce(host, seat)
            return { host, seat }
        }
    },
    'voyage-advance': {
        build: async () => {
            const host = await atCards(VoyagePlans)
            const seat = first(host)
            await movedOnce(host, seat)
            await host.send(seat, {
                type: ActionType.Move,
                asRepeat: 'repeat',
                steps: [
                    {
                        piece: { kind: 'pawn', playerId: seat, n: 1 },
                        to: Forest2,
                        medium: 'road'
                    }
                ]
            })
            await host.send(seat, { type: ActionType.PlaceDisc, place: true })
            await forfeitRound(host)
            await finalise(host, VoyagePlans)
            await movedOnce(host, seat)
            return { host, seat }
        }
    },
    'conquer-asks': {
        build: async () => {
            const { host, attacker } = await threeAgainstOne(
                combatSeats(HoldsDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
            )
            await othersForfeitUntil(host, attacker)
            return { host, seat: attacker }
        }
    },
    'conquer-asks-armed': {
        arranged:
            "R-4.4 Mandate 3 in the attacker's hand, as for conquer-commit, before the Conquer is played.",
        build: async () => {
            const { host, attacker } = await threeAgainstOne(
                combatSeats(HoldsDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
            )
            await othersForfeitUntil(host, attacker)
            host.edit((state) => holdWrit(state, attacker, 'writ.mandate.3'))
            return { host, seat: attacker }
        }
    },
    'conquer-then-dawn': {
        arranged:
            'R-4.11 The attacker’s Conquer and one card more are the round’s last, with the stacks one roll from epoch II: over most of a game.',
        build: async () => {
            const { host, attacker } = await threeAgainstOne(
                combatSeats(HoldsDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
            )
            await othersForfeitUntil(host, attacker)
            host.edit((state) => {
                for (const player of state.players) {
                    const keeps = (kind: ActionCardKind) =>
                        player.playerId === attacker && (kind === 'conquer' || kind === 'tax')
                    const hand = player.requireHand()
                    for (const kind of hand.filter((one) => !keeps(one))) {
                        player.played.push({ kind, use: 'forfeited' })
                    }
                    player.hand = hand.filter(keeps)
                    player.handCount = player.hand.length
                }
                showOnStacks(state, DesertLast)
                state.recomputeRanks()
            })
            return { host, seat: attacker }
        }
    },
    'conquer-asked-defend': {
        build: () => askedDefender(HoldsDefend)
    },
    'conquer-asked-no-defend': {
        build: () => askedDefender(NoDefend)
    },
    'conquer-asked-defend-nothing-to-add': {
        build: () => askedDefender(HoldsDefend, ['wood', 'food', 'sulfur'])
    },
    'conquer-no-ask': {
        build: async () => {
            const { host, attacker } = await defendPlayed()
            return { host, seat: attacker }
        }
    },
    'conquer-commit': {
        arranged:
            "R-4.4 Mandate 3 in the attacker's hand: writs come from Explore, off a deck the seed orders, and this one is not near its top.",
        build: async () => {
            const { host, attacker, defender } = await askedDefender(HoldsDefend)
            await host.send(defender, {
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                flipDefend: true
            })
            host.edit((state) => holdWrit(state, attacker, 'writ.mandate.3'))
            return { host, seat: attacker }
        }
    },
    'conquer-service-ask': {
        arranged:
            "R-4.4 Mandate 3 in the attacker's hand, as for conquer-commit; the attacker then wins with saltpeter and the sword, and is asked for its service disc.",
        build: async () => {
            const { host, attacker, defender } = await askedDefender(HoldsDefend)
            await host.send(defender, {
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                flipDefend: true
            })
            host.edit((state) => holdWrit(state, attacker, 'writ.mandate.3'))
            await host.send(attacker, {
                type: ActionType.CommitAttack,
                saltpeter: 1,
                weapons: [{ writId: 'writ.mandate.3', alternative: 'writ.mandate.3.alt.1' }],
                revealsInfo: true
            })
            return { host, seat: attacker }
        }
    },
    'conquer-feudum': {
        arranged:
            'R-3.9 The feudum where the markers stand: building one takes an Improve with seals and a tile, and this table only needs it fallen.',
        build: async () => {
            const plans = combatSeats(
                ['influence', 'tax', 'guild', 'harvest'],
                ['influence', 'migrate', 'conquer', 'tax'],
                ChargeGoods
            )
            const host = await atCards(plans)
            const defender = first(host)
            const attacker = second(host)
            await host.send(defender, { type: ActionType.Influence })
            await host.send(attacker, { type: ActionType.Influence })
            await migrateToForest2(host, attacker, 2, 'knight')
            await forfeitRound(host)
            await finalise(host, plans)
            await migrateToForest2(host, attacker, 3, 'alchemist')
            await othersForfeitUntil(host, attacker)
            host.edit((state) => {
                replaceLocationDisc(state, Forest2, 'disc.feudum.knight-1', 'feudum', 'knight')
                state.recomputeRanks()
            })
            return { host, seat: attacker }
        }
    },
    'conquer-low': {
        arranged:
            "R-3.13 Two seats' knights side by side on three of the lowest spaces of the map: walking them there takes rounds.",
        build: async () => {
            const host = await atCards(
                combatSeats(NoDefend, ['migrate', 'conquer', 'tax', 'guild'], ChargeGoods)
            )
            const seats = [first(host), second(host)]
            await othersForfeitUntil(host, seats[1])
            host.edit((state) => {
                for (const seat of seats) {
                    state.getPlayerState(seat).pawns[0].spaceId = Desert2
                    addPawn(state, seat, 'knight', Desert3)
                    addPawn(state, seat, 'knight', Desert5)
                }
                state.recomputeRanks()
            })
            return { host, seat: seats[1] }
        }
    },
    'conquer-monster': {
        arranged:
            "R-4.8.1 The defender's behemoth beside its knight: a monster is won by a draw and walked in, and this table needs only the fight.",
        build: () => behemothBesideKnight()
    },
    'conquer-monster-charge': {
        arranged:
            'R-4.8.1, R-4.8.2 As conquer-monster, the attacking knight with two saltpeter more, enough to win: goods come in over rounds.',
        build: () => behemothBesideKnight(['saltpeter', 'saltpeter'])
    },
    'conquer-broken': {
        arranged:
            "R-4.8.2 The defender's two more knights, and an attacker with nothing to add: no saltpeter, tile or writ to bring one. Walking knights in takes rounds this table has no need of.",
        build: async () => {
            const { host, attacker, defender } = await threeAgainstOne(
                combatSeats(
                    NoDefend,
                    ['migrate', 'conquer', 'tax', 'guild'],
                    ['wood', 'food', 'sulfur']
                )
            )
            await othersForfeitUntil(host, attacker)
            host.edit((state) => {
                addPawn(state, defender, 'knight', Forest2)
                addPawn(state, defender, 'knight', Forest2)
                state.recomputeRanks()
            })
            return { host, seat: attacker }
        }
    },
    'conquer-commit-writs': {
        arranged:
            "R-4.4 Mandates 1 and 3 in the attacker's hand, wood and a second saltpeter beside its iron: writs come from Explore, off a deck the seed orders, and these are not near its top.",
        build: async () => {
            const { host, attacker, defender } = await askedDefender(HoldsDefend)
            await host.send(defender, {
                type: ActionType.AnswerAttack,
                revealsInfo: true,
                flipDefend: false
            })
            host.edit((state) => {
                holdWrit(state, attacker, 'writ.mandate.1')
                holdWrit(state, attacker, 'writ.mandate.3')
                giveGood(state, attacker, 'wood')
                giveGood(state, attacker, 'saltpeter')
            })
            return { host, seat: attacker }
        }
    },
    'conquer-commit-short': {
        arranged:
            'R-4.4-H1 As conquer-commit-writs, its goods all gone and two region tiles held: every extra is short, over the rounds of most of a game.',
        build: async () => {
            const { host, seat } = await fixtureNamed('conquer-commit-writs').build()
            host.edit((state) => {
                returnGoods(state, seat)
                giveTile(state, seat)
                giveTile(state, seat)
            })
            return { host, seat }
        }
    },
    'conquer-commit-short-three-tiles': {
        arranged: 'R-4.4-H1 As conquer-commit-short, the seat holding a third region tile.',
        build: async () => {
            const { host, seat } = await fixtureNamed('conquer-commit-short').build()
            host.edit((state) => giveTile(state, seat))
            return { host, seat }
        }
    },
    'conquer-commit-short-thirteen-tiles': {
        arranged:
            'R-4.4-H1 As conquer-commit-short, the seat holding thirteen region tiles, hoarded over a whole game.',
        build: async () => {
            const { host, seat } = await fixtureNamed('conquer-commit-short').build()
            host.edit((state) => {
                for (let more = 2; more < 13; more += 1) {
                    giveTile(state, seat)
                }
            })
            return { host, seat }
        }
    },
    'starve-asks': {
        build: async () => {
            const { host, noble } = await starvingTable()
            return { host, seat: noble }
        }
    },
    'starve-low': {
        arranged:
            "R-3.13.2 The Noble and the serf on the lowest space of the map: this table's Noble starts inland, and walking there takes rounds.",
        build: async () => {
            const { host, noble, served } = await starvingTable()
            host.edit((state) => {
                state.getPlayerState(noble).pawns[0].spaceId = Desert2
                showAt(state, Desert2, 'outpost')
                serfOn(state, Desert2, noble, served)
                state.recomputeRanks()
            })
            return { host, seat: noble }
        }
    },
    'starve-asked-defend': {
        build: async () => {
            const { host, served } = await starveAsked()
            return { host, seat: served }
        }
    },
    'starve-asked-no-defend': {
        build: async () => {
            const { host, served } = await starveAsked(StarveNoDefendPlans)
            return { host, seat: served }
        }
    },
    'starve-asked-short': {
        arranged:
            "R-3.14-H3 The serf's owner has eaten its food and holds two region tiles: collecting two landscapes before a starve takes rounds this table has no need of.",
        build: async () => {
            const { host, served } = await starvingTable()
            host.edit((state) => {
                holdFood(state, served, 0)
                giveTile(state, served)
                giveTile(state, served)
            })
            const noble = first(host)
            await host.send(noble, {
                type: ActionType.StarveThePeople,
                spaceId: Forest2,
                targetPlayerId: served,
                role: 'serf',
                revealsInfo: true
            })
            return { host, seat: served }
        }
    },
    'starve-reclaim': {
        build: async () => {
            const { host, served } = await immunityAnswered()
            await othersForfeitUntil(host, served)
            return { host, seat: served }
        }
    },
    'starve-sealed': {
        arranged:
            'R-3.13.2 A second Noble beside a second serf, so the sealed marker has one to be told from: walking both there and playing Influence again takes rounds this table has no need of.',
        build: async () => {
            const { host, noble, served } = await immunityAnswered()
            await forfeitRound(host)
            await finalise(host, StarvePlans)
            await othersForfeitUntil(host, noble)
            host.edit((state) => {
                addPawn(state, noble, 'noble', Forest3)
                serfOn(state, Forest3, noble, served)
                state.recomputeRanks()
            })
            return { host, seat: noble }
        }
    },
    'guild-pick': {
        build: () => atGuild(seats(guildSeat('merchant'), plain, plain))
    },
    'guild-pick-full-barrel': {
        arranged:
            "R-4.10.2 The seat's barrel holds its three sulfur, so a sulfur bought has nowhere to go but the supply.",
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
            host.edit((state) => {
                fillBarrel(state, seat, WineBarrelCapacity - state.getPlayerState(seat).barrel)
            })
            return { host, seat }
        }
    },
    'guild-merchant-trade-members': {
        build: async () => {
            const host = await atCards(
                seats(guildSeat('merchant'), guildSeat('merchant'), guildSeat('monk'))
            )
            const [, , seat] = host.order
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'guild-noble-trade': {
        arranged:
            'R-4.6-H1 Seals on three scroll spaces, so a Noble trade buys the two it may of three.',
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
            host.edit((state) => {
                setScrolls(state, [
                    'guild.noble.scroll.r1c1',
                    'guild.noble.scroll.r1c2',
                    'guild.noble.scroll.r1c3'
                ])
            })
            return { host, seat }
        }
    },
    'guild-pick-no-seals': {
        arranged: 'R-4.6-H1 No seal on the scrolls, so the Noble has nothing to sell.',
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
            host.edit((state) => {
                setScrolls(state, [])
            })
            return { host, seat }
        }
    },
    'guild-pick-west': {
        arranged:
            'R-3.16.2 The East guilds marked used this round, so the Guild card lights the West guilds alone.',
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('merchant'), plain, plain))
            host.edit((state) => {
                state.getPlayerState(seat).guildsUsed = ['knight', 'noble', 'monk']
            })
            return { host, seat }
        }
    },
    'guild-pick-repeat': {
        build: async () => {
            const host = await atCards(
                seats(
                    guildSeat('merchant', { hand: ['guild', 'repeat', 'tax', 'harvest'] }),
                    plain,
                    plain
                )
            )
            const seat = first(host)
            await guildAction(host, seat, 'alchemist', 'trade', { vesselType: 'flying-machine' })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'guild-merchant-pull': {
        arranged:
            "R-4.6.4 Two iron and a wood in the barn, and the market's iron and wood bins emptied to their first spaces: only Farmer trades fill the barn, and the market empties three goods to a trade.",
        build: async () => {
            const { host, seat } = await journeymanAtGuild('merchant')
            host.edit((state) => {
                setBarn(state, { iron: 2, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
            })
            return { host, seat }
        }
    },
    'guild-below-threshold': {
        arranged:
            'R-4.6.4 A barn holding one iron: a pull moves every good that fits, and the opening barn holds a good whose market bin a pull of three completes.',
        build: async () => {
            const { host, seat } = await marketTwoShort()
            host.edit((state) => setBarn(state, { iron: 1 }))
            return { host, seat }
        }
    },
    'guild-alchemist-trade': {
        build: () => atGuild(seats(guildSeat('merchant'), guildSeat('alchemist'), plain))
    },
    'guild-alchemist-push': {
        build: () => atGuild(seats(guildSeat('alchemist'), plain, plain))
    },
    'guild-knight-trade': {
        arranged:
            "R-4.6.3, R-4.2.4 Four markers in the seat's Knight row, and pawns on three spaces for the behemoth to choose from: krud barrels fill a row from two to three to six, only pulls and pushes of single markers bring one back to four, and Migrates spread pawns over rounds.",
        build: knightTradeTable
    },
    /** R-4.6.3, R-4.2.4 */
    'guild-knight-trade-watched': {
        arranged: "R-4.6.3, R-4.2.4 As the Knight trade's table.",
        build: async () => {
            const { host } = await knightTradeTable()
            return { host, seat: second(host) }
        }
    },
    /** R-4.6.3 */
    'guild-merchant-trade-watched': {
        build: async () => {
            const { host } = await atGuild(seats(guildSeat('merchant'), plain, plain))
            return { host, seat: second(host) }
        }
    },
    'guild-merchant-trade-watched-writ': {
        arranged:
            "R-4.4 Mandate 3 in the watching seat's hand: writs come from Explore, off a deck the seed orders, and this one is not near its top.",
        build: async () => {
            const { host, seat } = await fixtureNamed('guild-merchant-trade-watched').build()
            host.edit((state) => holdWrit(state, seat, 'writ.mandate.3'))
            return { host, seat }
        }
    },
    'guild-noble-pull': {
        build: () => journeymanAtGuild('noble')
    },
    'guild-farmer-push': {
        arranged:
            "R-4.6.5 Two iron and a wood in the barn, the market's iron and wood bins with room, 9 shillings, so other guilds light beside it, and 2 in the purse: only Farmer trades fill the barn, trades empty the market's bins, and payments bring the shillings.",
        build: async () => {
            const host = await atCards(seats(guildSeat('farmer'), plain, plain))
            const seat = first(host)
            host.edit((state) => {
                setBarn(state, { iron: 2, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
                setShillings(state, seat, 9)
                state.supply.shillings -= 2
                state.guilds.farmer.purse = 2
            })
            return { host, seat }
        }
    },
    'guild-farmer-push-even': {
        arranged:
            "R-4.6.5 Three iron and a wood in the barn, the market's iron and wood bins with room, and 9 shillings, so other guilds light beside it: only Farmer trades fill the barn, trades empty the market's bins, and bring the shillings.",
        build: async () => {
            const host = await atCards(seats(guildSeat('farmer'), plain, plain))
            const seat = first(host)
            host.edit((state) => {
                setBarn(state, { iron: 3, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
                setShillings(state, seat, 9)
            })
            return { host, seat }
        }
    },
    'guild-farmer-push-even-alone': {
        arranged:
            "R-4.6.5 Three iron and a wood in the barn, the market's iron and wood bins with room, and every other guild marked used this round, so the Farmer opens alone: only Farmer trades fill the barn, and trades empty the market's bins.",
        build: async () => {
            const host = await atCards(seats(guildSeat('farmer'), plain, plain))
            const seat = first(host)
            host.edit((state) => {
                setBarn(state, { iron: 3, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
                state.getPlayerState(seat).guildsUsed = GuildIds.filter((id) => id !== 'farmer')
            })
            return { host, seat }
        }
    },
    /** R-4.6.5 The scrolls as set up, two spaces empty. */
    'guild-knight-push': {
        build: () => atGuild(seats(guildSeat('knight'), plain, plain))
    },
    'guild-knight-push-lines': {
        arranged:
            'R-4.6.5 Seals on three scroll spaces of the first two rows, the third row empty: Noble trades take seals off the scrolls, and Knight pushes and Noble pulls put them back.',
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('knight'), plain, plain))
            host.edit((state) => {
                setScrolls(state, [
                    'guild.noble.scroll.r1c1',
                    'guild.noble.scroll.r1c3',
                    'guild.noble.scroll.r2c2'
                ])
            })
            return { host, seat }
        }
    },
    'guild-knight-pull': {
        arranged:
            "R-4.6.4 Three of each good in the Alchemist's carts: Merchant pushes and Alchemist pulls fill them.",
        build: async () => {
            const { host, seat } = await journeymanAtGuild('knight')
            host.edit((state) => {
                setCarts(state, { wood: 3, iron: 3, food: 3, sulfur: 3, saltpeter: 3 })
            })
            return { host, seat }
        }
    },
    /** R-4.6.4 The scrolls as set up. */
    'guild-monk-pull': {
        build: () => journeymanAtGuild('monk')
    },
    /** R-4.6.4 The rosary as set up. */
    'guild-farmer-pull': {
        build: () => journeymanAtGuild('farmer')
    },
    'guild-monk-push': {
        arranged:
            'R-4.6.5 Two shillings in the coffer, the rosary as set up and the chickens empty: payments to the Monk fill the coffer.',
        build: async () => {
            const { host, seat } = await atGuild(seats(guildSeat('monk'), plain, plain))
            host.edit((state) => {
                state.supply.shillings -= 2
                state.guilds.monk.coffer = 2
            })
            return { host, seat }
        }
    },
    /** R-4.6.4 */
    'guild-alchemist-pull': {
        build: () => journeymanAtGuild('alchemist')
    },
    'guild-monk-trade': {
        build: () => atGuild(seats(guildSeat('farmer'), plain, plain))
    },
    /** R-4.6.3 Two markers in its Knight row: too few to tame either monster. */
    'guild-knight-trade-untamed': {
        build: () => atGuild(seats(guildSeat('farmer'), plain, plain))
    },
    'guild-knight-tame-one': {
        arranged:
            "R-4.6.3, R-4.6-H10 Four markers in the seat's Knight row and its one pawn on a forest: the behemoth reaches it and the sea serpent does not, as a first round's table stands.",
        build: knightTameOne
    },
    'guild-farmer-trade': {
        arranged:
            'R-4.6.3 The seat rules two farms with goods: Harvests fill farms over rounds, and a seat may rule several.',
        build: () => farmerTradeTable(2)
    },
    'guild-farmer-trade-lone': {
        arranged: 'R-4.6.3 The seat rules one farm with goods, as after its first Harvest.',
        build: () => farmerTradeTable(1)
    },
    'guild-farmer-trade-low': {
        arranged:
            'R-4.6.3 The seat rules the lowest farms of the map, three goods on each: Harvests fill farms over rounds.',
        build: async () => {
            const { host, seat } = await farmerTradeTable(1)
            host.edit((state) => {
                for (const id of [Desert2, Desert3, Desert5]) {
                    showAt(state, id, 'farm')
                    ruleFarm(state, seat, id, { iron: 2, wood: 1, food: 1 })
                }
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'guild-farmer-trade-short': {
        arranged:
            "R-4.6.3, R-1.1-H2 As the two farms' table, the haversack down to one food, the rest held by another seat, as a long game's feeding leaves it.",
        build: () => farmerTradeTable(2, { food: 1 })
    },
    /** R-3.16.1 */
    'guild-farmer-trade-push': {
        arranged:
            "R-4.6.3, R-4.6.5 As the two farms' table, for the Farmer master, with two iron and a wood in the barn and room in the market's bins, as trades leave them.",
        build: async () => {
            const { host, seat } = await farmerTradeTable(2, { rank: 'farmer' })
            host.edit((state) => {
                setBarn(state, { iron: 2, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
            })
            return { host, seat }
        }
    },
    /** R-3.15, R-4.6.3 */
    'guild-trade-repeat': {
        build: async () => {
            const host = await atCards(
                seats(
                    guildSeat('farmer', { hand: ['guild', 'repeat', 'tax', 'harvest'] }),
                    plain,
                    plain
                )
            )
            const seat = first(host)
            await guildAction(host, seat, 'knight', 'trade')
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'guild-feast': {
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, character: 'merchant', space: Desert3 },
                    guildSeat('knight', {
                        goods: ['sulfur', 'iron', 'food'],
                        sulfurToBarrel: true,
                        space: Desert3
                    }),
                    plain
                )
            )
            const seat = second(host)
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    /** R-3.16.3, R-4.3-H3 A tile can bring its sulfur. */
    'guild-feast-short': {
        arranged: FeastShortArranged,
        build: () => feastShort()
    },
    'guild-feast-short-alone': {
        arranged:
            "R-3.16.2 As guild-feast-short, the seat's shillings spent and its own guild used this round: it can only feast.",
        build: async () => {
            const { host, seat } = await feastShort()
            host.edit((state) => onlyFeasts(state, seat))
            return { host, seat }
        }
    },
    'guild-feast-short-far-spaces': {
        arranged: 'R-4.3-H3 As guild-feast-far-spaces, the barrel empty and one region tile held.',
        build: async () => {
            const { host, seat } = await feastsOnTwoSpaces(Mountain1)
            host.edit((state) => emptyBarrel(state, seat, 1))
            return { host, seat }
        }
    },
    'guild-feast-short-far-spaces-alone': {
        arranged:
            "R-3.16.2, R-4.3-H3 As guild-feast-far-spaces, the barrel empty, five region tiles held, the seat's shillings spent and its own guild used this round: it can only feast.",
        build: async () => {
            const { host, seat } = await feastsOnTwoSpaces(Mountain1)
            host.edit((state) => {
                emptyBarrel(state, seat, 5)
                onlyFeasts(state, seat)
            })
            return { host, seat }
        }
    },
    /** R-3.16.3 */
    'guild-feast-farmer-push': {
        arranged:
            "R-4.6.5 Two iron and a wood in the barn, the market's iron and wood bins with room, and 2 in the purse: only Farmer trades fill the barn, trades empty the market's bins, and payments bring the shillings.",
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, character: 'farmer', space: Desert3 },
                    guildSeat('knight', {
                        goods: ['sulfur', 'iron', 'food'],
                        sulfurToBarrel: true,
                        space: Desert3
                    }),
                    plain
                )
            )
            host.edit((state) => {
                setBarn(state, { iron: 2, wood: 1 })
                setMarket(state, { saltpeter: 3, sulfur: 3, iron: 1, wood: 3, food: 3 })
                state.supply.shillings -= 2
                state.guilds.farmer.purse = 2
            })
            const seat = second(host)
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    /**
     * R-3.16.3 The Merchant's and the Farmer's masters on one space and the Alchemist's on the
     * next.
     */
    'guild-feast-two-spaces': {
        arranged:
            "R-4.6.5 A second pawn each for the feasting seat and the Alchemists' master, met on a neighbouring space, with two iron and a wood in the barn, and the market's iron and wood bins with room: Migrate and Move bring the pawns, only Farmer trades fill the barn, and trades empty the bins.",
        build: () => feastsOnTwoSpaces(NextToDesert3)
    },
    /** R-3.16.3 The second space at the far end of the map and near its head. */
    'guild-feast-far-spaces': {
        arranged:
            "R-4.6.5 A second pawn each for the feasting seat and the Alchemists' master, met at the far end of the map, with two iron and a wood in the barn, and the market's iron and wood bins with room: Migrate and Move bring the pawns, only Farmer trades fill the barn, and trades empty the bins.",
        build: () => feastsOnTwoSpaces(Mountain1)
    },
    /** R-3.16.3, R-4.6.4 */
    'guild-feast-merchant-pull': {
        arranged:
            "R-4.6.4 Two iron and a wood in the barn, and the market's iron and wood bins with room: only Farmer trades fill the barn, and trades empty the bins.",
        build: feastOnMerchantPull
    },
    /** R-3.16.3 */
    'guild-feast-alchemist-push': {
        build: () => feastWith('alchemist', 'master')
    },
    /** R-3.16.3 */
    'guild-feast-knight-push': {
        build: () => feastWith('knight', 'master')
    },
    /** R-3.16.3 */
    'guild-feast-noble-pull': {
        build: () => feastWith('noble', 'journeyman')
    },
    /** R-3.16.3 */
    'guild-feast-monk-pull': {
        build: () => feastWith('monk', 'journeyman')
    },
    /** R-3.16.3 The Merchant is the one guild it may use. */
    'guild-feast-beside-own': {
        arranged: BesideOwnArranged,
        build: besideOwn
    },
    /**
     * R-1.4, R-3.16.3 The Feast on the Merchant journeyman's pull reached the threshold, and its
     * writs wait to be kept.
     */
    'guild-feast-keeping-writs': {
        arranged: "R-4.6.4 As the Merchant journeyman's Feast pull.",
        build: async () => {
            const { host, seat } = await feastOnMerchantPull()
            const journeyman = second(host)
            await host.send(seat, {
                type: ActionType.Feast,
                spaceId: Desert3,
                opponentId: journeyman,
                guildId: 'merchant',
                params: { goods: ['iron', 'iron', 'wood'] }
            })
            return { host, seat }
        }
    },
    /** R-3.16.3 Stored as sent, for its replay. */
    'guild-feast-sent': {
        build: async () => {
            const host = await atCards(
                seats(
                    { goods: Plain, character: 'merchant', space: Desert3 },
                    guildSeat('knight', {
                        goods: ['sulfur', 'iron', 'food'],
                        sulfurToBarrel: true,
                        space: Desert3
                    }),
                    plain
                )
            )
            const seat = second(host)
            await othersForfeitUntil(host, seat)
            await host.send(seat, {
                type: ActionType.Feast,
                spaceId: Desert3,
                opponentId: first(host),
                guildId: 'merchant',
                params: { goods: ['sulfur', 'sulfur', 'food', 'food'] }
            })
            return { host, seat }
        }
    },
    'short-with-tile': {
        arranged:
            'R-4.4-H1 No food, no shillings and a region tile: a seat spends its seven of each over rounds, and a tile comes by an Improve with a seal.',
        build: () => shortOfPayment(1)
    },
    'short-two-tiles': {
        arranged: 'R-4.4-H1 As short-with-tile, the seat holding two region tiles.',
        build: () => shortOfPayment(2)
    },
    'short-two-cards': {
        arranged:
            'R-3.3, R-4.4-H1 As short-two-tiles, the seat ruling a town and with a sulfur in its pouch.',
        build: async () => {
            const { host, seat } = await shortOfPayment(2, false, {
                goods: ['sulfur', 'iron', 'food'],
                pouch: 'sulfur'
            })
            host.edit((state) => ruleTown(state, seat))
            return { host, seat }
        }
    },
    'short-three-tiles': {
        arranged: 'R-4.4-H1 As short-with-tile, the seat holding three region tiles.',
        build: () => shortOfPayment(3)
    },
    'short-many-tiles': {
        arranged:
            'R-4.4-H1 As short-with-tile, the seat holding six region tiles, a vessel of each kind and three writs, hoarded over a whole game.',
        build: () => shortOfPayment(6, true)
    },
    'improve-short-one-tile': {
        arranged:
            'R-4.3-H3 A ruled farm, no goods and one region tile: the goods are spent, and the tile earned, over a round of the seat’s other cards.',
        build: () => improveShort(1)
    },
    'improve-short-two-tiles': {
        arranged: 'R-4.3-H3 As improve-short-one-tile, the seat holding two region tiles.',
        build: () => improveShort(2)
    },
    'improve-short-no-tile': {
        arranged: 'R-4.3-H3 As improve-short-one-tile, the seat holding no region tile.',
        build: () => improveShort(0)
    },
    'improve-short-lone-disc': {
        arranged:
            'R-3.9.1, R-4.3-H3 As improve-short-one-tile, the town disc with an outpost on its back used by another farm’s Improve: the tile that pays leaves nothing to ask.',
        build: async () => {
            const { host, seat } = await improveShort(1)
            host.edit((state) => improveBefore(state, seat, 'disc.double.10'))
            return { host, seat }
        }
    },
    'improve-short-no-iron': {
        arranged:
            'R-4.3-H3 As improve-short-two-tiles, the haversack’s iron all with another seat: no tile brings one.',
        build: async () => {
            const { host, seat } = await improveShort(2)
            host.edit((state) => takeEvery(state, 'iron', othersOf(state, seat)[0]))
            return { host, seat }
        }
    },
    'improve-short-some': {
        arranged:
            'R-4.3-H3 As improve-short-two-tiles, with a wood, and an outpost and two more farms ruled: one place is paid in hand and three are short, over the turns of most of a game.',
        build: async () => {
            const { host, seat } = await improveShort(2)
            host.edit((state) => {
                giveGood(state, seat, 'wood')
                ruleOutpost(state, seat)
                for (const _more of [1, 2]) {
                    placeMarker(state, seat, emptySpace(state, 'farm'))
                }
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'tend-short-one-tile': {
        arranged:
            'R-3.9.3, R-4.3-H3 As cards-tend-one-tile, with no goods: the one tile can’t be both spent and tended.',
        build: () => tendShort(1)
    },
    'tend-short-two-tiles': {
        arranged:
            'R-3.9.3, R-4.3-H3 As cards-tend-landscape, with no goods: one tile pays and the other is tended.',
        build: () => tendShort(2)
    },
    'tend-short-three-tiles': {
        arranged:
            'R-3.9.3, R-4.3-H3 As tend-short-two-tiles, the seat holding a third region tile.',
        build: async () => {
            const { host, seat } = await tendShort(2)
            host.edit((state) => giveTile(state, seat))
            return { host, seat }
        }
    },
    'repeat-guild-short-feast': {
        arranged:
            'R-4.3-H3 No goods, the barrel empty and three region tiles, Guild forfeited: one tile for the feast’s sulfur.',
        build: feastByRepeat
    },
    'repeat-deja-vu-short-improve': {
        arranged:
            'R-3.15.2, R-4.3-H3 No goods, two region tiles and an outpost ruled, Improve forfeited: one tile for Déjà Vu’s saltpeter and one for the wood.',
        build: () => dejaVuShort(2)
    },
    'repeat-deja-vu-short-improve-one-tile': {
        arranged:
            'R-3.15.2, R-4.3-H3 As repeat-deja-vu-short-improve, with one region tile: it can’t pay both.',
        build: () => dejaVuShort(1)
    },
    'short-no-tile': {
        arranged: 'R-4.4-H1 No food and no shillings: a seat spends its seven of each over rounds.',
        build: () => shortOfPayment(0)
    },
    'reeve-offer': {
        build: () => atGuild(seats(guildSeat('merchant'), plain, plain))
    },
    /** R-4.7 */
    'reeve-offer-second': {
        arranged:
            'R-4.7 A second pawn of the seat’s, a Noble, beside its Merchant, and a reeve placed by an earlier Noble push.',
        build: () => reeveOfferWith((state, seat) => holdRank(state, seat, 'noble', true))
    },
    /** R-4.7 */
    'reeve-already': {
        arranged: 'R-4.7 A reeve placed by an earlier Merchant push of the seat’s.',
        build: () =>
            reeveOfferWith((state, seat) => {
                state.guilds.tracks.merchant.master = { playerId: seat, reeve: true }
            })
    },
    /** R-4.7, R-1.1 Its three shared discs are all on the service track. */
    'reeve-no-disc': {
        arranged: 'R-4.9.1 Three Conquers won, each covering a service space.',
        build: () =>
            reeveOfferWith((state, seat) => {
                state.militaryService[seat] = 'track.military.3'
            })
    },
    /** R-4.7 On its Noble and Alchemist masters. */
    'reeve-two-placed': {
        arranged:
            'R-4.7 A Noble and an Alchemist pawn of the seat’s beside its Merchant, and a reeve placed by an earlier push in each.',
        build: () =>
            reeveOfferWith((state, seat) => {
                holdRank(state, seat, 'noble', true)
                holdRank(state, seat, 'alchemist', true)
            })
    },
    /** R-1.4, R-4.7 */
    'reeve-asked': {
        build: () => reeveAsked('first')
    },
    /** R-4.7, R-4.4 It holds a writ and a ship it may play first. */
    'reeve-asked-writ': {
        arranged: 'R-4.4, R-4.2.2 A Mandate and a ship from earlier rounds, held before the push.',
        build: async () => {
            const { host, seat } = await reeveOfferWith((state, holder) => {
                holdWrit(state, holder, 'writ.mandate.5')
                giveVessel(state, holder, 'ship')
            })
            await guildAction(host, seat, 'merchant', 'push', ScoringPush)
            return { host, seat }
        }
    },
    /** R-4.7 */
    'reeve-asked-watched': {
        build: () => reeveAsked('second')
    },
    /** R-3.16.3, R-4.7 With free discs: no reeve is asked. */
    'reeve-feast-sent': {
        arranged: BesideOwnArranged,
        build: async () => {
            const { host, seat } = await besideOwn()
            await host.send(seat, {
                type: ActionType.Feast,
                spaceId: Desert3,
                opponentId: first(host),
                guildId: 'merchant',
                params: { goods: ['sulfur', 'sulfur', 'food', 'food'] }
            })
            return { host, seat }
        }
    },
    /** R-4.5.3 Four Merchants for its three places, so one stands outranked. */
    'standings-five-seats': {
        build: () =>
            atGuild(
                seats(
                    guildSeat('merchant'),
                    guildSeat('farmer'),
                    guildSeat('merchant'),
                    guildSeat('merchant'),
                    guildSeat('merchant')
                )
            )
    },
    'guild-marks': {
        arranged:
            'R-1.3, R-4.5, R-4.7 Five seats whose pawns hold ranks in all six guilds, a reeve on each side’s first board, the barn full, twelve shillings in the purse and five in the coffer.',
        build: guildMarks
    },
    /** R-4.5.3 Three places held and two seats outranked. */
    'standings-crowded': {
        build: () =>
            atGuild(
                seats(
                    guildSeat('merchant'),
                    guildSeat('merchant'),
                    guildSeat('merchant'),
                    guildSeat('merchant'),
                    guildSeat('merchant')
                )
            )
    },
    'standings-waiting': {
        arranged:
            'R-4.5.3 Five seats with stars in every guild: all five in the Merchants’, two of them outranked, and nobody waiting in the others.',
        build: waitingTable
    },
    'standings-markers-spent': {
        arranged:
            'R-4.5.2 Five seats with stars in every guild: two outranked in the Merchants’, and the only Knight out of influence markers.',
        build: async () => {
            const { host, seat } = await waitingTable()
            host.edit((state) => {
                const knight = second(host)
                state.guilds.tracks.knight = {}
                spendMarkers(state, knight)
                state.supply.influence[knight] += 1
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'waiting-west-two': { arranged: WaitingArranged, build: () => waitingOn(WestGuilds, 5, 2) },
    'waiting-west-three': { arranged: WaitingArranged, build: () => waitingOn(WestGuilds, 5, 3) },
    'waiting-west-four': { arranged: WaitingArranged, build: () => waitingOn(WestGuilds, 5, 4) },
    'waiting-east-two': { arranged: WaitingArranged, build: () => waitingOn(EastGuilds, 5, 2) },
    'waiting-east-three': { arranged: WaitingArranged, build: () => waitingOn(EastGuilds, 5, 3) },
    'waiting-east-four': { arranged: WaitingArranged, build: () => waitingOn(EastGuilds, 5, 4) },
    /** R-4.5.2 None has a marker left, so all five wait. */
    'waiting-west-five': { arranged: WaitingArranged, build: () => waitingOn(WestGuilds, 5, 5) },
    'waiting-east-five': { arranged: WaitingArranged, build: () => waitingOn(EastGuilds, 5, 5) },
    /** R-4.5.3 Three seats, so no apprentice: two hold places and one is outranked. */
    'waiting-three-seats': { arranged: WaitingArranged, build: () => waitingOn(WestGuilds, 3, 1) },
    'influence-takes-a-place': {
        arranged:
            'R-4.5.3 Two seats hold two and three Merchants on the map, so the first seat’s lone Merchant is outranked until it rules a town.',
        build: influenceTakesAPlace
    },
    'seats-four-mid-game': {
        arranged:
            'Contract, Seat panel: four seats a card into the round, each with a forfeited card, a tile, a seal, a writ and a sulfur in its barrel; the second has a ship and has served.',
        build: async () => {
            const host = await atCards(seats(plain, plain, plain, plain))
            const seat = first(host)
            await host.send(seat, { type: ActionType.ForfeitCard, kind: handOf(host, seat)[0] })
            await othersForfeitUntil(host, seat)
            host.edit((state) => {
                state.players.forEach(({ playerId }, index) => {
                    giveTile(state, playerId)
                    giveSeal(state, playerId)
                    fillBarrel(state, playerId, 1)
                    holdWrit(state, playerId, Mandates[index].id)
                })
                giveVessel(state, second(host), 'ship')
                state.militaryService[second(host)] = 'track.military.1'
            })
            return { host, seat }
        }
    },
    'pieces-to-read': {
        arranged:
            'R-3.5, R-4.4 Five seats in epoch III with cards played, forfeited and flipped, writs, tiles, beads and a crowded space: over most of a game.',
        build: piecesToRead
    },
    'seats-two': {
        build: async () => {
            const host = await atCards(seats(plain, plain))
            return { host, seat: first(host) }
        }
    },
    'seats-four': { arranged: LateArranged, build: () => lateTable(LateScores.slice(0, 4)) },
    'seats-five': { arranged: LateArranged, build: () => lateTable(LateScores) },
    /** R-3.2, R-3.15 */
    'seats-every-use': {
        arranged: LateArranged,
        build: () => lateTable(LateScores, SeatNames, EveryUse)
    },
    'seats-level': { arranged: LateArranged, build: () => lateTable([24, 24, 24, 24]) },
    'seats-start': { arranged: LateArranged, build: () => lateTable([0, 0, 0, 0]) },
    'seats-five-level': {
        arranged: LateArranged,
        build: () => lateTable([104, 104, 104, 104, 104])
    },
    'seats-in-debt': { arranged: LateArranged, build: () => lateTable([-12, 104, 9, -104, 0]) },
    'seats-long-names': {
        arranged: LateArranged,
        build: () => lateTable(LateScores, LongNames)
    },
    'writs-at-will': {
        arranged:
            'R-4.4.2 Mandate 5 in hand: writs come from Explore, off a deck the seed orders, and this one is ninth from its top.',
        build: async () => {
            const host = await atCards(seats(plain, plain, plain))
            const seat = first(host)
            host.edit((state) => holdWrit(state, seat, 'writ.mandate.5'))
            return { host, seat }
        }
    },
    'plate-five': {
        arranged:
            'R-3.3 A full hand of five before its card, the saltpeter in the pouch, a region tile and a ship held: a seat collects them over earlier rounds.',
        build: async () => {
            const { host, seat } = await handOfFive()
            host.edit((state) => {
                giveTile(state, seat)
                giveVessel(state, seat, 'ship')
            })
            return { host, seat }
        }
    },
    'plate-most': {
        arranged:
            'R-1.1 As plate-five, the seat holding the most a plate shows: every count at two digits but its free discs, six region tiles and all three vessel kinds, hoarded over a whole game.',
        build: async () => {
            const { host, seat } = await handOfFive()
            host.edit((state) => {
                for (const good of Goods) {
                    for (let more = 0; more < 11; more += 1) {
                        giveGood(state, seat, good)
                    }
                }
                setShillings(state, seat, 24)
                takeInfluenceMarkers(state, seat, 10)
                for (let more = 0; more < 6; more += 1) {
                    giveTile(state, seat)
                }
                for (const vessel of VesselTypes) {
                    giveVessel(state, seat, vessel)
                }
            })
            return { host, seat }
        }
    },
    'plate-held-by-two': {
        arranged:
            'R-3.3 As plate-five, the first two seats each holding six region tiles, a ship and a submersible: seats collect them over earlier rounds.',
        build: async () => {
            const { host, seat } = await handOfFive()
            host.edit((state) => {
                for (const playerId of [seat, second(host)]) {
                    for (let more = 0; more < 6; more += 1) {
                        giveTile(state, playerId)
                    }
                    giveVessel(state, playerId, 'ship')
                    giveVessel(state, playerId, 'submersible')
                }
            })
            return { host, seat }
        }
    },
    'plate-tiles-thirteen': {
        arranged:
            'R-4.3.1 As plate-five, the seat holding thirteen region tiles and no vessel, hoarded over a whole game.',
        build: () => holdingTiles(13, [])
    },
    'plate-tiles-eleven': {
        arranged:
            'R-4.3.1 As plate-five, the seat holding eleven region tiles and a ship, hoarded over a whole game.',
        build: () => holdingTiles(11, ['ship'])
    },
    'plate-tiles-nine': {
        arranged:
            'R-4.3.1 As plate-five, the seat holding nine region tiles and a vessel of each kind, hoarded over a whole game.',
        build: () => holdingTiles(9, VesselTypes)
    },
    'plate-tiles-every': {
        arranged:
            'R-4.3.1 As plate-five, the seat holding every region tile and a vessel of each kind: no rule stops it.',
        build: () => holdingTiles(RegionTiles.length, VesselTypes)
    },
    'plate-pawns-apart': {
        arranged:
            'R-4.2.2 As plate-five, the seat with a ship and two pawns, far apart on the map: it migrates over earlier rounds.',
        build: async () => {
            const { host, seat } = await handOfFive()
            host.edit((state) => {
                state.getPlayerState(seat).pawns[0].spaceId = 'space.island.1'
                addPawn(state, seat, 'knight', 'space.mountain.2')
                giveVessel(state, seat, 'ship')
                state.recomputeRanks()
            })
            return { host, seat }
        }
    },
    'plate-tile-short': {
        arranged:
            'R-4.3.3, R-4.10-H1 As plate-five, the haversack out of iron and the seat’s barrel full: seats take them over earlier rounds.',
        build: async () => {
            const { host, seat } = await handOfFive()
            host.edit((state) => {
                giveTile(state, seat)
                giveVessel(state, seat, 'ship')
                takeEvery(state, 'iron', second(host))
                fillBarrel(state, seat, 3)
            })
            return { host, seat }
        }
    },
    'writs-mat': {
        arranged:
            'R-4.4.2 Before its card the seat holds mandate 5 with one food and no wood, the sword (mandate 3), a charter, two region tiles and a ship; the next seat holds mandate 8.',
        build: () => matHeld(false)
    },
    'writs-mat-guild': {
        arranged:
            'R-4.4.2 As writs-mat, the seat a Merchant with its Guild card in hand, a function of its own open.',
        build: () => matHeld(false, MatWrits, { plan: guildSeat('merchant') })
    },
    'writs-mat-bare': {
        arranged:
            "R-4.4-H1 As writs-mat, the seat holding no goods, so both of mandate 5's halves want tiles.",
        build: () => matBare(2)
    },
    'writs-mat-one-tile': {
        arranged:
            "R-4.4-H1 As writs-mat-bare, the seat holding one tile, which can't pay half B's two goods.",
        build: () => matBare(1)
    },
    'writs-mat-paid': {
        arranged: "R-4.4.2 As writs-mat, the seat also holding the wood mandate 5's half B takes.",
        build: () => matHeld(true)
    },
    'writs-five': {
        arranged:
            'R-4.4.4 As writs-mat, the seat also holding mandates 4 and 7: it drew the five over Explores in earlier rounds.',
        build: () => matHeld(false, [...MatWrits, 'writ.mandate.4', 'writ.mandate.7'])
    },
    'writs-one': {
        arranged: 'R-4.4.2 As writs-mat, the seat holding mandate 5 alone.',
        build: () => matHeld(false, ['writ.mandate.5'])
    },
    'writs-many-ways': {
        arranged:
            'R-4.4-H4 As writs-mat, the seat holding mandates 6 and 3, with 3★ as Farmer, Merchant and Alchemist.',
        build: matManyWays
    },
    'writs-many-ways-east': {
        arranged:
            'R-4.4.2 As writs-mat, the seat holding mandate 8 alone, with 3★ as Knight, Noble and Monk and three markers in the general supply, and the next seat mandate 6.',
        build: async () => {
            const { host, seat } = await matThreeStars(
                ['writ.mandate.8'],
                ['knight', 'noble', 'monk'],
                'writ.mandate.6'
            )
            host.edit((state) => {
                state.getPlayerState(seat).influenceSupply -= 3
                state.supply.influence[seat] += 3
            })
            return { host, seat }
        }
    },
    'writs-for-goods': {
        arranged:
            'R-4.4.2 As writs-mat, the seat holding mandates 2, 4 and 7, no tile, and every good they take.',
        build: async () => {
            const { host, seat } = await matHeld(
                false,
                ['writ.mandate.2', 'writ.mandate.4', 'writ.mandate.7'],
                { tiles: 0 }
            )
            host.edit((state) => {
                for (const good of ['sulfur', 'iron', 'iron', 'wood', 'wood', 'food'] as const) {
                    giveGood(state, seat, good)
                }
            })
            return { host, seat }
        }
    },
    'writs-none': {
        arranged: 'R-4.4.2 As writs-mat, the seat holding no writ.',
        build: () => matHeld(false, [])
    },
    'writs-charter-held': {
        build: charterKept
    },
    'writs-charter-and-mandate': {
        arranged:
            'R-4.4.4 As writs-charter-held, the seat also holding mandate 5 to send under the deck.',
        build: async () => {
            const { host, seat } = await charterKept()
            host.edit((state) => holdWrit(state, seat, 'writ.mandate.5'))
            return { host, seat }
        }
    },
    'writs-limit': {
        arranged:
            'R-4.4.4 Three writs held, mandate 5 among them: a seat draws them over Explores in more than one round.',
        build: async () => {
            const { host, seat } = await exploring(['influence', 'explore', 'tax', 'guild'])
            host.edit((state) => {
                for (const writId of [
                    'writ.mandate.5',
                    'writ.mandate.4',
                    'writ.mandate.7'
                ] as const) {
                    holdWrit(state, seat, writId)
                }
            })
            return { host, seat }
        }
    },
    'writs-limit-drawn': {
        arranged:
            'R-4.4.4 As writs-mat, the seat holding mandates 5, 4 and 7, a charter, one food and one tile: it drew the four over Explores, and its next card ends the turn over the limit.',
        build: () => limitDrawn(['writ.mandate.5', 'writ.mandate.4', 'writ.mandate.7'])
    },
    'writs-limit-two-over': {
        arranged: 'R-4.4.4 As writs-limit-drawn, the seat also holding mandate 3: two must go.',
        build: () =>
            limitDrawn(['writ.mandate.5', 'writ.mandate.4', 'writ.mandate.7', 'writ.mandate.3'])
    },
    'writs-other': {
        arranged:
            'R-4.4-H5 As writs-mat, the next seat also holding mandate 4 and a charter, with a farmer on the map to move: the writs were drawn over Explores in earlier rounds.',
        build: async () => {
            const { host, seat } = await matHeld(false, MatWrits, {
                plan: mover('farmer', Desert3)
            })
            host.edit((state) => {
                for (const writId of ['writ.mandate.4', 'writ.charter.southern-kingdom'] as const) {
                    holdWrit(state, second(host), writId)
                }
            })
            return { host, seat }
        }
    },
    'nourish-choice': {
        arranged:
            'R-4.10.1 Three pawns, one food and one barrel sulfur: two Migrates take two rounds, and a seat eats its seven food over more.',
        build: async () => {
            const host = await atCards(seats(plain, plain, plain))
            const seat = first(host)
            host.edit((state) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
            })
            await forfeitRound(host, seat)
            return { host, seat }
        }
    },
    'nourish-fed': {
        arranged:
            'R-4.10.1 Three pawns, four food and one barrel sulfur, so every pawn eats and the seat picks food or wine: two Migrates take two rounds, and four food more.',
        build: async () => {
            const host = await atCards(seats(plain, plain, plain))
            const seat = first(host)
            host.edit((state) => {
                threePawns(state, seat)
                holdFood(state, seat, 4)
                fillBarrel(state, seat, 1)
            })
            await forfeitRound(host, seat)
            return { host, seat }
        }
    },
    'nourish-tile': {
        arranged:
            'R-4.10.1, R-4.3.3 As nourish-choice, with two region tiles the seat took by Improve over more rounds.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
                giveTile(state, seat)
                giveTile(state, seat)
            })
    },
    'nourish-either': {
        arranged:
            'R-4.3.3, R-4.10.2 As nourish-tile, with no sulfur in the barrel, so a tile could bring food or wine.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                giveTile(state, seat)
                giveTile(state, seat)
            })
    },
    'nourish-no-sulfur': {
        arranged:
            'R-4.3.3 As nourish-tile, with no sulfur left in the haversack, so a tile could bring food alone.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
                giveTile(state, seat)
                giveTile(state, seat)
                noSulfurLeft(state, seat)
            })
    },
    'nourish-one-tile': {
        arranged: 'R-4.3.3, R-4.10.2 As nourish-either, with one tile.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                giveTile(state, seat)
            })
    },
    'nourish-many-tiles': {
        arranged: 'R-4.3.3, R-4.10.2 As nourish-either, with six tiles.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                for (let tile = 0; tile < 6; tile += 1) {
                    giveTile(state, seat)
                }
            })
    },
    'nourish-pair-tiles': {
        arranged:
            'R-4.3.3, R-4.10.1 As nourish-pair, with no sulfur in the barrel, and three region tiles.',
        build: () =>
            nourishing((state, seat) => {
                pawnsAt(state, seat, [Forest2, Forest2, Desert1])
                holdFood(state, seat, 1)
                for (let tile = 0; tile < 3; tile += 1) {
                    giveTile(state, seat)
                }
            })
    },
    'nourish-writs': {
        arranged:
            'R-4.4-H1, R-4.10.1 As nourish-choice, the seat also holding mandates 5 and 3 and a charter: it drew them over Explores in earlier rounds.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                fillBarrel(state, seat, 1)
                for (const writId of MatWrits) {
                    holdWrit(state, seat, writId)
                }
            })
    },
    'nourish-writs-tiles': {
        arranged:
            'R-4.3.3, R-4.4-H1 As nourish-either, the seat also holding mandates 5 and 3 and a charter: it drew them over Explores in earlier rounds.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                giveTile(state, seat)
                giveTile(state, seat)
                for (const writId of MatWrits) {
                    holdWrit(state, seat, writId)
                }
            })
    },
    'nourish-crowded': {
        arranged:
            'R-4.1, R-4.10.1 Five seats of three pawns on Forest 1 to 3 and Desert 1, the first with one food, one barrel sulfur and a tile: the pawns gather over rounds of Migrates and Moves.',
        build: () => {
            const spaces = [
                [Forest2, Forest2, Forest3],
                [Forest2, Forest1, Forest3],
                [Forest2, Forest1, Forest3],
                [Forest1, Forest3, Desert1],
                [Forest1, Forest3, Desert1]
            ]
            return nourishing(
                (state, seat, order) => {
                    order.forEach((playerId, index) => pawnsAt(state, playerId, spaces[index]))
                    holdFood(state, seat, 1)
                    holdFood(state, order[1], 1)
                    holdFood(state, order[3], 2)
                    fillBarrel(state, seat, 1)
                    giveTile(state, seat)
                },
                seats(plain, plain, plain, plain, plain)
            )
        }
    },
    'nourish-starved': {
        arranged:
            'R-4.10.1 Four seats short of food: the table takes four pawns off Mountain 2, then a seat loses one off Island 3 and another two off Desert 1: the pawns gather over rounds of Migrates and Moves.',
        build: async () => {
            const host = await atCards(seats(plain, plain, plain, plain))
            const [one, two, three, four] = host.order
            host.edit((state) => {
                pawnsAt(state, one, [Mountain2, Mountain2, Mountain2])
                pawnsAt(state, two, [Mountain2])
                pawnsAt(state, three, [Island3, Island3, Island3])
                pawnsAt(state, four, [Desert1, Desert1, Desert1])
                holdFood(state, one, 0)
                holdFood(state, two, 0)
                holdFood(state, three, 2)
                holdFood(state, four, 1)
            })
            await forfeitRound(host)
            return { host, seat: one }
        }
    },
    'nourish-wined': {
        arranged:
            'R-4.10.2 Two hungry pawns and one that drank its wine a round ago, one food and no sulfur left: a round more, and a seat eats its seven food.',
        build: () =>
            nourishing((state, seat) => {
                threePawns(state, seat)
                holdFood(state, seat, 1)
                const pawn = state.getPlayerState(seat).pawns.find(({ spaceId }) => spaceId)
                assertExists(pawn, 'R-4.1 A pawn stands on the board')
                pawn.wine = 'drunk'
                state.supply.haversack.sulfur -= 1
            })
    },
    'nourish-pair': {
        arranged:
            'R-4.10.1 Two pawns on Forest 2 and one on Desert 1, one food and one barrel sulfur: Migrates and a Move, and a seat eats its seven food.',
        build: () => shortNourishing([Forest2, Forest2, Desert1])
    },
    'nourish-three': {
        arranged: 'R-4.10.1 As nourish-pair, all three pawns on Forest 2.',
        build: () => shortNourishing([Forest2, Forest2, Forest2])
    },
    'nourish-neighbours': {
        arranged: 'R-4.10.1 As nourish-pair, the third pawn on the space next to the two.',
        build: () => shortNourishing([Forest2, Forest2, Forest3])
    },
    'dawn-roll': {
        arranged:
            "R-4.11.2, R-4.12 The stacks one roll from epoch II, a serf's landscape and a vassal's feudum: the stacks run down over most of a game.",
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                buildFeudum(state, bram, emptySpace(state, 'town'))
            })
            await forfeitAllButOne(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-refused': {
        arranged:
            'R-4.11.1 The stacks one roll from epoch II, no landscape to collect from, and a die that names another stack before Desert: the stacks run down over most of a game.',
        build: async () => {
            const host = await dawnNext(() => undefined)
            await forfeitAllButOne(host)
            host.edit(refuseOnce)
            return { host, seat: first(host) }
        }
    },
    'dawn-writs': {
        arranged:
            'R-4.4 As dawn-refused, the first seat holding three writs: it draws them over Explores in earlier rounds.',
        build: async () => {
            const host = await dawnNext(() => undefined)
            await forfeitAllButOne(host)
            const seat = first(host)
            host.edit((state) => {
                refuseOnce(state)
                for (const writId of ThreeWrits) {
                    holdWrit(state, seat, writId)
                }
            })
            return { host, seat }
        }
    },
    'dawn-refill': {
        arranged:
            'R-4.12.5 The stacks one roll from epoch III and the six guilds sold out: over most of a game.',
        build: async () => {
            const host = await dawnNext(
                (state, [, bram]) => {
                    state.epoch = 'track.epoch.ii'
                    sellOutGuilds(state, bram)
                },
                { tops: DesertLastOfTwo }
            )
            await forfeitAllButOne(host)
            host.edit(refuseOnce)
            return { host, seat: first(host) }
        }
    },
    'dawn-four': {
        arranged:
            'R-4.12.4 The stacks one roll from epoch IV, no landscape to collect from: over most of a game.',
        build: async () => {
            const host = await dawnNext(
                (state) => {
                    state.epoch = 'track.epoch.iii'
                },
                { tops: DesertLastOfThree }
            )
            await forfeitAllButOne(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-five': {
        arranged:
            'R-4.12 Five seats, four tended landscapes and a feudum, and the dawn of epoch II played: over most of a game.',
        build: async () => {
            const { host, seat } = await fiveSeatsNext()
            await forfeitRound(host)
            return { host, seat }
        }
    },
    'dawn-scores': {
        arranged:
            'R-4.12.1, R-4.12.2 As dawn-five, one of the landscapes empty, and the stacks one roll from epoch II: over most of a game.',
        build: async () => {
            const { host, seat } = await fiveSeatsNext({ filled: false }, lastFirstTile)
            await forfeitAllButOne(host)
            return { host, seat }
        }
    },
    'dawn-scores-third': {
        arranged:
            'R-4.12.1, R-4.12.2 As dawn-scores, the stacks one roll from epoch III: over most of a game.',
        build: async () => {
            const { host, seat } = await fiveSeatsNext({ filled: false })
            host.edit((state) => {
                state.epoch = 'track.epoch.ii'
                showOnStacks(state, DesertLastOfTwo)
                setMarket(state, { saltpeter: 1, sulfur: 1, iron: 1, wood: 1, food: 1 })
                setCarts(state, {})
            })
            await forfeitAllButOne(host)
            return { host, seat }
        }
    },
    'dawn-last': {
        arranged:
            'R-6.1 The stacks one roll from epoch V, no landscape to collect from: over most of a game.',
        build: async () => {
            const host = await dawnNext(fourthEpoch, { tops: LastTileOfFive })
            await forfeitAllButOne(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-last-collect': {
        arranged:
            "R-6.1, R-4.12.3 The stacks one roll from epoch V, and a serf's landscape: over most of a game.",
        build: async () => {
            const host = await dawnNext(
                (state, [ana, bram]) => {
                    tendLandscape(state, bram, ana)
                    fourthEpoch(state)
                },
                { tops: LastTileOfFive }
            )
            await forfeitAllButOne(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-refill-five': {
        arranged:
            'R-4.12.5 Five seats, the west guilds half sold out, and the dawn of epoch III played: over most of a game.',
        build: async () => {
            const { host, seat } = await guildMarks()
            host.edit((state) => {
                state.epoch = 'track.epoch.ii'
                showOnStacks(state, [3, 3, 3, 3, 3, 3])
                setMarket(state, { saltpeter: 1, sulfur: 1, iron: 1, wood: 1, food: 1 })
                setCarts(state, {})
                setBarn(state, { saltpeter: 1, sulfur: 1, iron: 1, wood: 1 })
                for (const vessel of state.guilds.alchemist.vesselsForSale.splice(1)) {
                    state.supply.vessels[vessel] += 1
                }
                state.recomputeRanks()
            })
            await forfeitRound(host)
            return { host, seat }
        }
    },
    'dawn-collect': {
        arranged:
            'R-4.12.3 Two filled landscapes the seat tends under one ruler, and the stacks one roll from epoch II: the stacks run down over most of a game.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                tendLandscape(state, bram, ana)
            })
            await forfeitRound(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-collects': {
        arranged: 'R-4.12 As dawn-collect, the last forfeit of the round still to come.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                tendLandscape(state, bram, ana)
            })
            await forfeitAllButOne(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-collect-mine': {
        arranged:
            'R-4.12.3, R-4.10.2 As dawn-collect, the second landscape a sulfur mine, the barrel empty.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                tendMine(state, bram, ana)
            })
            await forfeitRound(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-store-sulfur': {
        arranged:
            'R-4.12.3, R-4.10.2 As dawn-collect-mine, the other seat tending a mine too, under this seat, and both having collected: over most of a game.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                tendMine(state, bram, ana)
                tendMine(state, ana, bram)
                fillBarrel(state, ana, 1)
            })
            await forfeitRound(host)
            const [ana, bram] = host.order
            for (const serf of [bram, ana]) {
                const offer = collectLandscapesOffer(hydrated(host.state), serf)
                assertExists(offer, 'R-4.12.3 The serf is asked')
                await host.send(serf, {
                    type: ActionType.CollectLandscapes,
                    spaceIds: offer.spaces.map(({ spaceId }) => spaceId),
                    simultaneousGroupId: collectGroup(hydrated(host.state))
                })
            }
            return { host, seat: ana }
        }
    },
    'dawn-collect-writs': {
        arranged:
            'R-4.12.3, R-4.4-H1 As dawn-collect, the seat also holding mandates 5 and 3 and a charter: it drew them over Explores in earlier rounds.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                tendLandscape(state, bram, ana)
                tendLandscape(state, bram, ana)
                for (const writId of MatWrits) {
                    holdWrit(state, ana, writId)
                }
            })
            await forfeitRound(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-collect-close': {
        arranged:
            'R-4.12.3 As dawn-collect-mine, on the two spaces that stand nearest each other, both farms.',
        build: async () => {
            const host = await dawnNext((state, [ana, bram]) => {
                for (const spaceId of ['space.sea.3', 'space.island.2'] as const) {
                    showLocation(state, spaceId, 'farm')
                    tendMine(state, bram, ana, spaceId)
                }
            })
            await forfeitRound(host)
            return { host, seat: first(host) }
        }
    },
    'dawn-collect-five': {
        arranged:
            'R-4.12.3, R-4.10.2 Five seats and three serfs asked at once, the first two landscapes, one a sulfur mine, its barrel with room for two: over most of a game.',
        build: async () => {
            const { host, seat } = await guildMarks()
            host.edit((state) => {
                const [ana, bram, cleo, dov, esme] = host.order
                tendLandscape(state, bram, ana)
                tendMine(state, bram, ana)
                tendLandscape(state, ana, cleo)
                tendLandscape(state, dov, esme)
                fillBarrel(state, ana, 1)
                showOnStacks(state, DesertLast)
                state.recomputeRanks()
            })
            await forfeitRound(host)
            return { host, seat }
        }
    },
    'dawn-four-asked': {
        arranged:
            'R-4.12.3 A filled landscape of each other seat under the first, and the stacks one roll from epoch II: the stacks run down over most of a game.',
        build: () => fourSerfsAsked()
    },
    'dawn-four-long-names': {
        arranged: 'R-4.12.3 As dawn-four-asked.',
        build: () => fourSerfsAsked(LongNames)
    },
    'dawn-serfs-vessels': {
        arranged:
            'R-4.12.3 The seat rules a filled landscape of each of the other four, all asked at once, and holds a vessel of each kind: it buys them over earlier rounds.',
        build: () => fourSerfsAsked(undefined, VesselTypes)
    },
    'game-end': {
        arranged:
            'R-6.1, R-6.3 Epoch IV with a stack empty, the sulfur charter and a seal, and the scores lifted to a tie on vp: the game runs to its end over many rounds.',
        build: async () => {
            const host = await gameEnding(await tyingLifts())
            return { host, seat: first(host) }
        }
    },
    /** R-6.3 The first's barrel fuller. */
    'end-won': { arranged: EndArranged, build: () => gameEnded(3) },
    'end-lost': { arranged: EndArranged, build: () => gameEnded(3, { viewer: 1 }) },
    'end-two': { arranged: EndArranged, build: () => gameEnded(2) },
    'end-four': { arranged: EndArranged, build: () => gameEnded(4) },
    'end-five': { arranged: EndArranged, build: () => gameEnded(5) },
    'end-long-names': {
        arranged: EndArranged,
        build: () => gameEnded(5, { names: LongNames, barrels: [2, 2] })
    },
    /** R-6.3 */
    'end-long-winner': {
        arranged: EndArranged,
        build: () =>
            gameEnded(5, {
                names: LongerNames
            })
    },
    /** R-6.3 Level on barrels too, so two win. */
    'end-shared': { arranged: EndArranged, build: () => gameEnded(5, { barrels: [2, 2] }) },
    /** R-6.3 Three level at the top, two of them on barrels too; the last two level lower down. */
    'end-three-level': {
        arranged: EndArranged,
        build: () => gameEnded(5, { barrels: [2, 1, 2], scores: [80, 80, 80, 65, 65] })
    },
    'end-in-debt': {
        arranged: `${EndArranged} One seat has a charter more than its seals, and the last a charter and no seal, no pawn left to earn it a rank, and a last dawn that costs it.`,
        build: () => gameEnded(5, { scores: [148, 104, 9, 71, -12], unsealed: true })
    },
    /** R-6.1 */
    'end-next': {
        arranged: EndArranged,
        build: async () => {
            const host = await lastRound(2, {}, [])
            await forfeitAllButOne(host)
            return { host, seat: askedSeat(host) }
        }
    },
    /** R-6.2 */
    'end-stages': { arranged: EndArranged, build: () => gameEndsNext(3, { serfs: 'none' }) },
    'end-stages-five': { arranged: EndArranged, build: () => gameEndsNext(5, { serfs: 'none' }) },
    /** R-4.12.3 The third is asked what it collects from it. */
    'end-stages-collect': {
        arranged: EndArranged,
        build: () => gameEndsNext(3, { serfs: 'silver', viewer: 2 })
    },
    'end-stages-ashore': {
        arranged: EndArranged.replace('seats on the voyage track, ', ''),
        build: () => gameEndsNext(3, { serfs: 'none', ashore: true, scores: [80, 72, 65] })
    },
    /** R-4.9.2 */
    'end-stages-loss': {
        arranged: `${EndArranged} The last seat has no pawn left to earn it a rank, and a last dawn that costs it.`,
        build: () => gameEndsNext(3, { serfs: 'none', unsealed: true })
    },
    'end-stages-sets': {
        arranged: EndArranged,
        build: () => gameEndsNext(3, { serfs: 'none', sets: true })
    },
    /** R-6.3 Two of them on barrels too. */
    'end-stages-three': {
        arranged: EndArranged,
        build: () =>
            gameEndsNext(5, { serfs: 'none', barrels: [2, 1, 2], scores: [80, 80, 80, 65, 65] })
    },
    /** R-6.3 And on barrels too. */
    'end-stages-level': {
        arranged: EndArranged,
        build: () => gameEndsNext(3, { serfs: 'none', barrels: [2, 2] })
    },
    'end-stages-charters': {
        arranged: EndArranged,
        build: () => gameEndsNext(5, { serfs: 'none', charters: 'seven' })
    },
    /** R-4.4.3 */
    'end-stages-unchartered': {
        arranged: EndArranged.replace('charters with a seal each, ', ''),
        build: () => gameEndsNext(3, { serfs: 'none', charters: 'none', scores: [80, 72, 65] })
    },
    'end-called': { arranged: LateArranged, build: () => gameCalled(true) },
    'end-conceded': { arranged: LateArranged, build: () => gameCalled(false) },
    'seals-noble-push': {
        build: async () => {
            const host = await atCards(
                seats(
                    guildSeat('noble', { hand: ['tax', 'harvest', 'migrate', 'guild'] }),
                    guildSeat('farmer'),
                    plain
                )
            )
            const [seat, buyer] = [first(host), second(host)]
            await othersForfeitUntil(host, buyer)
            await guildAction(host, buyer, 'noble', 'trade', {
                scrollSpaces: ['guild.noble.scroll.r1c1']
            })
            await othersForfeitUntil(host, seat)
            return { host, seat }
        }
    },
    'undo-two-cards': {
        build: async () => {
            const host = await atCards(
                seats(
                    {
                        goods: ['sulfur', 'iron', 'food'],
                        character: 'farmer',
                        space: Forest2,
                        hand: ['migrate', 'move', 'tax', 'guild'],
                        pouch: 'sulfur'
                    },
                    plain,
                    plain
                )
            )
            return { host, seat: first(host) }
        }
    }
} as const satisfies Record<string, Fixture>

export type FixtureName = keyof typeof Fixtures

export const FixtureNames = Object.keys(Fixtures)

function isFixtureName(name: string): name is FixtureName {
    return FixtureNames.includes(name)
}

export function fixtureNamed(name: string): Fixture {
    if (!isFixtureName(name)) {
        throw new Error(`No fixture named "${name}". There are: ${FixtureNames.join(', ')}`)
    }
    return Fixtures[name]
}
