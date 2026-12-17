<script lang="ts">
    let { color }: { color: string | undefined } = $props()
</script>

{#if color}<span class="swatch" style:background={color} aria-hidden="true"></span>{/if}

<style>
    .swatch {
        display: inline-block;
        width: 1.05em;
        height: 1.05em;
        margin-inline-end: 0.4em;
        border-radius: 3px;
        vertical-align: -0.18em;
    }
</style>
