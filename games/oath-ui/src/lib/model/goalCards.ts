import { OathType } from '@tabletop/oath'
import { goalCardImage } from '$lib/images/tileImages.js'
import { GoalKind, SUCCESSOR_KINDS, oathGoalKind } from '$lib/model/goalBoard.js'
import { oathName } from '$lib/model/names.js'

/** One printed goal card: the Oathkeeper goal on top, the Successor goal below (R-2.10, R-3.3.1). */
export type GoalCard = {
    oathType: OathType
    imageSrc: string
    /** "This game" on the sworn Oath's card, its Oath's name on the others. */
    tag: string
    /** The card's words: its Oath and both its goals. */
    alt: string
    thisGame: boolean
}

/** The other Oaths follow the sworn one in this order. */
const ORDER: readonly OathType[] = [
    OathType.Supremacy,
    OathType.Protection,
    OathType.Devotion,
    OathType.ThePeople
]

const TAGS: Record<OathType, string> = {
    [OathType.Supremacy]: 'Supremacy',
    [OathType.Protection]: 'Protection',
    [OathType.Devotion]: 'Devotion',
    [OathType.ThePeople]: 'The People'
}

/** What a goal's seat does, as the card prints it. */
const GOAL_WORDS: Record<GoalKind, string> = {
    [GoalKind.Sites]: 'rules the most sites',
    [GoalKind.RelicsAndBanners]: 'holds the most relics and banners',
    [GoalKind.PeoplesFavor]: "holds the People's Favor",
    [GoalKind.DarkestSecret]: 'holds the Darkest Secret',
    [GoalKind.GrandScepter]: 'holds the Grand Scepter'
}

function cardOf(oathType: OathType, thisGame: boolean): GoalCard {
    const oath = `Oath of ${oathName(oathType)}${thisGame ? ', this game' : ''}`
    const oathkeeper = GOAL_WORDS[oathGoalKind(oathType)]
    const successor = GOAL_WORDS[SUCCESSOR_KINDS[oathType]]
    return {
        oathType,
        imageSrc: goalCardImage(oathType),
        tag: thisGame ? 'This game' : TAGS[oathType],
        alt: `${oath}: Oathkeeper ${oathkeeper}; Successor ${successor}`,
        thisGame
    }
}

/** The four goal cards, the sworn Oath's first, so any seat can read every Oath's two goals. */
export function goalCards(sworn: OathType): GoalCard[] {
    return [
        cardOf(sworn, true),
        ...ORDER.filter((oathType) => oathType !== sworn).map((oathType) => cardOf(oathType, false))
    ]
}
