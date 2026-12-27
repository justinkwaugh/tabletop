<script lang="ts">
    import type { Snippet } from 'svelte'

    // An icon drawn by the caller. Without `pressed` it is a plain button that
    // acts each time it is pressed. `title` replaces the Show/Hide tooltip where the toggle
    // switches between two views rather than showing or hiding something. With `expanded` it opens
    // a menu, which its popover's trigger (`id`) handles.
    let {
        id,
        label,
        title,
        pressed,
        expanded,
        onToggle,
        onPrepare,
        children
    }: {
        id?: string
        label: string
        title?: string
        pressed?: boolean
        expanded?: boolean
        onToggle?: () => void
        // Called as the button is pressed down, ahead of the click: to start loading what the
        // change will draw.
        onPrepare?: () => void
        children: Snippet
    } = $props()
</script>

<button
    {id}
    type="button"
    class="toggle"
    aria-pressed={pressed}
    aria-haspopup={expanded === undefined ? undefined : 'menu'}
    aria-expanded={expanded}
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
    <span class="glyph">{@render children()}</span>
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
    }

    .glyph :global(.dot) {
        fill: currentColor;
    }

    .glyph :global(.line.thin) {
        stroke-width: 1.1;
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
    .toggle[aria-pressed='true'],
    .toggle[aria-expanded='true'] {
        color: var(--tak-ink);
    }

    .toggle:is([aria-pressed='true'], [aria-expanded='true'])::before,
    .toggle:is([aria-pressed='true'], [aria-expanded='true'])::after {
        content: '';
        position: absolute;
        border-radius: 999px;
        pointer-events: none;
    }

    .toggle:is([aria-pressed='true'], [aria-expanded='true'])::before {
        inset: 0;
        border: 1px solid var(--tak-brass-shade);
    }

    .toggle:is([aria-pressed='true'], [aria-expanded='true'])::after {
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
