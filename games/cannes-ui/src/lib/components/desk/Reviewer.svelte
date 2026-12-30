<script lang="ts">
    import { GENRES, Good, POPULARITY_MAX, Role } from '@tabletop/cannes'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { counted, GENRE_NAMES, itemName } from '$lib/words/itemWords.js'
    import Icon from '../ui/Icon.svelte'
    import PriceKey from './PriceKey.svelte'

    let { row = false }: { row?: boolean } = $props()

    const session = getGameSession()
    const { layout } = session
    const isReached = $derived(session.hasRole(Role.Reviewer))
    const beers = $derived(session.me?.schedule[Good.Beer] ?? 0)
    const stock = $derived(beers === 0 ? 'no beer' : counted(Good.Beer, beers))
    const rowWords = $derived.by(() => {
        if (beers === 0) return 'Reviewer: you have no beer'
        const offer =
            beers === 1 ? 'your beer raises a price' : `1 of ${beers} beers raises a price`
        return `Reviewer: ${offer}`
    })
    const pictureSize = $derived(!row ? 25 : layout.small ? 15 : 21)
</script>

<div
    class="reviewer"
    class:row
    class:fine={layout.fine && !row}
    class:idle={!isReached}
    role="group"
    aria-label="Reviewer"
>
    <span class="title">{row ? rowWords : 'Reviewer'}</span>
    {#if isReached}
        {#if !row}<span class="note"
                >1 beer raises {layout.fine ? 'a' : 'one'} price. You have {stock}.</span
            >{/if}
        <span class="keys">
            {#each GENRES as genre (genre)}
                {@const price = session.gameState.popularity[genre]}
                <PriceKey
                    item={genre}
                    size={pictureSize}
                    low={row}
                    words={price < POPULARITY_MAX
                        ? `Raise ${itemName(genre, 2)} from €${price} to €${price + 1} million`
                        : `${GENRE_NAMES[genre]} movies are at the highest price`}
                    disabled={!session.canTreat(genre)}
                    press={() => session.treat(genre)}
                    >€{price}{#if price < POPULARITY_MAX}<Icon
                            name="right"
                            size={row ? 9 : 12}
                            weight={3.6}
                        />{price + 1}{:else}{' '}max{/if}</PriceKey
                >
            {/each}
        </span>
    {:else}<span class="note">No reviewer in your network</span>{/if}
</div>

<style>
    .reviewer {
        display: grid;
        flex: 1 1 172px;
        align-content: start;
        gap: 1px;
        max-width: 240px;
        padding: 4px 8px;
        border: 2px solid var(--cn-off);
        border-radius: 5px;
    }

    .idle {
        border-color: transparent;
        background: #ede7d5;
    }

    .title {
        font-size: 15px;
        font-weight: 600;
        line-height: 19px;
        white-space: nowrap;
    }

    .note {
        font-size: 14px;
        line-height: 16px;
        text-wrap: balance;
        color: var(--cn-quiet);
    }

    .keys {
        display: grid;
        grid-auto-rows: 28px;
        gap: 3px;
        margin-top: 2px;
    }

    .fine {
        flex: none;
        width: 140px;
        padding: 4px 6px;
    }

    .fine .note {
        font-size: 13px;
    }

    .row {
        flex: 1;
        gap: 0;
        max-width: none;
        padding: 0;
        border: 0;
    }

    .row .title {
        font-size: 13px;
        line-height: 15px;
    }

    .row .keys {
        grid-template-columns: repeat(3, minmax(0, 1fr));
        grid-auto-rows: 31px;
        gap: 4px;
        margin: 0;
    }
</style>
