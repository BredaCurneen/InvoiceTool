import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import { switchMap } from 'rxjs/operators';
import {
  InvoiceService,
  CreateCustomerPayload,
  Customer,
  CustomerInvoice,
  InvoiceLookupResult,
  ZohoLineItem,
  LineItem,
} from '../../services/invoice.service';

@Component({
  selector: 'app-create-customer-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './create-customer-form.component.html',
  styleUrl: './create-customer-form.component.css',
})
export class CreateCustomerFormComponent implements OnInit {

  // ── Customer list ──────────────────────────────────────────
  customers: Customer[] = [];
  selectedCustomer: Customer | null = null;
  isLoadingCustomers = false;
  customerError = '';

  // ── Invoice list for selected customer ─────────────────────
  invoices: CustomerInvoice[] = [];
  isLoadingInvoices = false;
  invoiceError = '';

  // ── Customer detail view ───────────────────────────────────
  detailedCustomer: Customer | null = null;
  rightPanelMode: 'empty' | 'invoices' | 'details' = 'empty';

  // ── XML download ───────────────────────────────────────────
  downloadingInvoiceId: string | null = null;
  xmlError = '';

  // ── Create customer form ───────────────────────────────────
  showCreateForm = false;
  form: FormGroup;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

  constructor(
    private fb: FormBuilder,
    private invoiceService: InvoiceService,
  ) {
    this.form = this.fb.group({
      contact_name: ['', Validators.required],
      company_name: [''],
      billing_address: this.fb.group({
        address: [''],
        city: [''],
        state: [''],
        zip: [''],
        country: [''],
      }),
      contact_persons: this.fb.array([this.buildPerson()]),
    });
  }

  ngOnInit(): void {
    this.loadCustomers();
  }

  // ── Customer list ──────────────────────────────────────────

  loadCustomers(): void {
    this.isLoadingCustomers = true;
    this.customerError = '';
    this.invoiceService.getCustomers().subscribe({
      next: (list) => {
        this.customers = list;
        this.isLoadingCustomers = false;
      },
      error: (err: Error) => {
        this.customerError = err.message;
        this.isLoadingCustomers = false;
      },
    });
  }

  viewDetails(customer: Customer): void {
    this.detailedCustomer = customer;
    this.rightPanelMode = 'details';
  }

  selectCustomer(customer: Customer): void {
    if (this.selectedCustomer?.contact_id === customer.contact_id && this.rightPanelMode === 'invoices') return;
    this.selectedCustomer = customer;
    this.detailedCustomer = null;
    this.rightPanelMode = 'invoices';
    this.invoices = [];
    this.invoiceError = '';
    this.xmlError = '';
    this.isLoadingInvoices = true;

    this.invoiceService.getInvoicesByCustomer(customer.contact_id).subscribe({
      next: (list) => {
        this.invoices = list;
        this.isLoadingInvoices = false;
      },
      error: (err: Error) => {
        this.invoiceError = err.message;
        this.isLoadingInvoices = false;
      },
    });
  }

  // ── XML download ───────────────────────────────────────────

  downloadXml(invoice: CustomerInvoice): void {
    if (this.downloadingInvoiceId === invoice.invoice_id) return;
    this.downloadingInvoiceId = invoice.invoice_id;
    this.xmlError = '';

    this.invoiceService.lookupInvoice(invoice.invoice_number).pipe(
      switchMap((full: InvoiceLookupResult) => {
        const lineItems: LineItem[] = (full.line_items ?? []).map((item: ZohoLineItem) => ({
          name: item.name,
          rate: item.rate,
          quantity: item.quantity,
          tax_rate: (item.tax_percentage as number) ?? 0,
          tax_category: 'S' as const,
        }));
        return this.invoiceService.getInvoiceXml(full.invoice_id, lineItems);
      }),
    ).subscribe({
      next: (xml: string) => {
        this.triggerDownload(xml, invoice.invoice_number);
        this.downloadingInvoiceId = null;
      },
      error: (err: Error) => {
        this.xmlError = err.message;
        this.downloadingInvoiceId = null;
      },
    });
  }

  private triggerDownload(xml: string, invoiceNumber: string): void {
    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoiceNumber}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Create form toggle ─────────────────────────────────────

  toggleCreateForm(): void {
    this.showCreateForm = !this.showCreateForm;
    if (!this.showCreateForm) {
      this.successMessage = '';
      this.errorMessage = '';
    }
  }

  // ── Getters ────────────────────────────────────────────────

  get contactPersons(): FormArray {
    return this.form.get('contact_persons') as FormArray;
  }

  get billingAddress(): FormGroup {
    return this.form.get('billing_address') as FormGroup;
  }

  personAt(index: number): FormGroup {
    return this.contactPersons.at(index) as FormGroup;
  }

  // ── FormArray helpers ──────────────────────────────────────

  buildPerson(): FormGroup {
    return this.fb.group({
      first_name: ['', Validators.required],
      last_name: [''],
      email: ['', [Validators.required, Validators.email]],
    });
  }

  addPerson(): void {
    this.contactPersons.push(this.buildPerson());
  }

  removePerson(index: number): void {
    if (this.contactPersons.length > 1) {
      this.contactPersons.removeAt(index);
    }
  }

  // ── Submit ─────────────────────────────────────────────────

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    this.invoiceService.createCustomer(this.buildPayload()).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        const name = res.contact?.contact_name ?? 'Customer';
        const id   = res.contact?.contact_id;
        this.successMessage = `${name} created successfully${id ? ' — ID: ' + id : ''}.`;
        this.resetForm();
        this.loadCustomers();
      },
      error: (err: Error) => {
        this.isSubmitting = false;
        this.errorMessage = err.message;
      },
    });
  }

  // ── Private helpers ────────────────────────────────────────

  private buildPayload(): CreateCustomerPayload {
    const raw = this.form.value;
    const billing = this.stripEmpty(raw.billing_address);
    return {
      contact_name: raw.contact_name.trim(),
      ...(raw.company_name?.trim() && { company_name: raw.company_name.trim() }),
      ...(billing && { billing_address: billing }),
      contact_persons: raw.contact_persons.map(
        (p: { first_name: string; last_name: string; email: string }) => ({
          first_name: p.first_name.trim(),
          ...(p.last_name?.trim() && { last_name: p.last_name.trim() }),
          email: p.email.trim(),
        }),
      ),
    };
  }

  private stripEmpty(obj: Record<string, string>): Record<string, string> | undefined {
    const cleaned = Object.fromEntries(
      Object.entries(obj).filter(([, v]) => v?.trim() !== ''),
    );
    return Object.keys(cleaned).length > 0 ? cleaned : undefined;
  }

  private resetForm(): void {
    this.form.reset();
    this.contactPersons.clear();
    this.contactPersons.push(this.buildPerson());
  }
}
