import * as Type from 'typebox'
import { assertExists, Visibility } from '@tabletop/common'
import {
    areNeighbours,
    Coordinate,
    Facing,
    FACINGS,
    isMajor,
    isSpace,
    neighbours,
    type OrientedPyramid,
    PyramidSize,
    resized,
    sameSpace,
    type Space,
    SpaceKind,
    spaceOf,
    targetSpaceOf
} from '@tabletop/card-territory'
import { FactionId, isFaceDown, PieceId, POPULATION_LIMIT, Pyramid, STOCK } from './board.js'
import { CardId, isCardId, isExtraCard } from './cards.js'
import type { HydratedZarcanaGameState } from './gameState.js'
import { Power, type Restrictions, restrictionsOf, type SuitPower } from './powers.js'
import { HIGH_PRIESTESS_DRAWS } from './turn.js'

export enum UseKind {
    // A cup: one of your pyramids where the minion targets grows a size.
    Grow = 'grow',
    // A cup: a new pyramid where the minion targets, no larger than one of yours there.
    Clone = 'clone',
    // A rod, the Chariot, the Hermit or the Gateway: the minion moves.
    Move = 'move',
    // A disc, the Wheel of Fortune, Temperance or the Sun: a card laid where the minion targets.
    Build = 'build',
    // A sword, Death, the Emperor or the Tower: a pyramid where the minion targets is attacked.
    Attack = 'attack',
    // A sword, Death, the Emperor or the Tower: the card where the minion targets is destroyed.
    AttackCard = 'attackCard',
    Convert = 'convert',
    DestroySpace = 'destroySpace',
    PlaceInWasteland = 'placeInWasteland',
    ReorientAround = 'reorientAround',
    Trade = 'trade',
    Draw = 'draw',
    Recall = 'recall',
    Transport = 'transport',
    Copy = 'copy'
}

const Size = Type.Enum(PyramidSize)

export const GrowUse = Type.Object({
    kind: Type.Literal(UseKind.Grow),
    minionId: PieceId,
    pieceId: PieceId
})

export const CloneUse = Type.Object({
    kind: Type.Literal(UseKind.Clone),
    minionId: PieceId,
    size: Size
})

export const MoveUse = Type.Object({
    kind: Type.Literal(UseKind.Move),
    minionId: PieceId,
    x: Coordinate,
    y: Coordinate
})

export const BuildUse = Type.Object({
    kind: Type.Literal(UseKind.Build),
    minionId: PieceId,
    // The Sun's card from the hand; otherwise the top card of the draw pile.
    cardId: Type.Optional(CardId)
})

export const AttackUse = Type.Object({
    kind: Type.Literal(UseKind.Attack),
    minionId: PieceId,
    pieceId: PieceId,
    // Death's two attacks as one, destroying a pyramid that cannot be shrunk.
    combined: Type.Optional(Type.Literal(true)),
    // The Emperor's demand for cards from the colour attacked.
    demand: Type.Optional(Type.Integer({ minimum: 1, maximum: 3 }))
})

export const AttackCardUse = Type.Object({
    kind: Type.Literal(UseKind.AttackCard),
    minionId: PieceId,
    // The Tower: the card destroyed whoever stands on it.
    regardless: Type.Optional(Type.Literal(true))
})

export const ConvertUse = Type.Object({
    kind: Type.Literal(UseKind.Convert),
    minionId: PieceId,
    pieceId: PieceId,
    size: Size
})

export const DestroySpaceUse = Type.Object({
    kind: Type.Literal(UseKind.DestroySpace),
    minionId: PieceId
})

export const PlaceInWastelandUse = Type.Object({
    kind: Type.Literal(UseKind.PlaceInWasteland),
    minionId: PieceId,
    x: Coordinate,
    y: Coordinate,
    size: Size
})

export const NewFacing = Type.Object({ pieceId: PieceId, facing: Type.Enum(Facing) })
export type NewFacing = Type.Static<typeof NewFacing>

export const ReorientAroundUse = Type.Object({
    kind: Type.Literal(UseKind.ReorientAround),
    minionId: PieceId,
    facings: Type.Array(NewFacing, { minItems: 1, maxItems: STOCK.pieceCount })
})

export const TradeUse = Type.Object({
    kind: Type.Literal(UseKind.Trade),
    minionId: PieceId,
    factionId: FactionId
})

export const DrawUse = Type.Object({
    kind: Type.Literal(UseKind.Draw),
    minionId: PieceId,
    count: Type.Integer({ minimum: 0, maximum: 4 })
})

export const RecallUse = Type.Object({
    kind: Type.Literal(UseKind.Recall),
    minionId: PieceId,
    count: Type.Integer({ minimum: 1, maximum: 3 })
})

export const TransportUse = Type.Object({
    kind: Type.Literal(UseKind.Transport),
    minionId: PieceId,
    x: Coordinate,
    y: Coordinate
})

export const CopyUse = Type.Object({
    kind: Type.Literal(UseKind.Copy),
    x: Coordinate,
    y: Coordinate
})

export type PowerUse = Type.Static<typeof PowerUse>
export const PowerUse = Type.Union([
    GrowUse,
    CloneUse,
    MoveUse,
    BuildUse,
    AttackUse,
    AttackCardUse,
    ConvertUse,
    DestroySpaceUse,
    PlaceInWastelandUse,
    ReorientAroundUse,
    TradeUse,
    DrawUse,
    RecallUse,
    TransportUse,
    CopyUse
])

export type UseOf<K extends UseKind> = Extract<PowerUse, { kind: K }>

// What a use did, for the history and the board's motion.
export type UseResult = Type.Static<typeof UseResult>
export const UseResult = Type.Object({
    // The power the minion used: a wild power as the suit it took.
    power: Type.Enum(Power),
    // Pyramids sent back to their stashes: destroyed, replaced, or left in the void.
    removed: Type.Array(Pyramid),
    added: Type.Optional(PieceId),
    // A pyramid exchanged for another size, or for another colour's.
    swapped: Type.Optional(Type.Object({ from: PieceId, to: PieceId })),
    from: Type.Optional(Type.Object({ x: Coordinate, y: Coordinate })),
    to: Type.Optional(Type.Object({ x: Coordinate, y: Coordinate })),
    // Cards taken off the board to the discard pile, top first.
    discarded: Type.Optional(Type.Array(CardId)),
    // A card laid face up.
    laid: Type.Optional(CardId),
    laidFaceDown: Type.Optional(Type.Literal(true)),
    // Pyramids turned by the Devil, as they were before.
    reoriented: Type.Optional(Type.Array(NewFacing)),
    tradedWith: Type.Optional(FactionId),
    drawn: Type.Optional(
        Visibility.protect(Type.Array(CardId), { policy: Visibility.Policy.Actor })
    ),
    drawnCount: Type.Optional(Type.Integer({ minimum: 0 })),
    recalled: Type.Optional(Type.Array(CardId)),
    copied: Type.Optional(CardId),
    demanded: Type.Optional(Type.Integer({ minimum: 1, maximum: 3 })),
    // For the history: the territory card a use moved, or the one face up under the space where a
    // pyramid was added, moved to, grown or attacked (none on wasteland or in the void).
    card: Type.Optional(CardId)
})

type Check = string | undefined

// ---------------------------------------------------------------------------------------------
// Which power a use takes, and its restrictions

const USE_POWERS: Record<UseKind, readonly Power[]> = {
    [UseKind.Grow]: [Power.Cup, Power.Wild, Power.Empress, Power.Strength],
    [UseKind.Clone]: [Power.Cup, Power.Wild, Power.Empress, Power.Strength],
    [UseKind.Move]: [Power.Rod, Power.Wild, Power.Chariot, Power.Hermit, Power.Gateway],
    [UseKind.Build]: [Power.Disc, Power.Wild, Power.WheelOfFortune, Power.Temperance, Power.Sun],
    [UseKind.Attack]: [Power.Sword, Power.Wild, Power.Death, Power.Emperor, Power.Tower],
    [UseKind.AttackCard]: [Power.Sword, Power.Wild, Power.Death, Power.Emperor, Power.Tower],
    [UseKind.Convert]: [Power.Hierophant],
    [UseKind.DestroySpace]: [Power.HangedMan],
    [UseKind.PlaceInWasteland]: [Power.Lovers],
    [UseKind.ReorientAround]: [Power.Devil],
    [UseKind.Trade]: [Power.Justice],
    [UseKind.Draw]: [Power.HighPriestess, Power.Star],
    [UseKind.Recall]: [Power.Judgement],
    [UseKind.Transport]: [Power.Moon],
    [UseKind.Copy]: [Power.World]
}

const WILD_SUIT: Partial<Record<UseKind, SuitPower>> = {
    [UseKind.Grow]: Power.Cup,
    [UseKind.Clone]: Power.Cup,
    [UseKind.Move]: Power.Rod,
    [UseKind.Build]: Power.Disc,
    [UseKind.Attack]: Power.Sword,
    [UseKind.AttackCard]: Power.Sword
}

// The power a use acts as: a wild power takes on the suit the use needs.
export function usedPower(power: Power, kind: UseKind): Power {
    if (power !== Power.Wild) return power
    const suit = WILD_SUIT[kind]
    assertExists(suit, 'A wild power acts as a suit')
    return suit
}

export function usesOfPower(power: Power): UseKind[] {
    return Object.values(UseKind).filter((kind) => USE_POWERS[kind].includes(power))
}

function power(state: HydratedZarcanaGameState): Power {
    return state.requireFrame().power
}

function restrictions(state: HydratedZarcanaGameState, kind: UseKind): Restrictions {
    return restrictionsOf(usedPower(power(state), kind))
}

function minion(state: HydratedZarcanaGameState, minionId: number): OrientedPyramid {
    return state.board.requirePyramid(minionId)
}

function checkMinion(state: HydratedZarcanaGameState, kind: UseKind, minionId: number): Check {
    if (!STOCK.isPieceId(minionId) || !state.isMinion(minionId)) {
        return 'That pyramid cannot use this power'
    }
    const piece = minion(state, minionId)
    const limits = restrictions(state, kind)
    if (limits.upright && piece.facing !== Facing.Up) return 'Only an upright pyramid can use this'
    if (limits.lying && piece.facing === Facing.Up) return 'Only a pyramid lying down can use this'
    if (limits.onCard && !state.board.territoryAt(piece)) {
        return 'Only a pyramid on a card can use this'
    }
    return undefined
}

function hasRoom(state: HydratedZarcanaGameState, kind: UseKind, space: Space): boolean {
    if (!restrictions(state, kind).population) return true
    return state.board.countAt(space) < POPULATION_LIMIT
}

function turnFactionId(state: HydratedZarcanaGameState): number {
    return state.turnFaction().id
}

function ownPiece(state: HydratedZarcanaGameState, pieceId: number): boolean {
    return STOCK.factionOf(pieceId) === turnFactionId(state)
}

function targetOf(state: HydratedZarcanaGameState, minionId: number): Space {
    return targetSpaceOf(minion(state, minionId))
}

function inTarget(state: HydratedZarcanaGameState, minionId: number, pieceId: number): boolean {
    const piece = state.board.pyramid(pieceId)
    return piece !== undefined && sameSpace(piece, targetOf(state, minionId))
}

// ---------------------------------------------------------------------------------------------
// Checking

export function checkUse(state: HydratedZarcanaGameState, use: PowerUse): Check {
    const frame = state.currentFrame()
    if (frame === undefined) return 'No power is being used'
    if (!USE_POWERS[use.kind].includes(frame.power)) return 'This power cannot do that'
    if (use.kind !== UseKind.Copy) {
        const problem = checkMinion(state, use.kind, use.minionId)
        if (problem) return problem
    }
    switch (use.kind) {
        case UseKind.Grow:
            return checkGrow(state, use)
        case UseKind.Clone:
            return checkClone(state, use)
        case UseKind.Move:
            return checkMove(state, use)
        case UseKind.Build:
            return checkBuild(state, use)
        case UseKind.Attack:
            return checkAttack(state, use)
        case UseKind.AttackCard:
            return checkAttackCard(state, use)
        case UseKind.Convert:
            return checkConvert(state, use)
        case UseKind.DestroySpace:
            return undefined
        case UseKind.PlaceInWasteland:
            return checkPlaceInWasteland(state, use)
        case UseKind.ReorientAround:
            return checkReorientAround(state, use)
        case UseKind.Trade:
            return checkTrade(state, use)
        case UseKind.Draw:
            return checkDraw(state, use)
        case UseKind.Recall:
            return checkRecall(state, use)
        case UseKind.Transport:
            return checkTransport(state, use)
        case UseKind.Copy:
            return checkCopy(state, use)
    }
}

export function isLegalUse(state: HydratedZarcanaGameState, use: PowerUse): boolean {
    return checkUse(state, use) === undefined
}

// A use that shows cards nobody knew: a card from the draw pile, a hand traded for, cards
// drawn, or a face-down card destroyed. Its action must say so, so Undo cannot hide them.
export function revealsCards(state: HydratedZarcanaGameState, use: PowerUse): boolean {
    switch (use.kind) {
        case UseKind.Build:
            return use.cardId === undefined
        case UseKind.Trade:
            return true
        case UseKind.Draw:
            return use.count > 0
        case UseKind.AttackCard:
        case UseKind.DestroySpace: {
            const space =
                use.kind === UseKind.AttackCard
                    ? targetOf(state, use.minionId)
                    : spaceOf(minion(state, use.minionId))
            const top = state.board.topLayer(space)
            return top !== undefined && isFaceDown(top)
        }
        default:
            return false
    }
}

function checkGrow(state: HydratedZarcanaGameState, use: UseOf<UseKind.Grow>): Check {
    if (!ownPiece(state, use.pieceId)) return 'Grow one of your own pyramids'
    if (!inTarget(state, use.minionId, use.pieceId)) return 'That pyramid is not targeted'
    const larger = resized(STOCK.sizeOf(use.pieceId), 1)
    if (larger === undefined) return 'A large pyramid cannot grow'
    if (state.board.freePiece(turnFactionId(state), larger) === undefined) {
        return 'You have no larger pyramid left'
    }
    return undefined
}

function checkClone(state: HydratedZarcanaGameState, use: UseOf<UseKind.Clone>): Check {
    const space = targetOf(state, use.minionId)
    if (state.board.kindOf(space) === SpaceKind.Void) return 'Nothing can stand in the void'
    if (!hasRoom(state, UseKind.Clone, space)) return 'That space is full'
    const factionId = turnFactionId(state)
    const largest = Math.max(
        0,
        ...state.board
            .piecesOf(factionId)
            .filter((piece) => sameSpace(piece, space))
            .map((piece) => STOCK.sizeOf(piece.id))
    )
    if (use.size > largest) return 'Clone a pyramid no larger than one of yours there'
    if (state.board.freePiece(factionId, use.size) === undefined) {
        return 'You have none of that size left'
    }
    return undefined
}

function checkMove(state: HydratedZarcanaGameState, use: UseOf<UseKind.Move>): Check {
    const destination = { x: use.x, y: use.y }
    if (!isSpace(destination)) return 'That is not a space'
    const piece = minion(state, use.minionId)
    const moving = usedPower(power(state), UseKind.Move)
    if (moving === Power.Rod) {
        if (!sameSpace(destination, targetSpaceOf(piece))) return 'A rod moves where it points'
    } else if (moving === Power.Gateway) {
        if (sameSpace(destination, piece)) return 'Teleport to another territory'
        if (!state.board.territoryAt(destination)) return 'Teleport to a territory'
    } else if (!areNeighbours(piece, destination)) {
        return 'Move one space'
    }
    if (state.board.kindOf(destination) === SpaceKind.Void) return 'Nothing can stand in the void'
    if (!hasRoom(state, UseKind.Move, destination)) return 'That space is full'
    return undefined
}

function checkBuild(state: HydratedZarcanaGameState, use: UseOf<UseKind.Build>): Check {
    const space = targetOf(state, use.minionId)
    const building = usedPower(power(state), UseKind.Build)
    if (state.board.kindOf(space) === SpaceKind.Void) return 'Build beside a card'
    if (building !== Power.Temperance && state.board.hasOtherFaction(turnFactionId(state), space)) {
        return 'Another colour stands there'
    }
    if (use.cardId !== undefined) {
        if (building !== Power.Sun) return 'Only the Sun builds from the hand'
        if (!isCardId(use.cardId) || !state.turnFaction().holds(use.cardId)) {
            return 'That card is not in your hand'
        }
        return undefined
    }
    if (state.drawableCount() === 0) return 'There is no card left to draw'
    return undefined
}

// A pyramid shrinks under an attack by a smaller one, and is destroyed by one its size or
// larger. One that cannot shrink, its owner having no smaller pyramid left, cannot be attacked.
export function attackOutcome(
    state: HydratedZarcanaGameState,
    attackerId: number,
    victimId: number
): { destroyed: true } | { destroyed: false; to: number } | undefined {
    const victimSize = STOCK.sizeOf(victimId)
    if (victimSize <= STOCK.sizeOf(attackerId)) return { destroyed: true }
    const smaller = resized(victimSize, -1)
    assertExists(smaller, 'A larger pyramid has a smaller size')
    const to = state.board.freePiece(STOCK.factionOf(victimId), smaller)
    return to === undefined ? undefined : { destroyed: false, to }
}

function checkAttack(state: HydratedZarcanaGameState, use: UseOf<UseKind.Attack>): Check {
    if (use.pieceId === use.minionId) return 'A pyramid cannot attack itself'
    if (!inTarget(state, use.minionId, use.pieceId)) return 'That pyramid is not targeted'
    const attacking = usedPower(power(state), UseKind.Attack)
    const outcome = attackOutcome(state, use.minionId, use.pieceId)
    if (use.combined) {
        if (attacking !== Power.Death || state.requireFrame().used > 0) {
            return 'Only Death attacks twice at once'
        }
        if (outcome !== undefined) return "Death's attacks combine only on one that cannot shrink"
    } else if (outcome === undefined) {
        return 'That pyramid cannot shrink, so it cannot be attacked'
    }
    if (use.demand !== undefined) {
        if (attacking !== Power.Emperor) return 'Only the Emperor demands cards'
        const victimFaction = STOCK.factionOf(use.pieceId)
        if (victimFaction === turnFactionId(state)) return 'Demand cards of another colour'
        const most = Math.min(
            3,
            state.handRoom(turnFactionId(state)),
            state.faction(victimFaction).handCount
        )
        if (use.demand > most) return 'You cannot demand that many'
    }
    return undefined
}

function checkAttackCard(state: HydratedZarcanaGameState, use: UseOf<UseKind.AttackCard>): Check {
    const space = targetOf(state, use.minionId)
    if (!state.board.territoryAt(space)) return 'There is no card there'
    if (use.regardless) {
        if (usedPower(power(state), UseKind.AttackCard) !== Power.Tower) {
            return 'Only the Tower destroys an occupied card'
        }
        return undefined
    }
    if (state.board.countAt(space) > 0) return 'Pyramids stand on that card'
    return undefined
}

function checkConvert(state: HydratedZarcanaGameState, use: UseOf<UseKind.Convert>): Check {
    if (use.pieceId === use.minionId) return 'A pyramid cannot convert itself'
    if (ownPiece(state, use.pieceId)) return 'Convert another colour'
    if (!inTarget(state, use.minionId, use.pieceId)) return 'That pyramid is not targeted'
    if (use.size > STOCK.sizeOf(use.pieceId)) return 'Replace it with one its size or smaller'
    if (state.board.freePiece(turnFactionId(state), use.size) === undefined) {
        return 'You have none of that size left'
    }
    return undefined
}

function checkPlaceInWasteland(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.PlaceInWasteland>
): Check {
    const space = { x: use.x, y: use.y }
    if (state.board.kindOf(space) !== SpaceKind.Wasteland) return 'Place it in the wasteland'
    if (state.board.countAt(space) > 0) return 'That wasteland is not empty'
    if (state.board.freePiece(turnFactionId(state), use.size) === undefined) {
        return 'You have none of that size left'
    }
    return undefined
}

// The minion's own space and the four beside it.
export function devilSpaces(minionSpace: Space): Space[] {
    return [spaceOf(minionSpace), ...neighbours(minionSpace)]
}

function checkReorientAround(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.ReorientAround>
): Check {
    const spaces = devilSpaces(minion(state, use.minionId))
    const ids = use.facings.map((change) => change.pieceId)
    if (new Set(ids).size !== ids.length) return 'Turn each pyramid once'
    for (const change of use.facings) {
        const piece = state.board.pyramid(change.pieceId)
        if (piece === undefined || !spaces.some((space) => sameSpace(space, piece))) {
            return 'That pyramid is out of reach'
        }
        if (!FACINGS.includes(change.facing)) return 'That is not a facing'
    }
    return undefined
}

function checkTrade(state: HydratedZarcanaGameState, use: UseOf<UseKind.Trade>): Check {
    if (use.factionId === turnFactionId(state)) return 'Trade with another player'
    if (!state.factions.some((faction) => faction.id === use.factionId)) return 'No such player'
    return undefined
}

export function drawLimit(state: HydratedZarcanaGameState, drawing: Power): number {
    const most = drawing === Power.Star ? 4 : HIGH_PRIESTESS_DRAWS
    const room = drawing === Power.Star ? most : state.handRoom(turnFactionId(state))
    return Math.min(most, room, state.drawableCount())
}

// The cards a draw takes at once: the Star's four together, the High Priestess's one at a
// time (drawing.ts).
export function drawAtOnce(state: HydratedZarcanaGameState, drawing: Power): number {
    const limit = drawLimit(state, drawing)
    return drawing === Power.HighPriestess ? Math.min(1, limit) : limit
}

function checkDraw(state: HydratedZarcanaGameState, use: UseOf<UseKind.Draw>): Check {
    if (use.count > drawAtOnce(state, power(state))) return 'You cannot draw that many'
    // The High Priestess's extra turn is worth taking without a card.
    if (use.count === 0 && power(state) !== Power.HighPriestess) return 'Draw at least one card'
    return undefined
}

// The cards on top of the discard pile, leaving out the card being used.
export function recallable(state: HydratedZarcanaGameState): number[] {
    const own = state.requireFrame().cardId
    return state.discard.filter((cardId) => cardId !== own).reverse()
}

export function recallLimit(state: HydratedZarcanaGameState): number {
    return Math.min(3, state.handRoom(turnFactionId(state)), recallable(state).length)
}

function checkRecall(state: HydratedZarcanaGameState, use: UseOf<UseKind.Recall>): Check {
    if (use.count > recallLimit(state)) return 'You cannot take back that many'
    return undefined
}

function checkTransport(state: HydratedZarcanaGameState, use: UseOf<UseKind.Transport>): Check {
    const from = spaceOf(minion(state, use.minionId))
    const to = { x: use.x, y: use.y }
    if (!isSpace(to) || sameSpace(from, to)) return 'Move the card to another space'
    if (state.board.countAt(to) > 0) return 'Move it to an empty space'
    const territory = state.board.territoryAt(from)
    assertExists(territory, 'The Moon is used from a card')
    const lifted = territory.layers.length === 1 ? from : undefined
    if (state.board.kindOf(to, lifted) === SpaceKind.Void) return 'Move it beside another card'
    return undefined
}

// The majors the World may take on: face up on top of a space, the World aside, and the
// Doppelganger while it stands for the World or for nothing.
export function copyable(state: HydratedZarcanaGameState): Space[] {
    return state.board.territories
        .filter((territory) => {
            const cardId = state.board.faceUpCard(territory)
            if (cardId === undefined || !(isMajor(cardId) || isExtraCard(cardId))) return false
            const copied = state.resolvePower(cardId, false).power
            return copied !== Power.World && copied !== Power.Doppelganger
        })
        .map(spaceOf)
}

function checkCopy(state: HydratedZarcanaGameState, use: UseOf<UseKind.Copy>): Check {
    if (!copyable(state).some((space) => sameSpace(space, use))) {
        return 'Copy a major arcana face up on the board'
    }
    return undefined
}

// ---------------------------------------------------------------------------------------------
// Applying

export function applyUse(state: HydratedZarcanaGameState, use: PowerUse): UseResult {
    const problem = checkUse(state, use)
    if (problem) throw Error(problem)
    const used = usedPower(power(state), use.kind)
    if (use.kind === UseKind.Copy) return applyCopy(state, use, used)
    const result = applyEffect(state, use, used)
    result.removed.push(...state.board.clearVoid())
    const minionAfter =
        result.swapped && result.swapped.from === use.minionId ? result.swapped.to : use.minionId
    if (use.kind === UseKind.Attack && use.combined) state.requireFrame().used += 1
    if (use.kind === UseKind.Draw && state.requireFrame().power === Power.HighPriestess) {
        const turn = state.currentTurn()
        turn.extraTurns += 1
        turn.barred.push(state.requireFrame().cardId)
        // Drawn one at a time: the rest are drawn after the power is used (drawing.ts).
        turn.drawing = { drawn: result.drawnCount ?? 0, priestess: true }
    }
    state.finishUse(minionAfter)
    return result
}

// Records the card face up at a space, for the history.
function nameCard(state: HydratedZarcanaGameState, space: Space, result: UseResult) {
    const card = state.board.faceUpCard(space)
    if (card !== undefined) result.card = card
}

function applyEffect(
    state: HydratedZarcanaGameState,
    use: Exclude<PowerUse, UseOf<UseKind.Copy>>,
    used: Power
): UseResult {
    const result: UseResult = { power: used, removed: [] }
    const factionId = turnFactionId(state)
    switch (use.kind) {
        case UseKind.Grow: {
            const piece = state.board.requirePyramid(use.pieceId)
            const larger = resized(STOCK.sizeOf(use.pieceId), 1)
            assertExists(larger, 'A pyramid that grows has a larger size')
            const to = state.board.freePiece(factionId, larger)
            assertExists(to, 'A larger pyramid is in the stash')
            state.board.swapPyramid(use.pieceId, { ...piece, id: to })
            result.swapped = { from: use.pieceId, to }
            nameCard(state, piece, result)
            return result
        }
        case UseKind.Clone: {
            const space = targetOf(state, use.minionId)
            const added = state.board.freePiece(factionId, use.size)
            assertExists(added, 'A pyramid of the size is in the stash')
            state.board.addPyramid({ id: added, ...space, facing: Facing.Up })
            result.added = added
            nameCard(state, space, result)
            return result
        }
        case UseKind.Move: {
            const piece = state.board.requirePyramid(use.minionId)
            result.from = spaceOf(piece)
            result.to = { x: use.x, y: use.y }
            piece.x = use.x
            piece.y = use.y
            piece.facing = Facing.Up
            nameCard(state, piece, result)
            return result
        }
        case UseKind.Build:
            return applyBuild(state, use, result)
        case UseKind.Attack:
            return applyAttack(state, use, result)
        case UseKind.AttackCard: {
            result.discarded = [state.discardTop(targetOf(state, use.minionId))]
            return result
        }
        case UseKind.Convert: {
            const victim = state.board.requirePyramid(use.pieceId)
            const added = state.board.freePiece(factionId, use.size)
            assertExists(added, 'A pyramid of the size is in the stash')
            result.removed.push({ ...victim })
            state.board.swapPyramid(use.pieceId, { ...victim, id: added, facing: Facing.Up })
            result.swapped = { from: use.pieceId, to: added }
            nameCard(state, victim, result)
            return result
        }
        case UseKind.DestroySpace: {
            const space = spaceOf(minion(state, use.minionId))
            for (const piece of state.board.pyramidsAt(space)) {
                result.removed.push(state.board.removePyramid(piece.id))
            }
            if (state.board.territoryAt(space)) result.discarded = [state.discardTop(space)]
            return result
        }
        case UseKind.PlaceInWasteland: {
            const added = state.board.freePiece(factionId, use.size)
            assertExists(added, 'A pyramid of the size is in the stash')
            state.board.addPyramid({ id: added, x: use.x, y: use.y, facing: Facing.Up })
            result.added = added
            return result
        }
        case UseKind.ReorientAround: {
            result.reoriented = use.facings.map((change) => {
                const piece = state.board.requirePyramid(change.pieceId)
                const before = { pieceId: piece.id, facing: piece.facing }
                piece.facing = change.facing
                return before
            })
            return result
        }
        case UseKind.Trade: {
            const own = state.faction(factionId)
            const other = state.faction(use.factionId)
            const ownCards = own.emptyHand()
            own.addToHand(other.emptyHand())
            other.addToHand(ownCards)
            result.tradedWith = use.factionId
            return result
        }
        case UseKind.Draw: {
            const drawn = state.drawCards(use.count)
            state.faction(factionId).addToHand(drawn)
            result.drawn = drawn
            result.drawnCount = drawn.length
            return result
        }
        case UseKind.Recall: {
            const cards = recallable(state).slice(0, use.count)
            state.takeFromDiscard(cards)
            state.faction(factionId).addToHand(cards)
            result.recalled = cards
            return result
        }
        case UseKind.Transport:
            return applyTransport(state, use, result)
    }
}

function applyBuild(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.Build>,
    result: UseResult
): UseResult {
    const space = targetOf(state, use.minionId)
    const faction = state.turnFaction()
    let cardId = use.cardId
    if (cardId !== undefined) faction.takeFromHand([cardId])
    else [cardId] = state.drawCards(1)
    assertExists(cardId, 'A card to build with')
    result.to = space
    if (result.power === Power.WheelOfFortune) {
        state.board.layCard(space, state.hideCard(cardId, faction.playerId))
        result.laidFaceDown = true
    } else {
        state.board.layCard(space, cardId)
        result.laid = cardId
    }
    return result
}

function applyAttack(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.Attack>,
    result: UseResult
): UseResult {
    const victim = state.board.requirePyramid(use.pieceId)
    nameCard(state, victim, result)
    const outcome = use.combined ? undefined : attackOutcome(state, use.minionId, use.pieceId)
    if (outcome === undefined || outcome.destroyed) {
        result.removed.push(state.board.removePyramid(use.pieceId))
    } else {
        state.board.swapPyramid(use.pieceId, { ...victim, id: outcome.to })
        result.swapped = { from: use.pieceId, to: outcome.to }
    }
    if (use.demand !== undefined) {
        state.tribute = {
            fromId: STOCK.factionOf(use.pieceId),
            toId: turnFactionId(state),
            count: use.demand
        }
        result.demanded = use.demand
    }
    return result
}

function applyTransport(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.Transport>,
    result: UseResult
): UseResult {
    const from = spaceOf(minion(state, use.minionId))
    const to = { x: use.x, y: use.y }
    const riders = state.board.pyramidsAt(from)
    nameCard(state, from, result)
    state.board.layCard(to, state.board.liftCard(from))
    for (const rider of riders) {
        rider.x = to.x
        rider.y = to.y
        rider.facing = Facing.Up
    }
    result.from = from
    result.to = to
    return result
}

function applyCopy(
    state: HydratedZarcanaGameState,
    use: UseOf<UseKind.Copy>,
    used: Power
): UseResult {
    const cardId = state.board.faceUpCard(use)
    assertExists(cardId, 'A face-up card to copy')
    state.copyCard(cardId)
    return { power: used, removed: [], copied: cardId }
}
