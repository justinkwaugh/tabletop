<script lang="ts">
    import DawnMark from '$lib/components/pieces/DawnMark.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import type { ScoreSource } from '$lib/model/rowParts.js'

    /** R-4.12.1, R-6.2 */
    let { of, vp, size }: { of: ScoreSource; vp: number; size: number } = $props()
</script>

{#if of === 'voyage'}
    <VesselToken vessel="ship" size={size * 0.85} />
{:else if of === 'empire'}
    <LocationDisc kind="town" size={size * 0.85} />
{:else if of === 'shillings'}
    <ShillingToken value={1} size={size * 0.75} />
{:else if of === 'charters'}
    <SealFace faceShown={false} size={size * 0.75} />
{:else}
    <DawnMark {of} size={size * 0.62} />
{/if}
<b class:loss={vp < 0} style:--s="{size}px" data-score-part={of}>{vp < 0 ? `−${-vp}` : vp}</b>

<style>
    b {
        color: var(--feudum-text);
        font: 700 calc(var(--s) * 0.46) / 1 var(--feudum-font-number);
    }

    .loss {
        color: var(--feudum-danger);
    }
</style>
