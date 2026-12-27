<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
    const { wonder } = session

    // Each brick of a turn costs one good more than the one before.
    const prices = $derived([0, 1, 2].map((more) => wonder.cost + more))
</script>

<ol aria-label="What bricks cost">
    {#each prices as price, index (price)}
        <li class:now={index === 0}>
            <i style:background={index === 0 ? session.colorOf(session.me?.playerId) : undefined}
            ></i>
            {price}
            {price === 1 ? 'good' : 'goods'}
        </li>
    {/each}
</ol>

<style>
    ol {
        display: flex;
        gap: 2px;
        margin: 0;
        padding: 0;
        list-style: none;
    }

    li {
        display: grid;
        justify-items: center;
        gap: 4px;
        min-width: 58px;
        padding: 5px 5px 4px;
        border-radius: 4px;
        font: 900 16px/1 var(--rb-cut);
        white-space: nowrap;
        color: var(--rb-off);
    }

    .now {
        color: var(--rb-paper);
        background: var(--rb-ink);
    }

    i {
        width: 40px;
        height: 18px;
        border: 2px solid currentColor;
        border-radius: 3px;
    }

    .now i {
        border-color: #fff;
    }
</style>
