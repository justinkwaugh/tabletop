// What the action panel asks at each stage of a power, after its card's name and coin, the same
// words for the same deed in every title. The coin shows only which power it is, so each prompt
// says what the power does.
export interface PowerPrompts {
    // Which of your pyramids acts, when more than one can.
    minion: string
    // What it acts on: what the power does, in short.
    target: string
    // The same, when a card in the hand or discards may be tapped instead, which the panel adds
    // with what that card does.
    targetOrCard?: string
    // The same, when only pyramids are marked on the board, or only territories; the verb to
    // name the one territory marked with, and the verb for what is already at its lowest level
    // (a small pyramid, a pip card), which a sword destroys rather than shrinks.
    pyramid?: string
    territory?: string
    verb?: string
    lowest?: string
    // The space a moved or sent pyramid ends on.
    where: string
    // Several ways to act on the target, offered as buttons; a single one goes unprompted.
    how: string
    // The verbs of a power that acts on the minion itself or on what it targets: which of these
    // the prompt names follows what is marked ("send a minion, or a territory a minion targets").
    reach?: { self: string; others: string }
    // Whether the minion is already chosen, and so spoken of as the player's own.
    chosen?: boolean
    // The target prompts once the minion is chosen first (Auto-pick minions off), where they
    // differ from those for every minion's targets at once.
    minionFirst?: Partial<Pick<PowerPrompts, 'target' | 'pyramid' | 'territory'>>
}

// What the panel says between a power's prompts, the same in every title.
export const ASK = {
    facing: 'choose which way it points',
    nothing: 'nothing it can do here',
    standUp: 'choose a minion to stand up',
    suit: 'choose a suit',
    turnOver: 'turn over and play from the deck',
    which: 'choose a minion'
}

const upTo = (most: number) => (most === 1 ? '1' : `up to ${most}`)

// Judgement's taking cards back: over the cards themselves, which cover the prompt on a phone, so
// naming it; and in the prompt, which has named it, and is short to keep to two lines on a phone on
// its side.
export const TAKE_BACK = {
    title: (most: number) => `Judgement: take ${upTo(most)}`,
    fromPile: (most: number) => `take ${upTo(most)} from the discard pile`,
    fromTop: (most: number) => `take ${upTo(most)} off the discard pile`
}

// The minion using a power is chosen in the same words for every power: the card's name and coin
// before them say what it will do.
export const GENERIC_PROMPTS: PowerPrompts = {
    minion: 'choose a minion',
    target: 'choose a target',
    where: 'choose where it goes',
    how: 'choose what to do'
}

// The prompts of powers doing the same in more than one title.
export const SHARED_PROMPTS = {
    // A sword: shrinking what it attacks, or destroying what is at its lowest.
    attack: {
        minion: GENERIC_PROMPTS.minion,
        target: 'shrink a pyramid or territory',
        pyramid: 'shrink a pyramid',
        territory: 'shrink a territory',
        verb: 'shrink',
        lowest: 'destroy',
        where: GENERIC_PROMPTS.where,
        how: 'choose how far to shrink it'
    },
    // A rod: a minion moved, or what it targets pushed.
    move: {
        minion: GENERIC_PROMPTS.minion,
        target: 'move a minion, or push what a minion targets',
        reach: { self: 'move', others: 'push' },
        where: 'choose where it moves',
        how: 'choose how far to move it'
    },
    // A grown pyramid or territory.
    grow: {
        minion: GENERIC_PROMPTS.minion,
        target: 'grow a pyramid or territory',
        pyramid: 'grow a pyramid',
        territory: 'grow a territory',
        verb: 'grow',
        where: GENERIC_PROMPTS.where,
        how: 'choose how to grow it'
    },
    // An enemy pyramid replaced by one of the player's own: the Hierophant.
    replace: {
        ...GENERIC_PROMPTS,
        target: 'replace an enemy pyramid a minion targets',
        minionFirst: { target: 'replace an enemy pyramid your minion targets' }
    },
    // Cards taken back from the discards: Judgement. Nothing to aim at: the cards show
    // over the pile.
    recall: { ...GENERIC_PROMPTS, target: '' },
    // Another major's powers taken on: the World.
    copy: { ...GENERIC_PROMPTS, target: 'copy another major' }
} satisfies Record<string, PowerPrompts>

// The prompts for a power, for its targets offered at once or after the minion is chosen.
export function withMinionFirst(prompts: PowerPrompts, minionFirst: boolean): PowerPrompts {
    return minionFirst ? { ...prompts, ...prompts.minionFirst, chosen: true } : prompts
}

// "move a minion, or push a pyramid a minion targets", with only what is marked.
function reachPrompt(
    { self, others }: { self: string; others: string },
    marked: Marked,
    chosen: boolean
) {
    const acted = marked.others
        ? marked.territories
            ? 'a pyramid or territory'
            : 'a pyramid'
        : marked.territories
          ? 'a territory'
          : undefined
    const itself = marked.minions ? `${self} ${chosen ? 'your' : 'a'} minion` : undefined
    if (acted === undefined) return itself
    const targeting = !chosen ? 'a minion targets' : itself ? 'it targets' : 'your minion targets'
    const reached = `${others} ${acted} ${targeting}`
    return itself === undefined ? reached : orCard(itself, reached)
}

// What the board marks: pyramids (minions able to act on themselves, or others) and territories,
// whether every pyramid marked is at its lowest level (small), and the one territory marked, named ("the Ten of Swords"), and whether it is
// (a pip card).
export type Marked = {
    pyramids: boolean
    territories: boolean
    minions?: boolean
    others?: boolean
    lowestPyramids?: boolean
    named?: string
    lowestTerritory?: boolean
}

// What the board's marks ask: a power's target, said of pyramids or territories alone where only
// those are marked, naming the territory where one is marked, and a sword's blow on what is at
// its lowest level said as destroying it.
export function boardPrompt(asks: PowerPrompts, marked: Marked): string {
    const { pyramids, territories, named } = marked
    const reached = asks.reach && reachPrompt(asks.reach, marked, asks.chosen === true)
    if (reached !== undefined) return reached
    const verbOf = (lowest?: boolean) => (lowest && asks.lowest) || asks.verb
    const onPyramid = verbOf(marked.lowestPyramids)
    const onTerritory = verbOf(marked.lowestTerritory)
    if (territories && named && onTerritory) {
        if (!pyramids) return `${onTerritory} ${named}`
        return onPyramid === onTerritory
            ? `${onPyramid} a pyramid or ${named}`
            : `${onPyramid} a pyramid or ${onTerritory} ${named}`
    }
    if (pyramids && !territories) {
        return onPyramid && asks.pyramid ? `${onPyramid} a pyramid` : (asks.pyramid ?? asks.target)
    }
    if (territories && !pyramids) return asks.territory ?? asks.target
    // Every pyramid destroyed, whatever the territories suffer.
    if (territories && marked.lowestPyramids && asks.lowest && asks.territory) {
        const [verb, ...territory] = asks.territory.split(' ')
        return verb === asks.lowest
            ? `${verb} a pyramid or ${territory.join(' ')}`
            : orCard(`${asks.lowest} a pyramid`, asks.territory)
    }
    return asks.target
}

// A prompt for the board's targets and a card's use together, the card's verb left out where
// both share it: "shrink a pyramid, or the Queen of Cups into a card from hand".
export function orCard(board: string, card: string): string {
    const [verb, ...rest] = card.split(' ')
    const shared = verb !== undefined && rest.length > 0 && board.startsWith(`${verb} `)
    return `${board}, or ${shared ? rest.join(' ') : card}`
}
