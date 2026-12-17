import { expect, it } from 'vitest'
import { oneTrainPerCertificate, trainCertificateName } from './train.js'

it('names a certificate of several trains by their count', () => {
    expect(trainCertificateName({ name: 'L2+', trainsPerCertificate: 2 })).toBe('2×L2+')
    expect(trainCertificateName({ name: '4' })).toBe('4')
})

it('keeps one train for each certificate', () => {
    const trains = ['4', 'L', 'L', 'L', 'L', '5'].map((definitionId, index) => ({
        id: `${index}`,
        definitionId
    }))
    const kept = oneTrainPerCertificate(trains, (id) => (id === 'L' ? 2 : 1))
    expect(kept.map((train) => train.id)).toEqual(['0', '1', '3', '5'])
})
