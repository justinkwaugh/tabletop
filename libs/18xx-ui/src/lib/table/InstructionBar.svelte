<script lang="ts" module>
    import type { Snippet } from 'svelte'

    /** A title's own standing instruction, beside the family's. */
    export type TitleInstructions = { shown: boolean; content: Snippet }
</script>

<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import StandingInstruction from '../stock/StandingInstruction.svelte'
    import RunInstructions from '../routes/RunInstructions.svelte'
    let {
        session,
        titleInstructions
    }: { session: EighteenXXSessionView; titleInstructions?: TitleInstructions } = $props()
</script>

{#if session.instructions.shown || session.runInstructions.shown || titleInstructions?.shown}
    <div class="instruction-slot">
        <footer class="instruction-bar" aria-label="Standing instructions">
            <StandingInstruction {session} />
            <RunInstructions {session} />
            {#if titleInstructions?.shown}{@render titleInstructions.content()}{/if}
        </footer>
    </div>
{/if}

<style>
    /* At the foot of a panel that fills its pane, and always clear of what is above it. */
    .instruction-slot {
        margin-top: auto;
        padding-top: 12px;
    }
    .instruction-bar {
        container: instruction-bar / inline-size;
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 6px 16px;
        padding: 8px 4px 0;
        border-top: 1px solid var(--rail-border, #485666);
        font-size: 12px;
        color: var(--rail-text, #e3e9ef);
    }
    /* The parts every standing instruction shares: its kind, Enable and Cancel, and its stop. */
    .instruction-bar :global(:where(.commit, .segment button)) {
        font: inherit;
        line-height: 16px;
        border: 0;
        background: transparent;
        color: var(--rail-muted, #7f8e9e);
        cursor: pointer;
    }
    .instruction-bar :global(:where(.commit, .segment button):disabled) {
        opacity: 0.45;
        cursor: default;
    }
    .instruction-bar :global(:where(.commit, .segment button):focus-visible) {
        outline: 2px solid var(--rail-focus, #b8cddd);
        outline-offset: 1px;
    }
    .instruction-bar :global(.segment) {
        --rail-surface: var(--rail-surface-inset, #1b232d);
    }
    .instruction-bar :global(.segment button) {
        position: relative;
        padding: 3px 10px;
        border-radius: 999px;
        font-size: 11px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        white-space: nowrap;
    }
    .instruction-bar :global(.segment button[aria-pressed='true']) {
        color: #ffffff;
        font-weight: 600;
    }
    .instruction-bar :global(.commit) {
        padding: 4px 12px;
        border-radius: 6px;
        background: var(--rail-positive, #2e7d5b);
        color: #ffffff;
        font-weight: 600;
    }
    .instruction-bar :global(.commit.muted) {
        background: transparent;
        border: 1px solid var(--rail-border, #485666);
        color: var(--rail-muted, #7f8e9e);
        font-weight: 400;
    }
    .instruction-bar :global(.commit:hover:not(:disabled)) {
        background: var(--rail-positive-hover, #35916a);
        color: #ffffff;
    }
    .instruction-bar :global(.commit.muted:hover:not(:disabled)) {
        background: var(--rail-surface-selected, #3a4c5e);
    }
    .instruction-bar :global(.connector) {
        margin-inline: -2px;
        font-size: 16px;
        color: var(--rail-muted, #7f8e9e);
    }
    .instruction-bar :global(.stop-notice) {
        display: inline-block;
        padding: 4px 12px;
        border: 1px solid var(--rail-border, #485666);
        border-radius: 17px;
        color: var(--rail-muted, #7f8e9e);
    }
</style>
