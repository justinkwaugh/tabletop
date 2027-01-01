import {
    type Character,
    feudumGuildOf,
    type HydratedFeudumGameState,
    locationKindOf,
    type MonsterId,
    regionOf,
    spaced,
    type SpaceId,
    titled
} from '@tabletop/feudum'
import {
    abandonedVessels,
    goodKinds,
    piecesOn,
    type AbandonedVessels,
    type GoodKind
} from './mapView.js'

export type SiteRole = 'ruler' | 'subject' | 'serf'

export interface SiteSeat {
    readonly playerId: string
    readonly name: string
}

export interface SiteMarker extends SiteSeat {
    readonly role: SiteRole
    readonly label: string
    readonly immune: boolean
}

export interface SitePawns extends SiteSeat {
    readonly characters: readonly Character[]
    readonly drunk: readonly boolean[]
    readonly label: string
}

export interface SiteMonster {
    readonly monster: MonsterId
    readonly seat?: SiteSeat
    readonly label: string
}

export interface SiteCard {
    readonly spaceId: SpaceId
    /** A space has no number to a player. */
    readonly place: string
    readonly markers: readonly SiteMarker[]
    readonly pawns: readonly SitePawns[]
    readonly monsters: readonly SiteMonster[]
    readonly landscape?: string
    readonly goods: readonly GoodKind[]
    readonly vessels: readonly AbandonedVessels[]
}

export const monsterName = (monster: MonsterId) => titled(spaced(monster))

/** R-4.1 */
export function siteCardOf(
    state: HydratedFeudumGameState,
    spaceId: SpaceId,
    nameOf: (playerId: string) => string
): SiteCard {
    const space = state.spaces[spaceId]
    const kind = locationKindOf(space.location)
    const feudumGuild = feudumGuildOf(space.location)
    const stands = `${titled(regionOf(spaceId))} ${feudumGuild ? `${feudumGuild} feudum` : kind}`
    const markers: SiteMarker[] = []
    if (space.ruler) {
        const { playerId } = space.ruler
        markers.push({
            role: 'ruler',
            playerId,
            name: nameOf(playerId),
            label: 'Ruler',
            immune: false
        })
        if (space.ruler.subject) {
            markers.push({
                role: 'subject',
                playerId,
                name: nameOf(playerId),
                label: 'Subject',
                immune: space.ruler.subjectImmune === true
            })
        }
    }
    if (space.serf) {
        const { playerId } = space.serf
        markers.push({
            role: 'serf',
            playerId,
            name: nameOf(playerId),
            label: 'Serf',
            immune: space.serf.immune === true
        })
    }
    const pieces = piecesOn(state, spaceId)
    const pawns = state.players.flatMap(({ playerId }): SitePawns[] => {
        const own = pieces.flatMap((piece) =>
            piece.kind === 'pawn' && piece.playerId === playerId ? [piece] : []
        )
        if (own.length === 0) {
            return []
        }
        const characters = own.map(({ character }) => character)
        return [
            {
                playerId,
                name: nameOf(playerId),
                characters,
                drunk: own.map(({ drunk }) => drunk),
                label: characters.map(titled).join(', ')
            }
        ]
    })
    const monsters = pieces.flatMap((piece): SiteMonster[] =>
        piece.kind === 'monster'
            ? [
                  {
                      monster: piece.monster,
                      ...(piece.playerId
                          ? { seat: { playerId: piece.playerId, name: nameOf(piece.playerId) } }
                          : {}),
                      label: monsterName(piece.monster)
                  }
              ]
            : []
    )
    const landscape = space.landscape ? state.tileLandscapes[space.landscape.tileId] : undefined
    return {
        spaceId,
        place: space.ruler ? `${stands}, ruled by ${nameOf(space.ruler.playerId)}` : stands,
        markers,
        pawns,
        monsters,
        ...(landscape ? { landscape: `${titled(landscape)} landscape` } : {}),
        goods: goodKinds(space.goods),
        vessels: abandonedVessels(space.vessels)
    }
}

const counted = (count: number, name: string) => (count > 1 ? `${count} ${name}` : name)

export function siteWordsOf(card: SiteCard): string {
    return [
        ...card.markers.map(
            ({ label, name, immune }) => `${label}: ${name}${immune ? ', immune' : ''}`
        ),
        ...card.pawns.map(({ name, label }) => `${name}: ${label}`),
        ...card.monsters.map(({ label, seat }) => (seat ? `${label}: ${seat.name}` : label)),
        ...(card.landscape ? [card.landscape] : []),
        ...(card.goods.length > 0
            ? [card.goods.map(({ good, count }) => `${count} ${good}`).join(', ')]
            : []),
        ...(card.vessels.length > 0
            ? [
                  `Abandoned: ${card.vessels
                      .map(({ vessel, count }) => counted(count, spaced(vessel)))
                      .join(', ')}`
              ]
            : [])
    ]
        .map((told) => `${told}.`)
        .join(' ')
}
