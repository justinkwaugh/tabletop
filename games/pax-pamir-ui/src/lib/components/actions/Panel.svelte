<script lang="ts">
    import type { Snippet } from 'svelte'

    // Every step of play is asked for in the same place and shape: what to do, what there is to
    // choose, and the buttons that carry it out.
    let {
        prompt,
        detail,
        children,
        buttons
    }: { prompt: Snippet; detail?: Snippet; children?: Snippet; buttons?: Snippet } = $props()
</script>

<section class="panel" data-testid="pp-panel">
    <p class="prompt">{@render prompt()}</p>
    {#if detail}<p class="detail">{@render detail()}</p>{/if}
    {@render children?.()}
    {#if buttons}<div class="buttons">{@render buttons()}</div>{/if}
</section>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 7px;
        padding: 10px 14px 12px;
        text-align: center;
    }
    p {
        margin: 0;
        max-width: 96ch;
        text-wrap: balance;
    }
    .prompt {
        font-size: 17px;
        font-weight: 700;
        line-height: 1.3;
    }
    .detail {
        font-size: 14.5px;
        line-height: 1.4;
        color: var(--pp-dim);
    }
    .detail:empty {
        display: none;
    }
    .buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
        margin-top: 2px;
    }
</style>
