import { FinancialEvent, Forecast, Projection, signedAmount } from './forecast.model';

/**
 * Identifies one occurrence of a planned transaction. A planned transaction happens at most once a day, so this
 * tells apart several items on one date and the same item on several dates. Both sides of a transfer share it:
 * crossing out a payment on one account crosses it out on the other too.
 */
export function occurrenceKey(date: string, event: FinancialEvent): string {
  return `${event.plannedTransactionId}|${date}`;
}

/** The forecasted account's own events that are crossed out. */
export function struckEvents(
  forecast: Forecast,
  projection: Projection,
  struck: ReadonlySet<string>,
): FinancialEvent[] {
  return projection.events.filter(
    (e) => e.accountId === forecast.accountId && struck.has(occurrenceKey(projection.date, e)),
  );
}

/**
 * The forecast from `from` on as if the crossed-out occurrences never happened. Whatever is left before `from`
 * rolls into the opening balance, as the server does. Crossed-out events are removed, but their dates stay (with no
 * change), so the table can still list them.
 */
export function adjustForecast(
  forecast: Forecast,
  from: string,
  struck: ReadonlySet<string>,
): Forecast {
  let balance = forecast.openingBalance;
  let openingBalance = balance;
  const projections: Projection[] = [];

  for (const p of forecast.projections) {
    const removed = new Set(struckEvents(forecast, p, struck));
    const amountChange = p.amountChange - [...removed].reduce((sum, e) => sum + signedAmount(e), 0);
    balance += amountChange;
    if (p.date < from) {
      openingBalance = balance;
    } else {
      projections.push({
        date: p.date,
        amountChange,
        resultingBalance: balance,
        events: p.events.filter((e) => !removed.has(e)),
      });
    }
  }
  return { ...forecast, from, openingBalance, projections, finalBalance: balance };
}
