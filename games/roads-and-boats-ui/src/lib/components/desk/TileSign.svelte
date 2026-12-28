<script lang="ts">
    import { holdsShows, tileOf, type TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { groundName } from '$lib/words/landWords.js'
    import Home from '../ui/Home.svelte'
    import ShowFrames from '../ui/ShowFrames.svelte'
    import Sign from './Sign.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()

    const host = $derived(
        session.gameState.players.find(({ home }) => home !== undefined && tileOf(home) === tile)
    )
</script>

<Sign
    >{groundName(session.gameState, session.land, tile)}{#if session.production.isSpent(tile)}<small
            >done for this turn</small
        >{/if}{#if host}<Home
            playerId={host.playerId}
            size={23}
        />{#if holdsShows(session.gameState)}<ShowFrames hostId={host.playerId} />{/if}{/if}</Sign
>

<style>
    small {
        font-size: 14px;
        font-weight: 700;
        color: var(--rb-quiet);
    }
</style>
