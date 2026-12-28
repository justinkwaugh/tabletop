<script lang="ts">
    import type { TermLine } from '$lib/utils/contractSummary.js'

    // A contract's terms: what each line is about, then the line.
    let { lines }: { lines: readonly TermLine[] } = $props()
</script>

<dl>
    {#each lines as { label, text } (label)}
        <dt>{label}</dt>
        <dd>{text}</dd>
    {/each}
</dl>

<style>
    dl {
        display: grid;
        grid-template-columns: var(--label-width, max-content) minmax(0, 1fr);
        gap: var(--line-gap, 2px) 10px;
        margin: 0;
    }

    dt {
        color: #e8c35a;
        font-weight: 400;
    }

    dd {
        margin: 0;
    }
</style>
