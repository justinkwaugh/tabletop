<script lang="ts">
    import { FourthKing, isRed, type CalledKing } from '@tabletop/koenigrufen'
    import { calledKingName, spokenKingName } from '$lib/utils/actionDescription.js'
    import Chip from './Chip.svelte'

    let { king }: { king: CalledKing } = $props()
</script>

<Chip
    text={calledKingName(king)}
    red={king !== FourthKing && isRed(king)}
    label={spokenKingName(king)}
/>
