<script lang="ts">
    import { ITEMS } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted } from '$lib/words/itemWords.js'
    import Icon from '../ui/Icon.svelte'
    import ItemArt from '../ui/ItemArt.svelte'

    const session = getGameSession()
</script>

<div class="cut" role="group" aria-label="Thrown away at the end of the turn">
    <span class="words"><Icon name="scissors" size={21} weight={2} />Thrown away</span>
    <span class="items">
        {#each ITEMS as item (item)}
            {@const over = session.thrown[item] ?? 0}
            {#if over > 0}
                <button
                    type="button"
                    aria-label="Keep one of {counted(item, over)}"
                    title="Keep one of {counted(item, over)}"
                    onclick={() => session.keep(item)}
                    ><ItemArt {item} count={over} size={session.layout.compact ? 36 : 48} /></button
                >
            {/if}
        {/each}
    </span>
</div>

<style>
    .cut {
        display: grid;
        gap: 8px;
        justify-items: center;
        width: fit-content;
        max-width: 100%;
        margin-inline: auto;
        padding: 9px 18px 12px;
        border: 2px dashed var(--cn-pencil);
        border-radius: 5px;
    }

    .words {
        display: flex;
        gap: 6px;
        align-items: center;
        font-size: 17px;
        font-weight: 700;
        color: var(--cn-pencil);
    }

    .items {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 12px;
        justify-content: center;
    }

    button {
        min-width: 44px;
        min-height: 40px;
        line-height: 0;
        touch-action: manipulation;
    }

    button:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: 1px;
    }

    @media (height < 480px) and (orientation: landscape) {
        .cut {
            grid-template-columns: auto auto;
            align-items: center;
            padding: 4px 12px;
        }
    }
</style>
