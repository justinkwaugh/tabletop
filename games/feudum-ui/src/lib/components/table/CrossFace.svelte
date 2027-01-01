<script lang="ts">
    import DeclineFace from '$lib/components/map/DeclineFace.svelte'
    import { VeilFill } from '$lib/model/boardChrome.js'
    import { DeclineRadius } from '$lib/model/chipSize.js'

    let { size, dim = false }: { size: number; dim?: boolean } = $props()

    const Box = 2 * (DeclineRadius + 1.1)
</script>

<svg viewBox="{-Box / 2} {-Box / 2} {Box} {Box}" width={size} height={size} aria-hidden="true">
    <DeclineFace />
    {#if dim}
        <circle r={Box / 2} fill={VeilFill}></circle>
    {/if}
</svg>
