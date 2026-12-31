<script lang="ts">
    import type { Snippet } from 'svelte'

    // The title's prompt and its buttons as one run of text, in the middle of the room under the
    // turn panel's heading, the buttons following its last words on their line where there is room.
    // Inside it a title uses the shared classes: `inline` for a button (`quiet` for one that
    // passes), `name` for a card's name, `coin` for a power's coin, `note` for an aside, `step` for
    // a power's name and question, `use` for the name with its coin and `choices` for the buttons
    // that answer it. Its words go in a PromptWords, which says where they may break over lines, or
    // in a `piece` kept on one, such as "or" with the button after it.
    let { children }: { children: Snippet } = $props()
</script>

<div class="panel"><div class="live">{@render children()}</div></div>

<style>
    /* Room for a phone's two lines, or the suits' wheel, kept whether or not a prompt fills it, so
       the board stays put as prompts change; a longer one takes more only while it is shown. */
    .panel {
        display: grid;
        place-content: center;
        min-height: 52px;
        text-align: center;
        /* No button or word left alone on the last line. */
        text-wrap: balance;
        font-size: 17px;
        letter-spacing: 0.02em;
        color: var(--ct-table-ink);
    }

    .panel :global(.piece) {
        display: inline-block;
    }

    /* A card's name and its coin are not parted. */
    .panel :global(.name),
    .panel :global(.use) {
        white-space: nowrap;
    }

    .panel :global(.name) {
        font-weight: 600;
        color: var(--ct-gold);
    }

    .panel :global(.coin) {
        display: inline-block;
        width: 24px;
        height: 24px;
        vertical-align: -6px;
    }

    /* Inline, so each button wraps on its own after the prompt's words. */
    .panel :global(.choices) {
        display: inline;
    }

    .panel :global(.choices > *) {
        display: inline-block;
        margin: 3px 0;
        vertical-align: middle;
    }

    /* The card's name over its question, the suits' wheel beside both. */
    .panel :global(.step:has(.wheel)) {
        display: inline-grid;
        grid-template-columns: auto auto;
        align-items: center;
        column-gap: 12px;
        margin-right: 8px;
        vertical-align: middle;
    }
    .panel :global(.step:has(.wheel) > .use) {
        display: contents;
    }
    .panel :global(.step:has(.wheel) .name) {
        grid-area: 1 / 1;
        align-self: end;
    }
    .panel :global(.step .wheel) {
        grid-area: 1 / 2 / span 2;
        margin-block: -3px;
    }

    /* Always the prompt's last words, so it wraps whole rather than splitting across lines. */
    .panel :global(.note) {
        font-size: 0.85em;
        color: var(--ct-table-ink-quiet);
        white-space: nowrap;
    }

    .panel :global(.inline) {
        padding: 0 8px;
        margin-left: 2px;
        border: 1px solid rgb(214 181 104 / 0.8);
        border-radius: 8px;
        font-size: inherit;
        font-weight: 600;
        color: inherit;
        background: transparent;
    }

    .panel :global(.inline.quiet) {
        border-color: rgb(239 230 208 / 0.4);
        font-weight: 500;
    }

    /* Pressed once, and waiting for the press that does it. */
    .panel :global(.inline.armed) {
        border-color: var(--ct-target);
        background: rgb(255 179 71 / 0.18);
    }

    .panel :global(.inline:disabled) {
        opacity: 0.45;
    }

    @media (hover: hover) {
        .panel :global(.inline:hover:not(:disabled)) {
            background: rgb(239 230 208 / 0.1);
        }
    }

    .panel :global(.inline:active:not(:disabled)) {
        background: rgb(239 230 208 / 0.1);
    }

    /* Nothing taller than its line, so two lines of any prompt fit the room kept for them, with a
       gap between one line's buttons and the next's. */
    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .panel {
            min-height: 47px;
            font-size: 14px;
            line-height: 23.5px;
        }

        .panel :global(.coin) {
            margin-block: -4px;
            vertical-align: -2px;
        }

        .panel :global(.choices > *) {
            margin-block: 0;
        }
        .panel :global(.choices > span:not(.piece)) {
            display: inline;
            vertical-align: baseline;
        }

        .panel :global(.inline) {
            padding: 0 6px;
            line-height: 19px;
        }
        /* A button's words on the prompt's own line. */
        .panel :global(.choices > .inline:not(:has(svg))),
        .panel :global(.inline:not(:has(svg))) {
            margin-block: 0;
            vertical-align: baseline;
        }

        .panel :global(.inline .glyph) {
            width: auto;
            height: 20px;
        }
        .panel :global(.inline:has(.glyph)) {
            margin-block: -2px;
            vertical-align: middle;
        }
    }

    /* As many lines as the title's longest prompt of an ordinary turn takes there. */
    @media (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .panel {
            min-height: calc(var(--ct-sideways-lines, 2) * 23.5px);
        }
    }
</style>
