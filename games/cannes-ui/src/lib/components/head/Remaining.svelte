<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { brief = false }: { brief?: boolean } = $props()

    // How far off the end is. The tiles count wherever they lie: discards are shuffled back in.
    const session = getGameSession()
    const tiles = $derived(session.tilesLeft)
    const cigars = $derived(session.gameState.cigarsLeft())
</script>

<p class:brief title="The game ends when the last tile is laid or the last cigar is placed.">
    <span><b>{tiles}</b>{tiles === 1 ? 'tile' : 'tiles'}{brief ? '' : ' left'}</span>
    <span><b>{cigars}</b>{cigars === 1 ? 'cigar' : 'cigars'}{brief ? '' : ' left'}</span>
    {#if brief}<span class="left">left</span>{/if}
</p>

<style>
    p {
        display: grid;
        gap: 1px;
        align-content: center;
        margin: 0;
        font: 600 16px/21px var(--cn-body);
        white-space: nowrap;
        color: var(--cn-light);
    }

    .brief {
        gap: 0;
        font-size: 14px;
        line-height: 16px;
    }

    .brief b {
        min-width: 15px;
        margin-right: 4px;
    }

    .left {
        padding-left: 19px;
    }

    b {
        display: inline-block;
        min-width: 19px;
        margin-right: 5px;
        font-weight: 700;
        text-align: right;
    }
</style>
