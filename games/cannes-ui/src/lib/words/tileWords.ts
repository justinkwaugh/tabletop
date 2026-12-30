import {
    CIGAR_COUNT,
    hasPhone,
    PEOPLE_PER_CIGAR,
    POPULARITY_MAX,
    Role,
    type TileDefinition
} from '@tabletop/cannes'
import { counted, stockWords, withArticle } from './itemWords.js'

const ROLES: Record<Role, string> = {
    [Role.Golf]: `Turns ${PEOPLE_PER_CIGAR} people into a cigar, placed at once anywhere on your network. Everybody can use it. The tenth of the ${CIGAR_COUNT} cigars ends the game.`,
    [Role.Reviewer]: `For a beer, one kind of movie rises by 1 at the box office, to ${POPULARITY_MAX} at most.`,
    [Role.Agent]: 'Lets you lay one more tile in each of your turns.'
}

const PHONE = 'Its phone line joins your rods, but to use the tile you need a rod on it.'

export function tileWords(tile: TileDefinition): string {
    const { recipe, supply, role, invitations } = tile
    if (recipe) {
        return `Makes ${withArticle(recipe.output)} from ${stockWords(recipe.inputs)}, as often as you like.`
    }
    const goods = supply && `Gives you ${counted(supply.good, supply.amount)} each turn.`
    if (invitations) {
        const doors =
            invitations.length === 0
                ? 'Reached only through the party tiles beside it.'
                : `Rods come in at the ${invitations.length === 1 ? 'invitation' : 'invitations'} only. Adjoining party tiles are one party.`
        return [goods, doors].filter(Boolean).join(' ')
    }
    if (role) return hasPhone(tile) ? `${ROLES[role]} ${PHONE}` : ROLES[role]
    return goods ?? ''
}

export const CANNES_WORDS =
    'Reach Cannes with your network to release your movies here. All that you release together earn what the box office says, then each lowers its kind by 1.'
