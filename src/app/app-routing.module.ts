import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { RequestFormComponent } from './request-form/request-form.component';
import { UserResolver } from './user.resolver';
import { AuthGuard } from './auth.guard';
import { AdminDashboardComponent } from './admin-dashboard/admin-dashboard.component'; 
import { HomeComponent } from './home/home.component';
import { RegisterComponent } from './register/register.component';
import { SnackListComponent } from './snack-list/snack-list.component';

const routes: Routes = [
  { path: '', component: HomeComponent }, // Default route
  { path: 'register', component: RegisterComponent },
  { path: 'login', component: LoginComponent },
  { path: 'request', component: RequestFormComponent, canActivate: [AuthGuard] },
  { path: 'admin', component: AdminDashboardComponent, canActivate: [AuthGuard], data: { adminOnly: true } },
  { path: 'snack-list', component: SnackListComponent, canActivate: [AuthGuard] },
  { path: '**', redirectTo: '/login' }, //404 errors
  { 
    path: 'request', 
    component: RequestFormComponent, 
    resolve: {
      user: UserResolver  // Add the resolver to the route
    } 
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
