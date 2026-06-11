import { Routes } from '@angular/router';
import { InvoiceFormComponent } from './components/invoice-form/invoice-form.component';
import { CreateCustomerFormComponent } from './components/create-customer-form/create-customer-form.component';
import { InvoiceLookupComponent } from './components/invoice-lookup/invoice-lookup.component';
import { InvoiceXmlLookupComponent } from './components/invoice-xml-lookup/invoice-xml-lookup.component';

export const routes: Routes = [
  { path: '', redirectTo: 'invoices', pathMatch: 'full' },
  { path: 'invoices', component: InvoiceFormComponent },
  { path: 'invoices/lookup', component: InvoiceLookupComponent },
  { path: 'invoices/xml', component: InvoiceXmlLookupComponent },
  { path: 'customers/create', component: CreateCustomerFormComponent },
];
