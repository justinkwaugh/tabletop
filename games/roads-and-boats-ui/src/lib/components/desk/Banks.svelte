<script lang="ts">
    import type { TileId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { shoresOf, sidesOf } from '$lib/model/shores.js'
    import Bank from './Bank.svelte'
    import BankSide from './BankSide.svelte'
    import River from './River.svelte'

    let { tile }: { tile: TileId } = $props()

    const session = getGameSession()
    const { cargo } = session

    // On a strip what the piece in hand cannot reach comes last, where it may run off the edge.
    const shores = $derived.by(() => {
        const all = shoresOf(session.gameState, session.land, tile)
        if (!session.compact || !cargo.hand) return all
        return all.toSorted((a, b) => Number(cargo.reaches(b)) - Number(cargo.reaches(a)))
    })
    // In the column three banks do not fit beside each other.
    const forked = $derived(
        !session.compact && shores.length > 2 && session.land.waters(tile).length === 1
            ? sidesOf(shores)
            : undefined
    )
    const choosable = $derived(
        cargo.open && shores.filter((shore) => cargo.reaches(shore)).length > 1
    )
</script>

{#if forked}
    <div class="forked">
        <div class="course"><River arm={forked.arm} /></div>
        <BankSide shores={forked.west} {choosable} />
        <BankSide shores={forked.east} {choosable} />
    </div>
{:else}
    <div class="banks">
        {#each shores as shore, index (shore.places[0])}
            {#if index > 0}<River />{/if}
            <Bank {shore} {choosable} rows={choosable && shore.piles.length < 3 ? 1 : 2} />
        {/each}
    </div>
{/if}

<style>
    .banks {
        display: flex;
        flex: 1;
        align-items: stretch;
        min-width: 0;
        overflow: auto hidden;
        scrollbar-width: none;
    }

    .forked {
        position: relative;
        display: grid;
        flex: none;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 36px;
    }

    .course {
        position: absolute;
        inset: 0;
        display: grid;
    }

    .course :global(.river) {
        width: auto;
    }

    :global(.rb-plot) .banks {
        flex: none;
    }
</style>
