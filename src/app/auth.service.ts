import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, tap } from 'rxjs';
import { User } from './user'; 
import { map } from 'rxjs';
import { switchMap } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  register(userData: any): Observable<any> {
    console.log('Registering user:', userData.username);
    return this.http.post<any>(`${this.apiUrl}/register`, userData).pipe(
      switchMap(() => this.login(userData.username, userData.password))
    );
  }

  login(username: string, password: string): Observable<User> {
    console.log('Logging in with:', username);
    return this.http.post<User>(`${this.apiUrl}/login`, { username, password })
      .pipe(
        map(user => this.withoutPassword(user)),
        tap(user => {
          // Store user data in local storage
          localStorage.setItem('user', JSON.stringify(user));
        })
      );
  }

  // Never keep a password hash in the browser, even if an older backend sends one
  private withoutPassword<T extends object>(user: T): T {
    const { password, ...rest } = user as T & { password?: string };
    return rest as T;
  }

  logout(): void {
    localStorage.removeItem('user');
  }

  isLoggedIn(): boolean {
    const userString = localStorage.getItem('user');
    return !!userString;
  }

  getUser(): Observable<User | null> {
    const userString = localStorage.getItem('user');
    let user = userString ? JSON.parse(userString) as User : null;
    // Clean up sessions saved before the login response stopped including the hash
    if (user && 'password' in user) {
      user = this.withoutPassword(user);
      localStorage.setItem('user', JSON.stringify(user));
    }
    console.log('User fetched from local storage:', user);
    return of(user);
  }
  

  isAdmin(): Observable<boolean> {
    return this.getUser().pipe(
      tap(user => console.log('User in isAdmin:', user)),  // Log the user object
      map(user => !!user && user.role === 'Admin')        // Strict equality check for 'Admin'
    );
  }

  // User Management Methods (Admin only)
  getAllUsers(): Observable<User[]> {
    return this.http.get<User[]>(`${this.apiUrl}/users`);
  }

  updateUser(userId: number, userData: {name: string, role: string}): Observable<any> {
    return this.http.put(`${this.apiUrl}/users/${userId}`, userData);
  }

  resetUserPassword(userId: number, newPassword: string): Observable<any> {
    return this.http.put(`${this.apiUrl}/users/${userId}/reset-password`, { newPassword });
  }

  deleteUser(userId: number): Observable<any> {
    return this.http.delete(`${this.apiUrl}/users/${userId}`);
  }
  
}
