<script lang="ts" module>
    import type { PyramidSize } from '@tabletop/card-territory'
    import type { PyramidColor } from '../board/pyramid.js'

    // What a choice leaves, pictured on a phone in place of its words: what a sword leaves of
    // the pyramid it attacks, or the one a power adds, in the colour it adds (`words` naming it
    // among several added, as "small red").
    export type ChoicePicture = {
        color: PyramidColor
        size: PyramidSize
        destroyed: boolean
        words?: string
    }

    // `final` where Undo cannot take it back, which is said after it.
    export type PicturedChoice = {
        key: string
        label: string
        picture?: ChoicePicture
        final?: boolean
    }
</script>

<script lang="ts">
    import NoUndo from './NoUndo.svelte'
    import PyramidGlyph from './PyramidGlyph.svelte'

    // The choices a power offers on its target, as buttons in the action panel. On a phone, the
    // pyramid each leaves, so the choices and the buttons to pass on keep to one line; kept
    // together, as one row of what could be. After a `lead`, said once for them all, the
    // buttons name only what tells them apart: add a [Small red] [Small blue].
    let {
        choices,
        lead,
        onchoose
    }: {
        choices: readonly PicturedChoice[]
        lead?: string
        onchoose: (key: string) => void
    } = $props()

    const pictured = $derived(choices.filter((choice) => choice.picture !== undefined))
    const plain = $derived(choices.filter((choice) => choice.picture === undefined))

    const capitalized = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
</script>

{#if pictured.length > 0}
    {#if lead}<span class="piece">{lead}</span>{/if}
    <span class="pictured">
        {#each pictured as choice (choice.key)}
            {@const picture = choice.picture}
            {#if picture}
                <button
                    type="button"
                    class="inline pictured-choice"
                    aria-label={choice.label}
                    title={choice.label}
                    onclick={() => onchoose(choice.key)}
                >
                    <span class="word"
                        >{lead && picture.words ? capitalized(picture.words) : choice.label}</span
                    >
                    <PyramidGlyph
                        color={picture.color}
                        size={picture.size}
                        destroyed={picture.destroyed}
                    />
                </button>
            {/if}
        {/each}
    </span>
{/if}
{#each plain as choice, index (choice.key)}
    <button type="button" class="inline" onclick={() => onchoose(choice.key)}>{choice.label}</button
    >
    <!-- Once for several together. -->
    {#if choice.final && !plain[index + 1]?.final}<NoUndo />{/if}
{/each}

<style>
    /* The pyramids the choices leave, kept on one line together. */
    .pictured {
        white-space: nowrap;
    }

    .pictured > :global(.inline) {
        display: inline-flex;
        vertical-align: middle;
    }

    .pictured .inline.pictured-choice {
        display: inline-flex;
        align-items: center;
    }

    /* Apart as the panel's other buttons are. */
    .pictured .inline.pictured-choice + .inline.pictured-choice {
        margin-left: 6px;
    }

    .pictured .inline.pictured-choice :global(.glyph) {
        display: none;
    }

    @media (max-width: 639px),
        (max-height: 520px) and (orientation: landscape) and (pointer: coarse) {
        .pictured .inline.pictured-choice {
            padding: 1px 9px;
        }

        .pictured .inline.pictured-choice .word {
            display: none;
        }

        .pictured .inline.pictured-choice :global(.glyph) {
            display: block;
        }
    }
</style>
