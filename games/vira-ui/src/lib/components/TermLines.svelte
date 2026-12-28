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
        grid-template-columns: max-content minmax(0, 1fr);
        gap: 2px 10px;
        margin: 0;
    }

    dt {
        color: rgb(232 195 90 / 0.85);
        font-weight: 600;
    }

    dd {
        margin: 0;
    }
</style>
