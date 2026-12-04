<svelte:options css="injected" />

<script lang="ts">
    import { MediaQuery } from 'svelte/reactivity'
    import { ScrollThumbController } from '$lib/utils/scrollThumbController'
    import { needsOverlayScrollbars } from '$lib/utils/scrollbarSupport'

    let layer: HTMLElement
    let horizontal: HTMLElement
    let vertical: HTMLElement

    const highContrast = new MediaQuery('(forced-colors: active)')

    $effect(() => {
        if (highContrast.current || !needsOverlayScrollbars()) return
        const controller = new ScrollThumbController(layer, { x: horizontal, y: vertical })
        return () => controller.destroy()
    })
</script>

<div class="layer" popover="manual" bind:this={layer}>
    <div class="thumb horizontal" bind:this={horizontal}></div>
    <div class="thumb vertical" bind:this={vertical}></div>
</div>

<style>
    .layer {
        position: fixed;
        inset: 0 auto auto 0;
        width: 0;
        height: 0;
        margin: 0;
        padding: 0;
        border: 0;
        overflow: visible;
        background: none;
        pointer-events: none;
    }
    .thumb {
        position: fixed;
        top: 0;
        left: 0;
        opacity: 0;
        pointer-events: none;
        transition: opacity 250ms;
    }
    .thumb::before {
        content: '';
        position: absolute;
        border-radius: 5px;
        background: rgb(125 125 125 / 0.75);
    }
    .horizontal::before {
        inset: 0 2px 2px;
    }
    .vertical::before {
        inset: 2px 2px 2px 0;
    }
    .thumb:global(.visible) {
        opacity: 1;
        transition-duration: 80ms;
    }
    .thumb:global(.held)::before {
        background: rgb(110 110 110 / 0.9);
    }
</style>
