<script lang="ts">
    import type { NotePlace } from '$lib/model/readPlace.js'
    import type { RulesNote } from '$lib/model/rulesText.js'
    import ScrollPoint from './ScrollPoint.svelte'

    /** They are the piece's description, so a screen reader has them there and not here again. */
    let {
        id,
        note,
        at,
        waits,
        onPress
    }: {
        id: string
        note: RulesNote
        at: NotePlace
        waits: boolean
        onPress: (event: MouseEvent) => void
    } = $props()

    let plate: HTMLElement | undefined = $state.raw(undefined)

    export function scroll(by: number) {
        plate?.scrollBy({ top: by })
    }
</script>

<aside
    class="note"
    class:waits
    style:left="{at.x}px"
    style:top="{at.y}px"
    style:width="{at.width}px"
    style:max-height="{at.most}px"
    aria-hidden="true"
    data-rules-note
    bind:this={plate}
>
    <div class="words">
        <h2>{note.title}</h2>
        <div {id}>
            {#each note.lines as { term, text, spoken } (term)}
                <p>
                    <b>{term}.</b>
                    {text}
                    {#if spoken}<span class="sr-only">{spoken}</span>{/if}
                </p>
            {/each}
        </div>
    </div>
    <button type="button" class="press" tabindex="-1" aria-label="Put it back" onclick={onPress}
    ></button>
    <ScrollPoint />
</aside>

<style>
    .note {
        position: absolute;
        display: grid;
        overflow: hidden auto;
        overscroll-behavior: contain;
        border: 1px solid var(--feudum-gilt);
        border-radius: 12px;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
        font-size: 13px;
        line-height: 1.4;
        pointer-events: auto;
        touch-action: pan-y;
    }

    .note.waits {
        visibility: hidden;
    }

    .words {
        grid-area: 1 / 1;
        padding: 12px 14px;
    }

    .press {
        grid-area: 1 / 1;
        cursor: default;
    }

    h2 {
        margin-bottom: 4px;
        font-size: 15px;
        font-weight: 700;
    }

    p + p {
        margin-top: 5px;
    }
</style>
