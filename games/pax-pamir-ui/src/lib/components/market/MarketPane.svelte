<script lang="ts">
    import MarketBoard from './MarketBoard.svelte'
    import MarketHead from './MarketHead.svelte'

    let { pane = $bindable() }: { pane?: HTMLElement } = $props()
</script>

<section bind:this={pane} class="pane" aria-label="Market" data-testid="pp-market" tabindex="-1">
    <MarketHead />
    <div class="body"><MarketBoard /></div>
</section>

<style>
    .pane {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
        overflow: hidden;
        font-family: var(--pp-text);
    }
    .pane:focus {
        outline: none;
    }
    .body {
        flex: 1 1 auto;
        min-height: 0;
        padding: 5px 5px 14px;
        overflow-y: auto;
    }
</style>
