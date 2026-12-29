import { Routes } from '@angular/router';
import { InvoiceFormComponent } from './components/invoice-form/invoice-form.component';
import { CreateCustomerFormComponent } from './components/create-customer-form/create-customer-form.component';
import { InvoiceLookupComponent } from './components/invoice-lookup/invoice-lookup.component';
import { InvoiceXmlLookupComponent } from './components/invoice-xml-lookup/invoice-xml-lookup.component';
import { Login } from './components/login/login';
import { authGuard } from './guards/auth-guard';

export const routes: Routes = [
  { path: 'login', component: Login },
  { path: '', redirectTo: 'invoices', pathMatch: 'full' },
  { path: 'invoices', component: InvoiceFormComponent, canActivate: [authGuard] },
  { path: 'invoices/lookup', component: InvoiceLookupComponent, canActivate: [authGuard] },
  { path: 'invoices/xml', component: InvoiceXmlLookupComponent, canActivate: [authGuard] },
  { path: 'customers', component: CreateCustomerFormComponent, canActivate: [authGuard] },
  
];
