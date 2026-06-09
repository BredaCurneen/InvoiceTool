import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  FormGroup,
  FormArray,
  Validators,
  ReactiveFormsModule,
} from '@angular/forms';
import { InvoiceService, CreateCustomerPayload } from '../../services/invoice.service';

@Component({
  selector: 'app-create-customer-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './create-customer-form.component.html',
  styleUrl: './create-customer-form.component.css',
})
export class CreateCustomerFormComponent {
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

  // ── Getters for cleaner template access ───────────────────

  get contactPersons(): FormArray {
    return this.form.get('contact_persons') as FormArray;
  }

  get billingAddress(): FormGroup {
    return this.form.get('billing_address') as FormGroup;
  }

  personAt(index: number): FormGroup {
    return this.contactPersons.at(index) as FormGroup;
  }

  // ── FormArray helpers ─────────────────────────────────────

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

  // ── Submission ────────────────────────────────────────────

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    const payload = this.buildPayload();
    
    this.invoiceService.createCustomer(payload).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        const name = res.contact?.contact_name ?? 'Customer';
        const id = res.contact?.contact_id;
        this.successMessage = `${name} created successfully${id ? ' — Contact ID: ' + id : ''}.`;
        this.resetForm();
      },
      error: (err: Error) => {
        this.isSubmitting = false;
        this.errorMessage = err.message;
      },
    });
    console.log('Payload sent:', payload);
  }

  // ── Private helpers ───────────────────────────────────────

  private buildPayload(): CreateCustomerPayload {
    const raw = this.form.value;

    // Strip blank optional address fields; omit billing_address entirely if all empty
    const billing = this.stripEmpty(raw.billing_address);

    return {
      contact_name: raw.contact_name.trim(),
      ...(raw.company_name?.trim() && { company_name: raw.company_name.trim() }),
      ...(billing && { billing_address: billing }),
      contact_persons: raw.contact_persons.map((p: { first_name: string; last_name: string; email: string }) => ({
        first_name: p.first_name.trim(),
        ...(p.last_name?.trim() && { last_name: p.last_name.trim() }),
        email: p.email.trim(),
      })),
    };
  }

  // Returns a new object with empty-string values removed;
  // returns undefined if no values remain (so the caller can omit the key entirely).
  private stripEmpty(
    obj: Record<string, string>,
  ): Record<string, string> | undefined {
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
