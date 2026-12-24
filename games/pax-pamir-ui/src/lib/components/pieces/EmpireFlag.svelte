<script lang="ts">
    import { EMPIRE_ADJECTIVES, EMPIRE_NAMES, type Empire } from '@tabletop/pax-pamir'
    import { EMPIRE_COLORS } from '$lib/utils/palette.js'
    import Pictogram from './Pictogram.svelte'

    let {
        empire,
        size = 18,
        named = false,
        adjective = false
    }: { empire: Empire; size?: number; named?: boolean; adjective?: boolean } = $props()

    const name = $derived(adjective ? EMPIRE_ADJECTIVES[empire] : EMPIRE_NAMES[empire])
</script>

<span class="empire">
    <span
        class="flag"
        role={named ? undefined : 'img'}
        aria-label={named ? undefined : name}
        title={named ? undefined : name}
        style:background={EMPIRE_COLORS[empire]}
        style:width="{size * 1.3}px"
        style:height="{size}px"
    >
        <Pictogram name={empire} size={size * 0.94} />
    </span>
    {#if named}<span class="name">{name}</span>{/if}
</span>

<style>
    .empire {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        vertical-align: middle;
        white-space: nowrap;
    }
    .flag {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        border-radius: 2px;
        color: #fff;
    }
    .name {
        font-weight: 700;
    }
</style>
