<script lang="ts">
    let { count, of }: { count: number; of: number } = $props()
</script>

<span class="pips" role="img" aria-label="{count} of {of}" data-goods-pips={count}>
    {#each Array.from({ length: of }, (_, at) => at) as at (at)}
        <span class="pip" class:on={at < count} data-pip={at < count ? 'on' : 'off'}></span>
    {/each}
</span>

<style>
    .pips {
        display: inline-flex;
        gap: 4px;
    }

    .pip {
        width: 10px;
        height: 10px;
        border: 2px solid var(--feudum-parchment-gold);
        border-radius: 999px;
    }

    .pip.on {
        background: var(--feudum-parchment-gold);
    }
</style>
