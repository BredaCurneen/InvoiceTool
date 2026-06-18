import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { InvoiceService, InvoiceLookupResult } from '../../services/invoice.service';
import { switchMap } from 'rxjs/operators';

@Component({
  selector: 'app-invoice-xml-lookup',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './invoice-xml-lookup.component.html',
  styleUrl: './invoice-xml-lookup.component.css',
})
export class InvoiceXmlLookupComponent {
  form: FormGroup;
  isLoading = false;
  errorMessage = '';
  xml = '';
  invoiceNumber = '';

  constructor(private fb: FormBuilder, private invoiceService: InvoiceService) {
    this.form = this.fb.group({
      invoiceNumber: ['', [Validators.required, Validators.minLength(1)]],
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const invoiceNumber = (this.form.value.invoiceNumber as string).trim();
    this.isLoading = true;
    this.errorMessage = '';
    this.xml = '';
    this.invoiceNumber = invoiceNumber;

    // Step 1: resolve invoice number → invoice_id via the existing lookup endpoint.
    // Step 2: fetch XML using the internal invoice_id.
    this.invoiceService
      .lookupInvoice(invoiceNumber)
      .pipe(
        switchMap((invoice: InvoiceLookupResult) => {
          const lineItems = (invoice.line_items ?? []).map(item => ({
            name: item.name,
            rate: item.rate,
            quantity: item.quantity,
            tax_rate: item.tax_percentage ?? 0,
            tax_category: 'S' as const,
          }));
          return this.invoiceService.getInvoiceXml(invoice.invoice_id, lineItems);
        }),
      )
      .subscribe({
        next: (xmlString: string) => {
          this.xml = xmlString;
          this.isLoading = false;
        },
        error: (err: Error) => {
          this.errorMessage = err.message;
          this.isLoading = false;
        },
      });
  }

  downloadXml(): void {
    const blob = new Blob([this.xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.invoiceNumber}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
