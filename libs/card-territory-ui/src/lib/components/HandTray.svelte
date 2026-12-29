<script lang="ts">
    import type { Snippet } from 'svelte'

    // What the hand lies on, parting it from the board cut off behind it: each title draws its own,
    // to the size it is given. Still, and drawn in plain shapes and images: no filter, mask or fade
    // (docs/phone-rendering.md).
    let {
        shaded = false,
        children
    }: {
        // Whether it casts a shadow on the table: not where the table shows round its own edge.
        shaded?: boolean
        children: Snippet<[width: number, height: number]>
    } = $props()

    let width = $state(0)
    let height = $state(0)
</script>

<div
    class="tray"
    class:shaded
    bind:clientWidth={width}
    bind:clientHeight={height}
    aria-hidden="true"
>
    {#if width > 0 && height > 0}{@render children(width, height)}{/if}
</div>

<style>
    .tray {
        position: absolute;
        z-index: -1;
        inset: 0 -8px 0 0;
        overflow: hidden;
    }
    .shaded {
        box-shadow: 0 -4px 12px rgb(0 0 0 / 0.55);
    }
</style>
