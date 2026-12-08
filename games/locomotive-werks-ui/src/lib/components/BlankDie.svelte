<script lang="ts" module>
    // A die with no face yet: one joining or leaving the market, drawn as a black rounded square.
    export const BLANK_DIE_FILL = '#1d232a'
</script>

<script lang="ts">
    let { size }: { size: number } = $props()
</script>

<svg class="blank-die" width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true">
    <rect
        x="1"
        y="1"
        width={size - 2}
        height={size - 2}
        rx={size / 5}
        fill={BLANK_DIE_FILL}
        stroke={BLANK_DIE_FILL}
        stroke-width="1.6"
    ></rect>
</svg>

<style>
    .blank-die {
        display: block;
        flex: none;
    }
</style>
