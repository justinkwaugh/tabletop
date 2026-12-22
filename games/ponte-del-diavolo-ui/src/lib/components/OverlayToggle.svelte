<script lang="ts">
    import type { Snippet } from 'svelte'

    // A text glyph, or an icon drawn by the caller. Without `pressed` it is a plain button.
    // `title` replaces the Show/Hide tooltip where the toggle switches between two views rather
    // than showing or hiding something.
    let {
        glyph,
        label,
        title,
        pressed,
        onToggle,
        children
    }: {
        glyph?: string
        label: string
        title?: string
        pressed?: boolean
        onToggle: () => void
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
>
    <span class="glyph"
        >{#if children}{@render children()}{:else}{glyph}{/if}</span
    >
</button>

<style>
    .toggle {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 30px;
        min-width: 30px;
        padding: 3px 4px;
        border-radius: 999px;
        background: var(--ponte-panel);
        box-shadow:
            inset 0 0 0 1px var(--ponte-panel-edge),
            var(--ponte-panel-shadow);
        color: var(--ponte-ink-quiet);
        font-size: 11px;
    }

    .glyph {
        display: flex;
        align-items: center;
        min-height: 17px;
        padding: 1px 5px;
        border-radius: 6px;
        border: 1px solid currentColor;
        font-weight: 700;
        letter-spacing: 0;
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

    /* On, the lines darken and a thin ring shows round the button, quieter than a solid fill. */
    .toggle[aria-pressed='true'] {
        color: var(--ponte-ink);
        box-shadow:
            inset 0 0 0 1.5px var(--ponte-toggle-on),
            var(--ponte-panel-shadow);
    }

    /* Only where a pointer really hovers: on touch, a tap would leave the hover stuck on. */
    @media (hover: hover) {
        .toggle:hover {
            background: var(--ponte-panel-hover);
        }
    }
</style>
