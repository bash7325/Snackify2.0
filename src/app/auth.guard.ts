import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import { Observable, map } from 'rxjs';
import { AuthService } from './auth.service';

// Keeps logged-out visitors out of the app pages, and non-admins out of the
// admin dashboard. The API enforces the same rules; this just avoids showing
// pages that can't load anything.
@Injectable({
  providedIn: 'root'
})
export class AuthGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree | Observable<boolean | UrlTree> {
    if (!this.authService.isLoggedIn()) {
      return this.router.createUrlTree(['/login']);
    }
    if (route.data['adminOnly']) {
      return this.authService.isAdmin().pipe(
        map(isAdmin => isAdmin || this.router.createUrlTree(['/request']))
      );
    }
    return true;
  }
}
