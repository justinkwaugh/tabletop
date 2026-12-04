<script lang="ts">
    let { label }: { label: string } = $props()
</script>

<span class="stamp">{label}</span>

<style>
    .stamp {
        display: inline-block;
        border: 2px solid var(--pr-stamp);
        padding: 0 4px;
        color: var(--pr-stamp);
        font-size: var(--stamp-size, 10px);
        font-weight: 800;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        white-space: nowrap;
        transform: rotate(-6deg);
        pointer-events: none;
    }
</style>
