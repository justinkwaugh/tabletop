<script lang="ts">
    import type { PlaceId } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { byWorth } from '$lib/model/worth.js'
    import { holderName } from '$lib/words/landWords.js'
    import Holder from '../ui/Holder.svelte'
    import LoadPile from './LoadPile.svelte'

    // The transporters whose goods the chosen one can take, on `places` when given.
    let { places }: { places?: readonly PlaceId[] } = $props()

    const session = getGameSession()
    const { cargo } = session

    const size = $derived(session.compact ? 44 : 48)
    const here = $derived(
        cargo.fellows.filter(
            ({ holder }) => !places || places.includes(session.gameState.transporter(holder).place)
        )
    )
</script>

{#each here as { holder, goods } (holder)}
    {@const name = holderName(session.gameState, holder)}
    <div class="fellow" role="group" aria-label={name}>
        <button
            type="button"
            aria-label="Choose {name}"
            onclick={() => cargo.take(session.gameState.transporter(holder))}
            ><Holder {holder} width={46} /></button
        >
        <div class="load">
            {#each byWorth(goods) as { good, count } (good)}
                <LoadPile from={holder} {good} {count} {size} />
            {/each}
        </div>
    </div>
{/each}

<style>
    .fellow {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        gap: 6px;
        padding: 6px 8px 12px;
    }

    button {
        touch-action: manipulation;
    }

    button:focus-visible {
        outline: 3px solid #fff;
        outline-offset: 2px;
        border-radius: 6px;
    }

    .load {
        display: grid;
        grid-auto-columns: 44px;
        grid-auto-flow: column;
        gap: 12px 13px;
    }

    :global(.rb-plot) .fellow {
        padding: 10px 12px 8px;
    }

    :global(.rb-plot) .load {
        grid-auto-columns: 48px;
    }
</style>
