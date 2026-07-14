import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import { InvoiceService } from '../../services/invoice.service';

@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './invoice-form.component.html',
  styleUrl: './invoice-form.component.css',
})
export class InvoiceFormComponent {
  form: FormGroup;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

  readonly currencies = ['EUR', 'GBP', 'USD', 'CHF', 'SEK', 'NOK', 'DKK'];

  readonly taxCategories = [
    { value: 'S',  label: 'S – Standard' },
    { value: 'Z',  label: 'Z – Zero-rated' },
    { value: 'E',  label: 'E – Exempt' },
    { value: 'AE', label: 'AE – Reverse Charge' },
    { value: 'K',  label: 'K – Intra-community supply' },
    { value: 'O',  label: 'O – Outside scope of VAT' },
  ];

  constructor(
    private fb: FormBuilder,
    private invoiceService: InvoiceService,
  ) {
    this.form = this.fb.group({
      customer_id: ['', Validators.required],
      invoice_currency: ['EUR', Validators.required],
      tax_point_date: [''],
      line_items: this.fb.array([this.buildLineItem()]),
    });
  }

  get lineItems(): FormArray {
    return this.form.get('line_items') as FormArray;
  }

  buildLineItem(): FormGroup {
    return this.fb.group({
      name:         ['', Validators.required],
      rate:         [0,  [Validators.required, Validators.min(0)]],
      quantity:     [1,  [Validators.required, Validators.min(1)]],
      tax_rate:     [23, [Validators.required, Validators.min(0), Validators.max(100)]],
      tax_category: ['S', Validators.required],
    });
  }

  addItem(): void {
    this.lineItems.push(this.buildLineItem());
  }

  removeItem(index: number): void {
    if (this.lineItems.length > 1) {
      this.lineItems.removeAt(index);
    }
  }

  get subtotal(): number {
    return this.lineItems.controls.reduce((sum, ctrl) => {
      return sum + (ctrl.value.rate ?? 0) * (ctrl.value.quantity ?? 0);
    }, 0);
  }

  get vatTotal(): number {
    return this.lineItems.controls.reduce((sum, ctrl) => {
      const lineAmt = (ctrl.value.rate ?? 0) * (ctrl.value.quantity ?? 0);
      return sum + lineAmt * ((ctrl.value.tax_rate ?? 0) / 100);
    }, 0);
  }

  get grandTotal(): number {
    return this.subtotal + this.vatTotal;
  }

  onSubmit(event: Event): void {
    event.preventDefault();

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    this.invoiceService.createInvoice(this.form.value).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        const id = res.invoice?.invoice_number ?? res.invoice?.invoice_id ?? 'N/A';
        this.successMessage = `Invoice ${id} created successfully!`;
        this.resetForm();
      },
      error: (err: Error) => {
        this.isSubmitting = false;
        this.errorMessage = err.message;
      },
    });
  }

  private resetForm(): void {
    this.form.reset({ customer_id: '', invoice_currency: 'EUR', tax_point_date: '' });
    this.lineItems.clear();
    this.lineItems.push(this.buildLineItem());
  }
}
