import { expect, it } from 'vitest'
import { render } from 'svelte/server'
import { moneyFormat } from '@tabletop/18xx'
import LoanRateTable from '../lib/loans/LoanRateTable.svelte'
import { loanRateTableView } from '../lib/loans/loanRateTable.js'

it('labels each row with the money a loan pays, not a percentage', () => {
    const table = { loansPerRow: 5, rates: [5, 10, 15] }
    const { body } = render(LoanRateTable, {
        props: {
            money: moneyFormat('$'),
            view: loanRateTableView(table, 100, 6, undefined)
        }
    })
    expect(body).toContain('aria-label="$10 a loan: 1 of 5 loans taken"')
    for (const label of ['$5', '$10', '$15']) expect(body).toContain(`>${label}</span>`)
    expect(body).not.toContain('%')
})
