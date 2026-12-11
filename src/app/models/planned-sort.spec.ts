import { category, planned } from '../testing/api-fixtures';
import { PlannedSortKey, SortDirection, sortPlanned } from './planned-sort';
import { PlannedTransaction } from './planned-transaction.model';

const TODAY = '2026-12-11';

const monthly = planned(1).frequency!;
const LIST: PlannedTransaction[] = [
  planned(1, { name: 'Rent', amount: 1500, category: category(1, 'Housing') }),
  planned(2, {
    name: 'car tax',
    amount: 2400,
    frequency: { ...monthly, intervalUnit: 'YEAR', month: 'APRIL' },
    startDate: '2027-04-01',
    category: category(2, 'Taxes'),
  }),
  planned(3, {
    name: 'Sofa',
    amount: 900,
    frequency: null,
    oneTime: true,
    startDate: '2026-11-20',
  }),
];

const names = (key: PlannedSortKey, direction: SortDirection) =>
  sortPlanned(LIST, { key, direction }, TODAY).map((t) => t.name);

describe('sortPlanned', () => {
  it('sorts by name, ignoring case', () => {
    expect(names('NAME', 'asc')).toEqual(['car tax', 'Rent', 'Sofa']);
    expect(names('NAME', 'desc')).toEqual(['Sofa', 'Rent', 'car tax']);
  });

  it('sorts by amount and by start date', () => {
    expect(names('AMOUNT', 'desc')).toEqual(['car tax', 'Rent', 'Sofa']);
    expect(names('START_DATE', 'asc')).toEqual(['Sofa', 'Rent', 'car tax']);
  });

  it('compares what each costs per month, with one-time ones last either way', () => {
    expect(names('MONTHLY', 'desc')).toEqual(['Rent', 'car tax', 'Sofa']);
    expect(names('MONTHLY', 'asc')).toEqual(['car tax', 'Rent', 'Sofa']);
  });

  it('puts transactions without a category last either way', () => {
    expect(names('CATEGORY', 'asc')).toEqual(['Rent', 'car tax', 'Sofa']);
    expect(names('CATEGORY', 'desc')).toEqual(['car tax', 'Rent', 'Sofa']);
  });

  it('breaks ties by name and leaves the input alone', () => {
    const input = [planned(1, { name: 'B' }), planned(2, { name: 'A' })];
    const sorted = sortPlanned(input, { key: 'AMOUNT', direction: 'desc' }, TODAY);
    expect(sorted.map((t) => t.name)).toEqual(['A', 'B']);
    expect(input.map((t) => t.name)).toEqual(['B', 'A']);
  });
});
