import { expect, it } from 'vitest'
import { picturedChoices } from './choicePictures.js'
import { ConfigOptionType, type GameConfigOptions } from './gameConfig.js'

const options: GameConfigOptions = [
    {
        id: 'map',
        type: ConfigOptionType.List,
        name: 'Map',
        description: '',
        default: 'random',
        options: [
            { name: 'Random', value: 'random' },
            { name: 'Egypt', value: 'egypt' },
            { name: 'Aral', value: 'aral' }
        ]
    }
]
const pictures = {
    map: { random: { url: '/random.webp', examplePlayers: 3 }, egypt: { url: '/egypt.webp' } }
}

it('shows what a Game is played on, never an example or a choice without a picture', () => {
    expect(picturedChoices(options, { map: 'egypt' }, pictures)).toEqual([
        { name: 'Egypt', picture: { url: '/egypt.webp' } }
    ])
    expect(picturedChoices(options, {}, pictures)).toEqual([])
    expect(picturedChoices(options, { map: 'aral' }, pictures)).toEqual([])
    expect(picturedChoices(options, { map: 'egypt' })).toEqual([])
})
