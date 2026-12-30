<script lang="ts">
    import { tileDefinition, type TileId } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import TileArt from '../ui/TileArt.svelte'

    let { tiles, size }: { tiles: readonly TileId[]; size: number } = $props()

    const session = getGameSession()
</script>

<div class="rack" role="group" aria-label="Your tiles">
    {#each tiles as tileId (tileId)}
        <button
            type="button"
            aria-pressed={session.tile === tileId}
            aria-label={tileDefinition(tileId).name}
            title={tileDefinition(tileId).name}
            onclick={() => session.takeTile(tileId)}><TileArt {tileId} {size} /></button
        >
    {/each}
</div>

<style>
    .rack {
        display: flex;
        flex: none;
        gap: 6px;
        padding: 4px 2px;
    }

    button {
        display: block;
        border-radius: 8px;
        line-height: 0;
        filter: drop-shadow(0 3px 0 #b9b19b);
        touch-action: manipulation;
    }

    button[aria-pressed='true'] {
        translate: 0 -4px;
        filter: drop-shadow(2px 2px 0 var(--cn-gold)) drop-shadow(-2px -2px 0 var(--cn-gold))
            drop-shadow(2px -2px 0 var(--cn-gold)) drop-shadow(-2px 2px 0 var(--cn-gold))
            drop-shadow(1px 1px 0 var(--cn-ink)) drop-shadow(-1px -1px 0 var(--cn-ink));
    }

    button:focus-visible {
        outline: 3px solid var(--cn-hole);
    }

    @media (hover: hover) {
        button:not([aria-pressed='true']):hover {
            translate: 0 -2px;
        }
    }
</style>
