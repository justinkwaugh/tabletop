<script lang="ts">
    import { DeclineRadius } from '$lib/model/chipSize.js'

    const Arm = 6
</script>

<circle
    r={DeclineRadius}
    fill="var(--feudum-decline)"
    stroke="var(--feudum-decline-rim)"
    stroke-width="2.2"
></circle>
<path
    d="M {-Arm} {-Arm} L {Arm} {Arm} M {Arm} {-Arm} L {-Arm} {Arm}"
    fill="none"
    stroke="var(--feudum-decline-ink)"
    stroke-width="3"
    stroke-linecap="round"
></path>
