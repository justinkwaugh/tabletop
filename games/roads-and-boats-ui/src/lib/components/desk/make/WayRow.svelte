<script lang="ts">
    import type { Snippet } from 'svelte'
    import { TransporterKind } from '@tabletop/roads-and-boats'
    import type { Way } from '$lib/model/payers.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { byWorth } from '$lib/model/worth.js'
    import { goodsWords } from '$lib/words/goodWords.js'
    import { holderName } from '$lib/words/landWords.js'
    import Fleet from '../../ui/Fleet.svelte'
    import GoodTile from '../../ui/GoodTile.svelte'
    import Holder from '../../ui/Holder.svelte'
    import Icon from '../../ui/Icon.svelte'

    let {
        way,
        label,
        donkeys = 0,
        disabled = false,
        chosen,
        onpress,
        product
    }: {
        way: Way
        label: string
        donkeys?: number
        disabled?: boolean
        chosen?: boolean
        onpress: () => void
        product?: Snippet
    } = $props()

    const session = getGameSession()

    // Everything that is given stands on one line, the holders and the donkeys too.
    const PILED = 4
    const picturesOf = ({ payment }: Way) =>
        payment.reduce(
            (sum, { goods }) =>
                goods.reduce((so, { count }) => so + (count < PILED ? count : 1), sum + 1),
            donkeys
        )
    // As large on each line as on the longest.
    const pictures = $derived(Math.max(...session.production.ways.map(picturesOf)))
    const size = $derived(pictures > 4 ? 28 : pictures > 3 ? 34 : 42)
    const words = $derived(
        way.payment
            .map(
                ({ from, goods }) =>
                    `${goodsWords(goods)} from ${holderName(session.gameState, from)}`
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
            <Holder holder={from} width={size * 0.95} />
            {#each byWorth(goods) as { good, count } (good)}
                {#if count < PILED}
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
        onclick={onpress}>Make{@render product?.()}</button
    >
</div>

<style>
    .way {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 26px minmax(108px, 34%);
        align-items: center;
        gap: 9px;
    }

    .from {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: 6px 7px;
        padding-bottom: 3px;
    }

    button {
        min-height: 44px;
    }
</style>
