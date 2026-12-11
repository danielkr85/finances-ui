import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AmountBasis, Forecast } from '../../models/forecast.model';
import { addDaysIso, todayIso } from '../../shared/dates';
import { account } from '../../testing/api-fixtures';
import { ForecastComponent } from './forecast.component';

const API = environment.apiUrl;

describe('ForecastComponent', () => {
  let http: HttpTestingController;
  const today = todayIso();

  function setup(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [ForecastComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(ForecastComponent);
    fixture.detectChanges();
    http
      .expectOne(`${API}/accounts`)
      .flush([account(1, 'Checking', { main: true }), account(2, 'Amex', { type: 'CREDIT_CARD' })]);
    return { c: fixture.componentInstance, fixture, navigate };
  }

  afterEach(() => http.verify());

  it('defaults to the main account for the next 90 days and records it in the URL', () => {
    const { navigate } = setup();
    const to = addDaysIso(today, 90);
    http.expectOne(`${API}/forecasts?accountId=1&from=${today}&to=${to}`).flush(forecast(1, []));
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { accountId: 1, from: today, to },
        replaceUrl: true,
      }),
    );
  });

  it('reads account and dates from the URL', () => {
    const to = addDaysIso(today, 10);
    setup({ accountId: '2', from: today, to });
    http.expectOne(`${API}/forecasts?accountId=2&from=${today}&to=${to}`).flush(forecast(2, []));
  });

  it("shows only this account's side of a transfer, and the lowest balance", () => {
    const { c } = setup();
    http
      .expectOne((r) => r.url === `${API}/forecasts`)
      .flush(
        forecast(1, [
          {
            date: '2030-01-01',
            amountChange: -500,
            resultingBalance: 500,
            events: [
              event(1, 'Card payment', 500, 'DEBIT', 'TRANSFER'),
              event(2, 'Card payment', 500, 'DEBIT', 'TRANSFER'),
            ],
          },
          {
            date: '2030-01-05',
            amountChange: 2000,
            resultingBalance: 2500,
            events: [event(1, 'Paycheck', 2000, 'CREDIT', 'INCOME')],
          },
        ]),
      );

    expect(c.rows()[0].events.map((e) => e.accountId)).toEqual([1]);
    expect(c.extreme()).toEqual({ balance: 500, date: '2030-01-01' });
  });

  it('labels a card payment the server sized from the statement', async () => {
    const { c, fixture } = setup();
    http
      .expectOne((r) => r.url === `${API}/forecasts`)
      .flush(
        forecast(1, [
          {
            date: '2030-01-01',
            amountChange: -1840,
            resultingBalance: -840,
            events: [
              {
                ...event(1, 'Card payment', 1840, 'DEBIT', 'TRANSFER'),
                amountBasis: 'LAST_STATEMENT',
              },
              event(1, 'Gym', 45, 'DEBIT', 'EXPENSE'),
            ],
          },
        ]),
      );
    await fixture.whenStable();
    const lines = [...fixture.nativeElement.querySelectorAll('tbody td > div')].map(
      (line: Element) => line.textContent!.replace(/\s+/g, ' '),
    );
    expect(lines.some((t) => t.includes('Card payment Last statement'))).toBe(true);
    expect(lines.some((t) => t.includes('Gym') && t.includes('statement'))).toBe(false);
    expect(c.amountBasisLabel(c.rows()[0].events[1])).toBeNull();
  });

  it('tracks the most owed for a credit card', () => {
    const { c } = setup({ accountId: '2' });
    http
      .expectOne((r) => r.url === `${API}/forecasts`)
      .flush(
        forecast(2, [
          { date: '2030-01-01', amountChange: 300, resultingBalance: 1300, events: [] },
          { date: '2030-01-13', amountChange: -1300, resultingBalance: 0, events: [] },
        ]),
      );
    expect(c.isCreditCard()).toBe(true);
    expect(c.extreme()).toEqual({ balance: 1300, date: '2030-01-01' });
  });

  it("doesn't ask the server for a range in the past", () => {
    const { c } = setup();
    http.expectOne((r) => r.url === `${API}/forecasts`).flush(forecast(1, []));
    c.setFrom(addDaysIso(today, -1));
    http.expectNone((r) => r.url === `${API}/forecasts`);
    expect(c.error()).toContain('from today');
  });

  describe('crossing out items', () => {
    const d1 = addDaysIso(today, 3);
    const d2 = addDaysIso(today, 10);
    const projections = () => [
      {
        date: d1,
        amountChange: -1545,
        resultingBalance: -545,
        events: [
          { ...event(1, 'Rent', 1500, 'DEBIT', 'EXPENSE'), plannedTransactionId: 1 },
          { ...event(1, 'Gym', 45, 'DEBIT', 'EXPENSE'), plannedTransactionId: 2 },
        ],
      },
      {
        date: d2,
        amountChange: -45,
        resultingBalance: -590,
        events: [{ ...event(1, 'Gym', 45, 'DEBIT', 'EXPENSE'), plannedTransactionId: 2 }],
      },
    ];
    const flush = () =>
      http.expectOne((r) => r.url === `${API}/forecasts`).flush(forecast(1, projections()));

    it('updates the figures for one of several items on a day, and can restore it', async () => {
      const { c, fixture } = setup();
      flush();
      await fixture.whenStable();
      const page: HTMLElement = fixture.nativeElement;
      page.querySelector<HTMLButtonElement>('[aria-label^="Cross out Rent"]')!.click();
      await fixture.whenStable();

      expect(c.rows().map((r) => [r.amountChange, r.resultingBalance])).toEqual([
        [-45, 955],
        [-45, 910],
      ]);
      expect(c.rows()[0].events.map((e) => e.description)).toEqual(['Rent', 'Gym']);
      expect(c.forecast()!.projections[0].events.map((e) => e.description)).toEqual(['Gym']);
      expect(c.forecast()!.finalBalance).toBe(910);
      expect(c.extreme()).toEqual({ balance: 910, date: d2 });
      expect([...page.querySelectorAll('span.struck')].map((e) => e.textContent?.trim())).toEqual([
        'Rent',
        '-$1,500',
      ]);

      page.querySelector<HTMLButtonElement>('[aria-label^="Put back Rent"]')!.click();
      expect(c.forecast()!.finalBalance).toBe(-590);
    });

    it('keeps an item crossed out when the period starts after it', () => {
      const { c } = setup();
      flush();
      c.toggleStruck(d1, c.rows()[0].events[0]);

      c.setFrom(addDaysIso(today, 5));
      const request = http.expectOne((r) => r.url === `${API}/forecasts`);
      expect(request.request.params.get('from')).toBe(today);
      request.flush(forecast(1, projections()));

      expect(c.forecast()).toMatchObject({ openingBalance: 955, finalBalance: 910 });
      expect(c.rows().map((r) => r.date)).toEqual([d2]);
      expect(c.struckOutOfView()).toBe(1);

      c.restoreAll();
      expect(c.forecast()).toMatchObject({ openingBalance: -545, finalBalance: -590 });
    });
  });

  describe('combined view', () => {
    const to = addDaysIso(today, 90);
    const url = (id: number) => `${API}/forecasts?accountId=${id}&from=${today}&to=${to}`;

    it('loads every account from ?accountId=all and nets card debt against cash', () => {
      const { c, navigate } = setup({ accountId: 'all' });
      http.expectOne(url(1)).flush(forecast(1, [])); // opening 1000 in checking
      http.expectOne(url(2)).flush(forecast(2, [])); // 1000 owed on the card
      expect(c.combined()).toBe(true);
      expect(c.balanceLabel()).toBe('Net');
      expect(c.forecast()?.openingBalance).toBe(0);
      expect(navigate).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ queryParams: { accountId: 'all', from: today, to } }),
      );
    });

    it('names the account each event happens on', () => {
      const { c } = setup({ accountId: 'all' });
      http.expectOne(url(1)).flush(
        forecast(1, [
          {
            date: '2030-01-05',
            amountChange: 2000,
            resultingBalance: 3000,
            events: [event(1, 'Paycheck', 2000, 'CREDIT', 'INCOME')],
          },
        ]),
      );
      http.expectOne(url(2)).flush(forecast(2, []));
      const paycheck = c.rows()[0].events[0];
      expect(c.sourceAccountName(paycheck)).toBe('Checking');
    });

    it('fetches only the included accounts after one is left out', () => {
      const { c } = setup({ accountId: 'all' });
      http.expectOne(url(1)).flush(forecast(1, []));
      http.expectOne(url(2)).flush(forecast(2, []));

      c.toggleIncluded(2);
      http.expectOne(url(1)).flush(forecast(1, []));
      http.expectNone(url(2));
      expect(c.forecast()?.openingBalance).toBe(1000);

      c.toggleIncluded(1);
      http.expectNone((r) => r.url === `${API}/forecasts`);
      expect(c.forecast()).toBeNull();
    });

    it('switches back to a single account', () => {
      const { c } = setup({ accountId: 'all' });
      http.expectOne(url(1)).flush(forecast(1, []));
      http.expectOne(url(2)).flush(forecast(2, []));
      c.selectAccount('2');
      http.expectOne(url(2)).flush(forecast(2, []));
      expect(c.combined()).toBe(false);
      expect(c.balanceLabel()).toBe('Owed');
    });
  });

  function forecast(accountId: number, projections: Forecast['projections']): Forecast {
    return {
      accountId,
      from: today,
      to: addDaysIso(today, 90),
      openingBalance: 1000,
      projections,
      finalBalance: 1000,
    };
  }

  function event(
    accountId: number,
    description: string,
    amount: number,
    direction: 'DEBIT' | 'CREDIT',
    eventType: 'INCOME' | 'EXPENSE' | 'TRANSFER',
  ) {
    return {
      description,
      amount,
      eventDate: '2030-01-01',
      eventType,
      direction,
      accountId,
      category: null,
      plannedTransactionId: 1,
      amountBasis: null as AmountBasis | null,
    };
  }
});
