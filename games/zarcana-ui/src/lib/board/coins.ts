import {
    type IconDrawing,
    type IconPart,
    LINE,
    outlined,
    placed,
    POWER_TINTS,
    ROD_SPRIG_PARTS,
    roundRect,
    SUIT_ICONS,
    SWORD_UPRIGHT,
    type TitleCoin
} from '@tabletop/card-territory-ui'
import { TRACED_STICKERS } from './tracedStickers.js'

const { cup: CUP, rod: ROD, coin: COIN, sword: SWORD } = SUIT_ICONS

// A sticker's drawing as traced from the rulebook (scripts/trace-stickers.py), filled in ink: the
// stickers drawn in perspective, the table's cards lying back and the pyramids standing on them.
// The stickers' lines are finer than the coins' own and fade out at the size of a coin on the
// board, so each traced shape is edged in ink besides, thickening every line by about a fifth of
// a coin unit (less for the Hanged Man's fine hatching, which would clog). The width is in the
// trace's own units, some 170 to the coin's one, which the coin's line scale thins by a quarter.
const TRACED_WEIGHT = 40

function traced(name: keyof typeof TRACED_STICKERS, weight = TRACED_WEIGHT): IconPart {
    const { d, transform } = TRACED_STICKERS[name]
    return { d, fill: 'ink', stroke: 'ink', width: weight, transform }
}

// A drawing turned `angle` degrees about `x,y`.
function turned(drawing: IconDrawing, angle: number, x: number, y: number): IconDrawing {
    return drawing.map((part) => ({
        ...part,
        transform: `rotate(${angle} ${x} ${y})${part.transform ? ` ${part.transform}` : ''}`
    }))
}

// The rod with its sprig on its other side, lower down, the leaves hanging: the first of the
// Chariot's two rods, as the sticker draws them. The stick itself is the same.
const ROD_LEAVES_DOWN: IconDrawing = [
    ...ROD.slice(0, ROD_SPRIG_PARTS).map((part) => ({
        ...part,
        // Turned to hang from the stick's other side, and out from behind it.
        transform: 'translate(-0.7 0.35) rotate(180 11.8 11.3)'
    })),
    ...ROD.slice(ROD_SPRIG_PARTS)
]

// One of Death's two swords, turned `angle` degrees about a point near its tip, so the two cross
// high on their blades and their hilts spread wide apart at the foot, as the sticker crosses them.
function crossedSword(angle: number): IconDrawing {
    return turned(placed(SWORD_UPRIGHT, 0.8, 0, 0.8), angle, 12, 8)
}

// A mirror's frame standing, with a figure's head and shoulders within it, facing `facing` (1
// right, -1 left): the Doppelganger's two likenesses.
function likeness(x: number, facing: 1 | -1): IconPart[] {
    const round = (value: number) => Math.round(value * 100) / 100
    const at = (dx: number) => round(x + dx * facing)
    const head =
        `M${x} 8 C${at(1.8)} 8 ${at(2.4)} 9.1 ${at(2.2)} 10.4 L${at(2.8)} 11.3 L${at(2.1)} 11.5 ` +
        `C${at(2)} 12.6 ${at(1.1)} 13.2 ${x} 13 C${at(-1.7)} 13 ${at(-2.2)} 11.5 ${at(-2.2)} 10.4 ` +
        `C${at(-2.2)} 9.1 ${at(-1.5)} 8 ${x} 8 Z`
    return [
        {
            d: roundRect(round(x - 3.6), 5.4, 7.2, 13.2, 3.4),
            fill: 'paper',
            stroke: 'ink',
            width: LINE
        },
        outlined(head, '#cfc4b0'),
        outlined(
            `M${round(x - 3.2)} 18.2 C${round(x - 3)} 15.4 ${round(x - 1.8)} 14 ${x} 14 ` +
                `C${round(x + 1.8)} 14 ${round(x + 3)} 15.4 ${round(x + 3.2)} 18.2 Z`,
            '#cfc4b0'
        )
    ]
}

// The coins of Zarcana's own majors and extra cards, as its rulebook's stickers draw them, where no
// shared coin does what they do: the suits' own drawings within them where the stickers have them.
export const ZARCANA_COINS = {
    // The Lovers: a pyramid of any size set down by a card, in the wasteland, marked by a burst.
    wasteland: { drawing: [traced('lovers')] },
    // The Hanged Man: the space destroyed, a mushroom cloud.
    destroySpace: { drawing: [traced('hanged', 25)] },
    // The Fool: two cards turned over, unknown, played one after the other.
    playTwice: { drawing: [traced('fool')] },
    // The Magician: a card drawn off the pile, then any of the four suits, set along the coin's
    // foot close to its rim, with the same gap from each outline to the next.
    drawWild: {
        drawing: [
            ...placed([traced('drawing')], 0.64, -0.55, -4.12),
            ...placed(ROD, 0.36, -7.84, 4.39, POWER_TINTS.rod),
            ...placed(CUP, 0.348, -3.38, 5.81, POWER_TINTS.cup),
            ...placed(COIN, 0.324, 2.02, 6.8, POWER_TINTS.coin),
            ...turned(placed(SWORD, 0.372, 7.1, 3.76, POWER_TINTS.sword), -27, 19.1, 15.76)
        ]
    },
    // Judgement: up to three cards back from the top of the discard pile, the arrows round.
    resurrect: { drawing: [traced('judgement')] },
    // The High Priestess: two cards drawn off the pile, and the turn again, round its foot.
    drawAgain: { drawing: [traced('priestess')] },
    // The Star: four cards drawn off the pile.
    drawFour: { drawing: [traced('star')] },
    // The Emperor: a sword's attack, and cards demanded, up to three: the hand taking the card,
    // the sword over it.
    swordDemand: { drawing: [traced('emperor'), ...placed(SWORD, 0.82, 3.8, 2.4)], suit: 'sword' },
    // The Chariot: a rod twice, side by side, their leaves turned away from each other.
    rodTwice: {
        drawing: [
            ...turned(placed(ROD_LEAVES_DOWN, 0.74, -2.6, 0.5), 12, 9.4, 12.5),
            ...turned(placed(ROD, 0.74, 2.6, -0.5), 12, 14.6, 11.5)
        ],
        suit: 'rod'
    },
    // Strength: a cup twice.
    cupTwice: {
        drawing: [...placed(CUP, 0.58, -3.4, -2.8), ...placed(CUP, 0.58, 3.4, 2.8)],
        suit: 'cup'
    },
    // Death: a sword twice, crossed high on their blades, their hilts spread at the foot.
    swordTwice: { drawing: [...crossedSword(33), ...crossedSword(-33)], suit: 'sword' },
    // Temperance: built where the limits would bar it: three pyramids on a card, the pentacle
    // beside them, and the card laid under another's.
    coinUnlimited: { drawing: [traced('temperance'), ...placed(COIN, 0.4, 5, -5.4)], suit: 'coin' },
    // The Wheel of Fortune: a territory laid hidden, a question on it.
    hiddenTerritory: { drawing: [traced('wheel')] },
    // The Devil: the pyramids of a space and the four beside it, each turned any way.
    reorientNeighbours: { drawing: [traced('devil')] },
    // The Tower: a territory struck down by lightning, whoever stands on it.
    destroyTerritory: { drawing: [traced('tower')] },
    // The Moon: a territory, with its pyramids, carried off from among the others.
    transport: { drawing: [traced('moon')] },
    // The Sun: a card from the hand laid as a territory.
    buildFromHand: { drawing: [traced('sun')] },
    // The Empress: pyramids crowding a card, past the limit of three, and the cup.
    cupLimitless: { drawing: [traced('empress'), ...placed(CUP, 0.42, 4.8, -4.6)], suit: 'cup' },
    // The Hermit: a pyramid gone anywhere beside it, the rod lying over them.
    rodLimitless: {
        drawing: [traced('hermit'), ...turned(placed(ROD, 0.6, 1.6, -6), -32, 13.6, 6)],
        suit: 'rod'
    },
    // The Doppelganger: a likeness in a mirror, the last card discarded taken on.
    mimicDiscard: { drawing: [...likeness(7.8, 1), ...likeness(16.2, -1)] }
} satisfies Record<string, TitleCoin>
