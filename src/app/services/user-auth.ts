import { Injectable, inject} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';

interface LoginResponse {
  token: string;
}

@Injectable({
  providedIn: 'root',
})
export class UserAuth {

  private http = inject(HttpClient);

  private apiUrl = 'http://localhost:3000/user-auth';

  login(email:string, password:string){

    return this.http.post<LoginResponse>(
      `${this.apiUrl}/login`,
      {email, password}
    ).pipe(
      tap(response => {
        sessionStorage.setItem('token', response.token);
      })
    );
  }

  getToken(): string | null {
    return sessionStorage.getItem('token');
  }

  isLoggedIn(): boolean {
    return !!this.getToken();
  }

  logout(): void {
    sessionStorage.removeItem('token');
  }
  
}
