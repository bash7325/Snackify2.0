import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// Adds the login token to every API call, and sends the user back to the
// login page if the API says their session is no longer valid.
@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(private authService: AuthService, private router: Router) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.authService.getToken();
    const authReq = token
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    return next.handle(authReq).pipe(
      catchError((error: HttpErrorResponse) => {
        // A 401 on the login form just means a wrong password; anywhere else
        // it means the session expired or the account is gone.
        if (error.status === 401 && !req.url.endsWith('/login')) {
          this.authService.logout();
          this.router.navigate(['/login'], { queryParams: { expired: 'true' } });
        }
        return throwError(() => error);
      })
    );
  }
}
