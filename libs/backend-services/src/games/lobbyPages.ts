import {
    compareListings,
    isAfterCursor,
    listingCursor,
    listingMatches,
    mergeSeatChoices,
    type Game,
    type LobbyListing,
    type LobbyPageOptions,
    type LobbyScope,
    type LobbySummary,
    type PagedLobbyList
} from '@tabletop/common'

export type LobbyPageRequest = LobbyPageOptions & { list: PagedLobbyList }

/** Which Lobby is read, the Game Titles its reader may see, and the cache build its ETag named. */
export type LobbyRead = { scope: LobbyScope; titleIds: readonly string[]; build: string }

export type LobbyPagePlan = { gameIds: string[]; total: number; next?: string }

export function lobbySummary(
    listings: readonly LobbyListing[],
    open: readonly Game[],
    titleIds: ReadonlySet<string>
): LobbySummary {
    const shown = listings.filter((listing) => titleIds.has(listing.typeId))
    const inProgress = shown.filter((listing) => listing.list === 'inProgress')
    const inProgressCounts: Record<string, number> = {}
    for (const { typeId } of inProgress)
        inProgressCounts[typeId] = (inProgressCounts[typeId] ?? 0) + 1
    return {
        open: open.filter((game) => titleIds.has(game.typeId)),
        inProgressCounts,
        seats: {
            inProgress: mergeSeatChoices(inProgress.map((listing) => listing.seats)),
            finished: mergeSeatChoices(
                shown
                    .filter((listing) => listing.list === 'finished')
                    .map((listing) => listing.seats)
            )
        }
    }
}

export function lobbyPagePlan(
    listings: readonly LobbyListing[],
    titleIds: ReadonlySet<string>,
    { list, filter, after, limit }: LobbyPageRequest
): LobbyPagePlan {
    const matching = listings
        .filter(
            (listing) =>
                listing.list === list &&
                titleIds.has(listing.typeId) &&
                listingMatches(listing, filter)
        )
        .sort(compareListings)
    const remaining = after ? matching.filter((listing) => isAfterCursor(listing, after)) : matching
    const page = remaining.slice(0, limit)
    const last = page.at(-1)
    return {
        gameIds: page.map((listing) => listing.id),
        total: matching.length,
        ...(last && remaining.length > page.length ? { next: listingCursor(last) } : {})
    }
}
