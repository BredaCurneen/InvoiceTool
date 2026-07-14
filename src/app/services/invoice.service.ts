import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

// ── Invoice types ─────────────────────────────────────────────────────────────

export interface LineItem {
  name: string;
  rate: number;
  quantity: number;
  tax_rate: number;
  tax_category: 'S' | 'Z' | 'E' | 'AE' | 'K' | 'O';
}

export interface InvoicePayload {
  customer_id: string;
  invoice_currency: string;
  tax_point_date?: string;
  line_items: LineItem[];
}

export interface InvoiceResponse {
  message: string;
  invoice: {
    invoice_id: string;
    invoice_number: string;
    status: string;
    total: number;
    [key: string]: unknown;
  };
}

// ── Customer (contact) types ──────────────────────────────────────────────────

export interface BillingAddress {
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
}

export interface ContactPerson {
  first_name: string;
  last_name?: string;
  email: string;
}

export interface CreateCustomerPayload {
  contact_name: string;
  company_name?: string;
  billing_address?: BillingAddress;
  contact_persons: ContactPerson[];
}

export interface CreateCustomerResponse {
  code: number;
  message: string;
  contact: {
    contact_id: string;
    contact_name: string;
    company_name?: string;
    status: string;
    [key: string]: unknown;
  };
}

// ── Customer list types ───────────────────────────────────────────────────────

export interface Customer {
  contact_id: string;
  contact_name: string;
  email?: string;
  company_name?: string;
  status?: string;
}

export interface CustomerInvoice {
  invoice_id: string;
  invoice_number: string;
  date: string;
  status: string;
  total: number;
  currency_code: string;
}

// ── Invoice lookup types ──────────────────────────────────────────────────────

export interface ZohoLineItem {
  name: string;
  rate: number;
  quantity: number;
  tax_percentage?: number;
  [key: string]: unknown;
}

export interface InvoiceLookupResult {
  invoice_id: string;
  invoice_number: string;
  date: string;
  due_date?: string;
  status: string;
  customer_id: string;
  customer_name: string;
  total: number;
  balance: number;
  currency_code: string;
  line_items?: ZohoLineItem[];
  [key: string]: unknown;
}

// ── Service ───────────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class InvoiceService {
  // Update if backend runs on a different host/port
  private readonly API_URL = 'http://localhost:3000';

  constructor(private http: HttpClient) {}

  createInvoice(payload: InvoicePayload): Observable<InvoiceResponse> {
    return this.http
      .post<InvoiceResponse>(`${this.API_URL}/invoices/create`, payload)
      .pipe(catchError(this.handleError));
  }

  createCustomer(payload: CreateCustomerPayload): Observable<CreateCustomerResponse> {
    return this.http
      .post<CreateCustomerResponse>(`${this.API_URL}/customers/create`, payload)
      .pipe(catchError(this.handleError));
  }

  lookupInvoice(invoiceNumber: string): Observable<InvoiceLookupResult> {
    return this.http
      .get<InvoiceLookupResult>(
        `${this.API_URL}/invoices/get/${encodeURIComponent(invoiceNumber)}`,
      )
      .pipe(catchError(this.handleError));
  }

  getCustomers(): Observable<Customer[]> {
    return this.http
      .get<{ contacts: Customer[] }>(`${this.API_URL}/customers`)
      .pipe(
        map(res => res.contacts ?? []),
        catchError(this.handleError),
      );
  }

  getInvoicesByCustomer(customerId: string): Observable<CustomerInvoice[]> {
    return this.http
      .get<{ invoices: CustomerInvoice[] }>(
        `${this.API_URL}/invoices/by-customer/${encodeURIComponent(customerId)}`,
      )
      .pipe(
        map(res => res.invoices ?? []),
        catchError(this.handleError),
      );
  }

  getInvoiceXml(invoiceId: string, lineItems: LineItem[]): Observable<string> {
    return this.http
      .post(
        `${this.API_URL}/invoices/xml/${encodeURIComponent(invoiceId)}`,
        { line_items: lineItems },
        { responseType: 'text' },
      )
      .pipe(catchError(this.handleError));
  }

  private handleError(err: HttpErrorResponse): Observable<never> {
    const message = (err.error as { error?: string })?.error ?? err.message ?? 'Unknown error';
    return throwError(() => new Error(message));
  }
}
