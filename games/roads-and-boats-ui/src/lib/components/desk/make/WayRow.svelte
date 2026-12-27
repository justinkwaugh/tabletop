<script lang="ts">
    import type { Snippet } from 'svelte'
    import { TransporterKind, isPlaceHolder } from '@tabletop/roads-and-boats'
    import type { Way } from '$lib/model/payers.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { byWorth } from '$lib/model/worth.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import Fleet from '../../ui/Fleet.svelte'
    import GoodTile from '../../ui/GoodTile.svelte'
    import Holder from '../../ui/Holder.svelte'
    import Icon from '../../ui/Icon.svelte'

    // One way to pay, and what it makes: goods, an arrow and a button.
    let {
        way,
        verb,
        label,
        donkeys = 0,
        disabled = false,
        chosen,
        onpress,
        product
    }: {
        way: Way
        verb: string
        label: string
        donkeys?: number
        disabled?: boolean
        chosen?: boolean
        onpress: () => void
        product?: Snippet
    } = $props()

    const session = getGameSession()

    const total = $derived(way.payment.flatMap(({ goods }) => goods).length + donkeys)
    const size = $derived(total > 3 ? 34 : 42)
    const words = $derived(
        way.payment
            .map(
                ({ from, goods }) =>
                    `${goodsWords(goods)} from ${holderName(session.gameState, from).toLowerCase()}`
            )
            .join(', ')
    )
</script>

<div class="way">
    <span class="from">
        {#each { length: donkeys } as _, index (index)}
            <Fleet
                kind={TransporterKind.Donkey}
                fill={session.colorOf(session.me?.playerId)}
                width={size * 0.95}
            />
        {/each}
        {#each way.payment as { from, goods } (from)}
            {#if !isPlaceHolder(from)}<Holder holder={from} width={size * 0.95} />{/if}
            {#each byWorth(goods) as { good, count } (good)}
                {#if count < 4}
                    {#each { length: count } as _, index (index)}<GoodTile {good} {size} />{/each}
                {:else}<GoodTile {good} {count} {size} />{/if}
            {/each}
        {/each}
    </span>
    <span class="to"><Icon name="right" size={26} weight={3.6} /></span>
    <button
        type="button"
        class="rb-button"
        {disabled}
        aria-pressed={chosen}
        aria-label="{label}, for {words}"
        onclick={onpress}>{verb}{@render product?.()}</button
    >
</div>

<style>
    .way {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 26px minmax(118px, 34%);
        align-items: center;
        gap: 9px;
        padding: 3px 0;
    }

    .from {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 6px 7px;
        padding-bottom: 5px;
    }

    .to {
        color: #fff;
        filter: none;
    }

    .to :global(path) {
        paint-order: stroke;
    }

    button {
        min-height: 48px;
    }

    :global(.rb-plot) .way {
        grid-template-columns: 1fr;
        gap: 5px;
        padding: 4px 0 8px;
    }

    :global(.rb-plot) .from {
        justify-content: center;
    }

    :global(.rb-plot) .to {
        display: none;
    }
</style>
