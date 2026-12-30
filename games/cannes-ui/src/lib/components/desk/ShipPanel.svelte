<script lang="ts">
    import { PRE_RELEASE_GOODS, PRE_RELEASE_PROFIT } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { itemName } from '$lib/words/itemWords.js'
    import PriceKey from './PriceKey.svelte'

    const session = getGameSession()
    const { layout } = session
    const note = $derived(
        session.aboard ? `Show one to earn €${PRE_RELEASE_PROFIT}` : 'The ship has sailed'
    )
</script>

<div class="ship" class:rows={layout.compact} role="group" aria-label="Pirate ship">
    <span class="title">Pirate ship</span>
    {#if !layout.compact}<span class="note">{note}</span>{/if}
    <span class="keys">
        {#each PRE_RELEASE_GOODS as good (good)}
            <PriceKey
                item={good}
                size={layout.compact ? 19 : 25}
                words="Show the {itemName(
                    good
                )} on the pirate ship for €{PRE_RELEASE_PROFIT} million"
                disabled={!session.showable.includes(good)}
                press={() => session.show(good)}>€{PRE_RELEASE_PROFIT}</PriceKey
            >
        {/each}
    </span>
</div>

<style>
    .ship {
        display: grid;
        flex: 1 1 150px;
        align-content: start;
        gap: 2px;
        max-width: 240px;
        padding: 5px 8px 6px;
        border: 2px solid var(--cn-off);
        border-radius: 5px;
    }

    .title {
        font-size: 15px;
        font-weight: 600;
        line-height: 19px;
    }

    .note {
        font-size: 14px;
        line-height: 16px;
        color: var(--cn-quiet);
    }

    .keys {
        display: grid;
        grid-auto-rows: 28px;
        gap: 4px;
        margin-top: 3px;
    }

    .rows {
        display: flex;
        gap: 8px;
        align-items: center;
        max-width: none;
        padding: 1px 2px 1px 6px;
    }

    .rows .title {
        font-size: 14px;
        line-height: 16px;
    }

    .rows .keys {
        flex: 1;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        grid-auto-rows: 25px;
        margin: 0;
    }
</style>
