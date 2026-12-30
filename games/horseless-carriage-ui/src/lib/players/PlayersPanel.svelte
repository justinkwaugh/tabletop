<script lang="ts">
    import { flip } from 'svelte/animate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Poster from './Poster.svelte'

    // The companies' posters, in engineering order from the top.
    let { onvisit }: { onvisit: () => void } = $props()
    const session = getGameSession()
</script>

<ol style:--count={session.gameState.players.length} aria-label="Players in engineering order">
    {#each session.gameState.inEngineeringOrder() as player (player.playerId)}
        <li animate:flip={{ duration: 350 }}><Poster {player} {onvisit} /></li>
    {/each}
</ol>

<style>
    ol {
        --gap: 11px;
        display: flex;
        flex-direction: column;
        gap: var(--gap);
        margin: 0;
        padding: 12px;
        list-style: none;
    }

    /* All of them fit the column as long as that leaves each one readable. */
    li {
        container: poster / size;
        flex: none;
        height: clamp(
            96px,
            calc((100cqh - 24px - var(--gap) * (var(--count) - 1)) / var(--count)),
            134px
        );
    }
</style>
