<script lang="ts">
    import type { HistoryDivider } from '$lib/utils/actionAggregator.js'
    import { EpochNames } from '$lib/model/tileName.js'
    import EpochSun from './EpochSun.svelte'

    let { entry }: { entry: HistoryDivider } = $props()

    const SunSize = 33
    const RingSize = 30
</script>

{#if entry.kind === 'epoch'}
    <EpochSun epoch={entry.epoch} size={SunSize} label="Epoch {EpochNames[entry.epoch]}" />
{:else}
    <svg
        class="mark"
        width={RingSize}
        height={RingSize}
        viewBox="-15 -15 30 30"
        role="img"
        aria-label="Round {entry.round}"
    >
        <path
            d="M8.5 -8.5 A12 12 0 1 0 12 0 M12.6 -12.4 V-6.4 H6.6"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
        ></path>
        <text
            y="4.8"
            text-anchor="middle"
            font-size="13"
            font-weight="800"
            style:font-family="var(--feudum-font-number)"
            fill="currentColor">{entry.round}</text
        >
    </svg>
{/if}

<style>
    .mark {
        flex-shrink: 0;
    }
</style>
