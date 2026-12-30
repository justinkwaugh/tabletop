<script lang="ts">
    import type { SVGAttributes } from 'svelte/elements'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import { TagPicture } from '$lib/utils/parchmentTag.js'
    import ParchmentTag from './ParchmentTag.svelte'

    /** R-4.6.2 */
    let {
        shillings,
        where,
        from,
        ...rest
    }: {
        shillings: number
        where: string
        from: 'left' | 'right'
    } & SVGAttributes<SVGGElement> = $props()

    const Coin = TagPicture.coin
</script>

<ParchmentTag
    label="{shillings} {shillings === 1 ? 'shilling' : 'shillings'} in the {where}"
    count={shillings > 1 ? shillings : undefined}
    pictureSize={Coin}
    {from}
    {...rest}
>
    {#snippet picture()}
        <ShillingToken value={1} size={Coin} x={-Coin / 2} y={-Coin / 2} />
        {#if shillings === 0}
            <circle r={Coin / 2} fill="var(--feudum-parchment)" fill-opacity="0.62" data-none
            ></circle>
        {/if}
    {/snippet}
</ParchmentTag>
