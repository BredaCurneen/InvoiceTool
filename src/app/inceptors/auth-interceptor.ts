import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { UserAuth } from '../services/user-auth';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  
  const authService = inject(UserAuth);
  const token = authService.getToken();

  // Only attach tokens to our own backend
  const isBackendRequest = req.url.startsWith('http://localhost:3000/');

  // Login does not require a token
  const isLoginRequest = req.url === 'http://localhost:3000/user-auth/login';

  if(token && isBackendRequest && !isLoginRequest){

    const authenticatedRequest = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    });

    return next(authenticatedRequest);
  }

  return next(req);
};
