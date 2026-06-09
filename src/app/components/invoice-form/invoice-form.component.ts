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

  constructor(
    private fb: FormBuilder,
    private invoiceService: InvoiceService,
  ) {
    this.form = this.fb.group({
      customer_id: ['', Validators.required],
      line_items: this.fb.array([this.buildLineItem()]),
    });
  }

  // Convenience getter so the template can access the FormArray
  get lineItems(): FormArray {
    return this.form.get('line_items') as FormArray;
  }

  buildLineItem(): FormGroup {
    return this.fb.group({
      name: ['', Validators.required],
      rate: [0, [Validators.required, Validators.min(0)]],
      quantity: [1, [Validators.required, Validators.min(1)]],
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

  // Live subtotal shown in the summary row
  get subtotal(): number {
    return this.lineItems.controls.reduce((sum, ctrl) => {
      return sum + (ctrl.value.rate ?? 0) * (ctrl.value.quantity ?? 0);
    }, 0);
  }

  onSubmit(): void {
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
    this.form.reset({ customer_id: '', line_items: [] });
    this.lineItems.clear();
    this.lineItems.push(this.buildLineItem());
  }
}
