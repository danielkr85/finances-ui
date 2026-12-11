import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { account, category, planned } from '../../testing/api-fixtures';
import { PlannedTransactionListComponent } from './planned-transaction-list.component';

const API = environment.apiUrl;

describe('PlannedTransactionListComponent', () => {
  let fixture: ComponentFixture<PlannedTransactionListComponent>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [PlannedTransactionListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlannedTransactionListComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    http
      .expectOne(`${API}/planned-transactions`)
      .flush([
        planned(1, { name: 'Rent', amount: 1500, category: category(1, 'Housing') }),
        planned(2, { name: 'Amex payment', amount: 5000, type: 'TRANSFER', targetAccountId: 2 }),
        planned(3, { name: 'Salary', amount: 4000, type: 'INCOME' }),
        planned(4, { name: 'Vet', amount: 60, accountId: 2, category: category(2, 'Pets') }),
      ]);
    http.expectOne(`${API}/accounts`).flush([account(1, 'Checking'), account(2, 'Amex')]);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  const names = () => [...page.querySelectorAll('.card-title')].map((el) => el.textContent?.trim());

  async function search(text: string) {
    const input = page.querySelector<HTMLInputElement>('#plannedSearch')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function click(text: string) {
    [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!.click();
    await fixture.whenStable();
  }

  it('searches names, categories and accounts, ignoring case and outer spaces', async () => {
    await search(' REN ');
    expect(names()).toEqual(['Rent']);
    await search('pets');
    expect(names()).toEqual(['Vet']);
    await search('amex');
    expect(names()).toEqual(['Amex payment', 'Vet']);
  });

  it('clears the search box along with the other filters', async () => {
    await search('amex');
    await click('Transfers');
    expect(names()).toEqual(['Amex payment']);
    await click('Clear filters');
    expect(names()).toHaveLength(4);
    expect(page.querySelector<HTMLInputElement>('#plannedSearch')!.value).toBe('');
  });

  it('sorts by the chosen field and flips the direction', async () => {
    expect(names()).toEqual(['Amex payment', 'Rent', 'Salary', 'Vet']);

    const select = page.querySelector<HTMLSelectElement>('#plannedSort')!;
    select.value = 'AMOUNT';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(names()).toEqual(['Amex payment', 'Salary', 'Rent', 'Vet']);

    page.querySelector<HTMLButtonElement>('[aria-label^="Descending"]')!.click();
    await fixture.whenStable();
    expect(names()).toEqual(['Vet', 'Rent', 'Salary', 'Amex payment']);
  });

  it('marks the chosen type as pressed', async () => {
    await click('Income');
    expect(names()).toEqual(['Salary']);
    const pressed = page.querySelectorAll('.type-filter [aria-pressed="true"]');
    expect([...pressed].map((b) => b.textContent?.trim())).toEqual(['Income']);
  });
});
