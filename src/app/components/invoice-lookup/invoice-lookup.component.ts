import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { InvoiceService, InvoiceLookupResult } from '../../services/invoice.service';

@Component({
  selector: 'app-invoice-lookup',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './invoice-lookup.component.html',
  styleUrl: './invoice-lookup.component.css',
})
export class InvoiceLookupComponent {
  form: FormGroup;
  isLoading = false;
  result: InvoiceLookupResult | null = null;
  errorMessage = '';

  constructor(
    private fb: FormBuilder,
    private invoiceService: InvoiceService,
  ) {
    this.form = this.fb.group({
      invoiceNumber: ['', Validators.required],
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.result = null;
    this.errorMessage = '';

    const invoiceNumber: string = this.form.value.invoiceNumber.trim();

    this.invoiceService.lookupInvoice(invoiceNumber).subscribe({
      next: (data) => {
        this.isLoading = false;
        this.result = data;
      },
      error: (err: Error) => {
        this.isLoading = false;
        this.errorMessage = err.message;
      },
    });
  }

  // Returns a CSS class string for the status badge colour
  statusClass(status: string | undefined): string {
    const map: Record<string, string> = {
      paid: 'status-paid',
      sent: 'status-sent',
      draft: 'status-draft',
      overdue: 'status-overdue',
      void: 'status-void',
      partially_paid: 'status-partial',
    };
    return map[status?.toLowerCase() ?? ''] ?? 'status-default';
  }

  // Pre-formatted JSON for the code block — 2-space indent
  get resultJson(): string {
    return JSON.stringify(this.result, null, 2);
  }
}
