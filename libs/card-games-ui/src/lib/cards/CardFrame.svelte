<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { CardShape } from './cardShape.js'

    let {
        label,
        tooltip = true,
        shape,
        selectable = false,
        chosen = false,
        dimmed = false,
        onclick,
        children
    }: {
        label: string
        tooltip?: boolean
        shape: CardShape
        selectable?: boolean
        chosen?: boolean
        dimmed?: boolean
        onclick?: () => void
        children: Snippet
    } = $props()

    // A card that cannot be chosen stays focusable, so the keyboard can still open it to look.
    function activate() {
        if (selectable) onclick?.()
    }
</script>

<svelte:element
    this={onclick ? 'button' : 'div'}
    type={onclick ? 'button' : undefined}
    class="card"
    class:selectable
    class:chosen
    class:dimmed
    style:--card-width={shape.width}
    style:--card-height={shape.height}
    style:--card-corner={shape.corner}
    aria-disabled={onclick ? !selectable : undefined}
    role={onclick ? undefined : 'img'}
    aria-label={label}
    title={tooltip ? label : undefined}
    onclick={onclick ? activate : undefined}
>
    <span class="face">{@render children()}</span>
</svelte:element>

<style>
    /* Depth is a flat shape behind the face, the selection rings are outlines, and a dimmed card is
       covered by a flat dark fill: nothing here is drawn offscreen, so cards repaint cheaply on
       phones (docs/phone-rendering.md). Only the lift is animated. */
    .card {
        --radius: calc(var(--card-w, 80px) * var(--card-corner));
        --drop: 1px;
        --drop-color: rgb(0 0 0 / 0.45);
        position: relative;
        display: block;
        width: calc(var(--card-w, 80px) * var(--card-width));
        height: calc(var(--card-w, 80px) * var(--card-height));
        padding: 0;
        border: none;
        background: none;
        transition: transform 120ms ease;
    }

    .card::before {
        content: '';
        position: absolute;
        inset: var(--drop) 0 calc(-1 * var(--drop));
        border-radius: var(--radius);
        background: var(--drop-color);
    }

    .face {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        overflow: hidden;
        border-radius: var(--radius);
        border: 1px solid #b9ae95;
        background: var(--card-paper, #f7f3ec);
    }

    .card[aria-disabled='true'] {
        cursor: default;
    }

    .selectable {
        --drop: 3px;
        --drop-color: rgb(0 0 0 / 0.4);
        cursor: pointer;
    }

    .selectable .face {
        outline: 2px solid #f2c94c;
    }

    .selectable:hover {
        transform: translateY(-8%);
    }

    .chosen {
        --drop: 5px;
        --drop-color: rgb(0 0 0 / 0.4);
        transform: translateY(-14%);
    }

    .chosen .face {
        outline: 3px solid #6fcf97;
    }

    .dimmed .face::after {
        content: '';
        position: absolute;
        inset: 0;
        background: rgb(0 0 0 / 0.4);
    }
</style>
