<script lang="ts">
    import type { PouchGood } from '@tabletop/feudum'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import { SackPath } from '$lib/utils/pieceShapes.js'
    import TwoCardsBadge from './TwoCardsBadge.svelte'

    /** R-3.3 */
    let {
        good,
        size,
        crossed = false
    }: { good?: PouchGood; size: number; crossed?: boolean } = $props()

    let words = $derived(crossed ? 'No saltpeter for a fifth card' : `Pouch: ${good ?? 'empty'}`)
</script>

<svg
    class="block"
    width={size}
    height={size}
    viewBox="0 0 48 48"
    role="img"
    aria-label={words}
    data-pouch-disc={crossed ? 'crossed' : (good ?? 'empty')}
>
    <circle
        cx="24"
        cy="24"
        r="22.5"
        fill="var(--feudum-wood-piece)"
        stroke="var(--feudum-wood-dark)"
        stroke-width="2"
    ></circle>
    <circle cx="24" cy="24" r="18" fill="none" stroke="var(--feudum-wood-dark)" stroke-width="0.8"
    ></circle>
    <g transform="translate(10 9) scale(1.17)">
        <path
            d={SackPath}
            fill="var(--feudum-parchment-shade)"
            stroke="var(--feudum-wood-dark)"
            stroke-width="1.2"
            stroke-linejoin="round"
        ></path>
    </g>
    {#if good || crossed}
        <GoodToken good={good ?? 'saltpeter'} size={26} x={11} y={13} />
    {/if}
    {#if good === 'sulfur' && !crossed}
        <TwoCardsBadge size={20} x={27} y={32} />
    {/if}
    {#if crossed}
        <g stroke="var(--feudum-danger)" stroke-width="3.5" stroke-linecap="round">
            <line x1="12" y1="12" x2="36" y2="36"></line>
            <line x1="36" y1="12" x2="12" y2="36"></line>
        </g>
    {/if}
</svg>
