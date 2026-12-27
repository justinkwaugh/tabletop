<script lang="ts">
    import type { Deed } from '$lib/history/deeds.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CanalIcon from './CanalIcon.svelte'
    import DistrictIcon from './DistrictIcon.svelte'
    import MaskIcon from './MaskIcon.svelte'
    import PieceIcon from './PieceIcon.svelte'
    import PilliIcon from './PilliIcon.svelte'

    // A turn's deeds in order, each a word and its pieces, which stay together as the line wraps.
    let { deeds, playerId }: { deeds: Deed[]; playerId: string } = $props()

    const session = getGameSession()
    const fill = $derived(session.playerFill(playerId))
</script>

<span class="deeds">
    {#each deeds as deed, index (index)}
        <span class="deed">
            {deed.verb}
            {#if deed.kind === 'pieces'}
                {#each deed.pieces as { piece, count } (piece)}
                    <span class="piece" class:temple={typeof piece === 'number'}>
                        {#if piece === 'single' || piece === 'double'}
                            <CanalIcon double={piece === 'double'} height={15} />
                        {:else if piece === 'token'}
                            <MaskIcon size={27} />
                        {:else}
                            <PieceIcon {piece} {fill} size={32} />
                        {/if}
                        {#if count > 1}<b>×{count}</b>{/if}
                    </span>
                {/each}
            {:else if deed.kind === 'move'}
                <span class="piece cost">for <b>{deed.cost}</b><MaskIcon size={21} /></span>
            {:else}
                <span class="piece"
                    ><DistrictIcon tokenId={deed.tokenId} size={29} /><b>+{deed.points}</b></span
                >
                {#each deed.visitors as visitor (visitor.playerId)}
                    <span class="piece visitor"
                        ><PilliIcon fill={session.playerFill(visitor.playerId)} size={26} /><b
                            >+{visitor.points}</b
                        ></span
                    >
                {/each}
            {/if}
        </span>
    {/each}
</span>

<style>
    .deeds {
        display: flex;
        flex-wrap: wrap;
        gap: 1px 14px;
    }

    .deed,
    .piece {
        display: inline-flex;
        align-items: center;
        white-space: nowrap;
    }

    .deed {
        gap: 6px;
        min-height: 31px;
    }

    .piece {
        gap: 3px;
    }

    /* Drawn in a square as wide as the tallest temple is high: take in the room at its sides. */
    .temple {
        margin: 0 -4px;
    }

    .cost {
        margin-left: -2px;
    }

    .visitor {
        gap: 0;
        margin-left: -2px;
    }
</style>
