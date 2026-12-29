import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { UserAuth } from '../../services/user-auth'

@Component({
  selector: 'app-login',
  imports: [ CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {

  private authService = inject(UserAuth);
  private router = inject(Router);

  email = '';
  password = '';
  errorMessage = '';
  loading = false;

  login(){
    this.errorMessage = '';
    this.loading = true;

    this.authService.login(this.email, this.password)
    .subscribe({

      next: () => {
        this.loading = false;

      // Redirect after successful login
      this.router.navigate(['/invoices']);    
    },
    error: () => {
      this.loading = false;
      this.errorMessage = 'Invalid email or password';
    }
  });
}
}
