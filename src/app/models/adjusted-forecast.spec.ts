import { adjustForecast, occurrenceKey } from './adjusted-forecast';
import { FinancialEvent, Forecast } from './forecast.model';

const event = (
  plannedTransactionId: number,
  amount: number,
  direction: 'DEBIT' | 'CREDIT',
  accountId = 1,
): FinancialEvent => ({
  description: `Item ${plannedTransactionId}`,
  amount,
  eventDate: '',
  eventType: 'EXPENSE',
  direction,
  accountId,
  category: null,
  plannedTransactionId,
  amountBasis: null,
});

const payment = event(3, 400, 'DEBIT');
const FORECAST: Forecast = {
  accountId: 1,
  from: '2026-12-11',
  to: '2026-12-31',
  openingBalance: 1000,
  projections: [
    {
      date: '2026-12-12',
      amountChange: 150,
      resultingBalance: 1150,
      events: [event(1, 50, 'DEBIT'), event(2, 200, 'CREDIT')],
    },
    {
      date: '2026-12-20',
      amountChange: -400,
      resultingBalance: 750,
      events: [payment, event(3, 400, 'DEBIT', 2)], // both sides of a transfer
    },
    {
      date: '2026-12-26',
      amountChange: -50,
      resultingBalance: 700,
      events: [event(1, 50, 'DEBIT')],
    },
  ],
  finalBalance: 700,
};

describe('adjustForecast', () => {
  it('changes nothing when nothing is crossed out', () => {
    expect(adjustForecast(FORECAST, FORECAST.from, new Set())).toEqual(FORECAST);
  });

  it('removes one occurrence, not the same item on other dates', () => {
    const key = occurrenceKey('2026-12-12', event(1, 50, 'DEBIT'));
    const f = adjustForecast(FORECAST, FORECAST.from, new Set([key]));
    expect(f.projections.map((p) => p.amountChange)).toEqual([200, -400, -50]);
    expect(f.projections.map((p) => p.resultingBalance)).toEqual([1200, 800, 750]);
    expect(f.finalBalance).toBe(750);
  });

  it("counts only this account's side of a crossed-out transfer, and keeps its date", () => {
    const key = occurrenceKey('2026-12-20', payment);
    const f = adjustForecast(FORECAST, FORECAST.from, new Set([key]));
    expect(f.projections[1]).toMatchObject({
      date: '2026-12-20',
      amountChange: 0,
      resultingBalance: 1150,
    });
    expect(f.finalBalance).toBe(1100);
  });

  it('rolls what is left before the start date into the opening balance', () => {
    expect(adjustForecast(FORECAST, '2026-12-15', new Set()).openingBalance).toBe(1150);
    const key = occurrenceKey('2026-12-12', event(2, 200, 'CREDIT'));
    const f = adjustForecast(FORECAST, '2026-12-15', new Set([key]));
    expect(f).toMatchObject({ from: '2026-12-15', openingBalance: 950, finalBalance: 500 });
    expect(f.projections).toHaveLength(2);
  });
});
