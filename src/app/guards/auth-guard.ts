import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { UserAuth } from '../services/user-auth';

export const authGuard: CanActivateFn = (route, state) => {

  const authService = inject(UserAuth);
  const router = inject(Router);

  if(authService.isLoggedIn()){
  return true;
  }

  return router.createUrlTree(['/login']);
};
