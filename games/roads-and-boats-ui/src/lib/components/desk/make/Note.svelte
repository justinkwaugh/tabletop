<script lang="ts">
    import type { Snippet } from 'svelte'

    let { children }: { children: Snippet } = $props()
</script>

<p>{@render children()}</p>

<style>
    p {
        margin: 0;
        font-size: 14.5px;
        font-weight: 700;
        line-height: 1.1;
        text-align: right;
    }
</style>
