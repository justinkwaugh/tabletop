import { untrack } from 'svelte'
import type { FeudumGameSession } from '$lib/model/session.svelte.js'
import { InPlace, type GuildSlide } from '$lib/model/guildSlide.js'

export function slideForThePick(session: FeudumGameSession, into: GuildSlide): () => void {
    return $effect.root(() => {
        // An effect, since it stands in for the table's own attachment with no element to attach to: the
        // slide follows the session's value, which no event, binding or mount tells of, and a $derived
        // may not call the session.
        $effect(() => {
            const sides = session.guildSides
            untrack(() =>
                session.slideGuilds(
                    sides
                        ? { west: sides.west ? into.west : 0, east: sides.east ? into.east : 0 }
                        : InPlace
                )
            )
        })
    })
}
