<script lang="ts">
    import type { Snippet } from 'svelte'

    // A text glyph, or an icon drawn by the caller. Without `pressed` it is a plain button that
    // acts each time it is pressed. `title` replaces the Show/Hide tooltip where the toggle
    // switches between two views rather than showing or hiding something.
    let {
        glyph,
        label,
        title,
        pressed,
        onToggle,
        onPrepare,
        children
    }: {
        glyph?: string
        label: string
        title?: string
        pressed?: boolean
        onToggle: () => void
        // Called as the button is pressed down, ahead of the click: to start loading what the
        // change will draw.
        onPrepare?: () => void
        children?: Snippet
    } = $props()
</script>

<button
    type="button"
    class="toggle"
    aria-pressed={pressed}
    title={title ??
        (pressed === undefined
            ? label
            : pressed
              ? `Hide ${label.toLowerCase()}`
              : `Show ${label.toLowerCase()}`)}
    aria-label={label}
    onclick={onToggle}
    onpointerdown={onPrepare}
>
    <span class="glyph"
        >{#if children}{@render children()}{:else}{glyph}{/if}</span
    >
</button>

<style>
    .toggle {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 30px;
        padding: 5px;
        border-radius: 999px;
        background: var(--tak-panel);
        box-shadow:
            inset 0 0 0 1px var(--tak-panel-edge),
            var(--tak-panel-shadow);
        color: var(--tak-ink-quiet);
        font-size: 11px;
    }

    /* A pill inside the button's own, in the same place on or off: 1px inside the brass rim all
       round when the toggle is on. */
    .glyph {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 100%;
        height: 100%;
        border-radius: 999px;
        border: 1px solid currentColor;
        font-weight: 700;
        letter-spacing: 0;
    }

    .glyph :global(.dot) {
        fill: currentColor;
    }

    .glyph :global(.line.thin) {
        stroke-width: 1.1;
    }

    .glyph :global(text) {
        fill: currentColor;
    }

    .glyph :global(.line) {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    /* On, the lines darken and a brass rim in relief is drawn on the button's edge, as round the
       player cards' turn: lit along the top and left, shaded along the bottom and right, a dark
       edge either side. Borders rather than stacked shadows, so each edge is smoothed once. */
    .toggle[aria-pressed='true'] {
        color: var(--tak-ink);
    }

    .toggle[aria-pressed='true']::before,
    .toggle[aria-pressed='true']::after {
        content: '';
        position: absolute;
        border-radius: 999px;
        pointer-events: none;
    }

    .toggle[aria-pressed='true']::before {
        inset: 0;
        border: 1px solid var(--tak-brass-shade);
    }

    .toggle[aria-pressed='true']::after {
        inset: 1px;
        border: 2px solid;
        border-color: var(--tak-brass-lit) var(--tak-brass-dim) var(--tak-brass-dim)
            var(--tak-brass-lit);
        box-shadow: inset 0 0 0 1px var(--tak-brass-shade);
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .toggle:hover {
            background: var(--tak-panel-hover);
        }
    }
</style>
