<script lang="ts">
    let {
        fill,
        ink,
        size = 22,
        label
    }: { fill: string; ink?: string; size?: number; label?: string | number } = $props()
</script>

<svg class="man" width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
    <path class="under" d="M0 9 9 0h35v35l-9 9H0Z"></path>
    <path {fill} d="M2.4 10.6 10.6 2.4h31v0L33.4 10.6Z"></path>
    <path class="top" d="M2.4 10.6 10.6 2.4h31v0L33.4 10.6Z"></path>
    <path {fill} d="M33.4 10.6 41.6 2.4v31L33.4 41.6Z"></path>
    <path class="side" d="M33.4 10.6 41.6 2.4v31L33.4 41.6Z"></path>
    <path {fill} d="M2.4 10.6h31v31h-31Z"></path>
    {#if label !== undefined}
        <text x="18" y="35.4" fill={ink}>{label}</text>
    {/if}
</svg>

<style>
    .man {
        display: block;
        flex: none;
    }

    .under {
        fill: #1b140e;
    }

    .top {
        fill: #fff;
        opacity: 0.28;
    }

    .side {
        fill: #000;
        opacity: 0.3;
    }

    text {
        font-family: var(--aq-body);
        font-size: 27px;
        font-weight: 700;
        text-anchor: middle;
    }
</style>
