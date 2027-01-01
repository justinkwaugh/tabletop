<script lang="ts">
    import type { Epoch } from '@tabletop/feudum'
    import { EpochNames } from '$lib/model/tileName.js'
    import { SunRays } from '$lib/utils/trackShape.js'

    /** R-4.11.2 */
    let { epoch, size, label }: { epoch: Epoch; size: number; label?: string } = $props()
</script>

<svg
    class="sun"
    width={size}
    height={size}
    viewBox="-14 -14 28 28"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : 'true'}
>
    {#each SunRays as turn (turn)}
        <path d="M-2 -8 L0 -13.5 L2 -8 Z" transform="rotate({turn})" fill="var(--feudum-accent)"
        ></path>
    {/each}
    <circle r="8.6" fill="var(--feudum-accent-light)" stroke="var(--feudum-ink)"></circle>
    <text
        y="4"
        text-anchor="middle"
        font-size="10.5"
        font-weight="800"
        style:font-family="var(--feudum-font-title)"
        fill="var(--feudum-ink)">{EpochNames[epoch]}</text
    >
</svg>

<style>
    .sun {
        flex-shrink: 0;
    }
</style>
