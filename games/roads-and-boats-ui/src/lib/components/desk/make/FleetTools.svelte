<script lang="ts">
    import type { TransporterKind } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { transporterWords } from '$lib/words/landWords.js'
    import Bed from '../../ui/Bed.svelte'
    import Fleet from '../../ui/Fleet.svelte'
    import Icon from '../../ui/Icon.svelte'
    import Segments from '../../ui/Segments.svelte'
    import Sign from '../Sign.svelte'

    let { made }: { made: TransporterKind } = $props()

    const session = getGameSession()
    const { production } = session
    const fill = $derived(session.colorOf(session.me?.playerId))
    const givenUp = $derived(production.retired?.kind ?? (production.scraps ? made : undefined))
</script>

{#if production.donkeys.length > 1}
    <Segments
        label="Use"
        options={production.donkeys}
        chosen={production.donkey}
        name={transporterWords}
        onchoose={(donkey) => production.chooseDonkey(donkey)}
        >{#snippet children(donkey)}<Fleet kind={donkey.kind} {fill} width={28} />
            {#if donkey.cargo.length > 0}<Bed
                    transporter={donkey}
                    slot={14}
                />{/if}{/snippet}</Segments
    >
{/if}
{#if givenUp}
    <Sign label="Give up another transporter" onpress={() => production.retire(undefined)}
        >Giving up <Fleet kind={givenUp} {fill} width={34} /><Icon name="close" size={14} /></Sign
    >
{/if}
