import { Routes } from '@angular/router';
import { InvoiceFormComponent } from './components/invoice-form/invoice-form.component';
import { CreateCustomerFormComponent } from './components/create-customer-form/create-customer-form.component';

export const routes: Routes = [
  { path: '', redirectTo: 'invoices', pathMatch: 'full' },
  { path: 'invoices', component: InvoiceFormComponent },
  { path: 'customers/create', component: CreateCustomerFormComponent },
];
