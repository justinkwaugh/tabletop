<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { CardFlights } from './cardFlights.svelte.js'

    let {
        flights,
        card,
        back
    }: {
        flights: CardFlights
        card: Snippet<[cardId: string]>
        back: Snippet
    } = $props()
</script>

{#if flights.cards.length > 0}
    <div class="flights" aria-hidden="true">
        {#each flights.cards as flying (flying.key)}
            <div
                class="flying"
                style:left="{flying.left}px"
                style:top="{flying.top}px"
                style:--card-w="{flying.width}px"
                {@attach flights.attach(flying.key)}
            >
                {#if flying.cardId !== undefined}
                    {@render card(flying.cardId)}
                {:else}
                    {#each { length: flying.count ?? 1 }, index (index)}
                        <div class="packet-back" style:--i={index}>{@render back()}</div>
                    {/each}
                {/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .flights {
        position: absolute;
        inset: 0;
        z-index: var(--flights-layer, 4);
        pointer-events: none;
    }

    /* As wide as the place it left, with a narrower pack's card centred in it. */
    .flying {
        position: absolute;
        display: flex;
        justify-content: center;
        width: var(--card-w);
    }

    /* A packet: backs fanned a little from the first. */
    .packet-back + .packet-back {
        position: absolute;
        top: calc(var(--i) * -2px);
        left: calc(var(--i) * 3px);
    }
</style>
