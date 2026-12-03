import { Routes } from '@angular/router';
import { ChatComponent } from './features/chat/chat.component';
import { LoginComponent } from './features/login/login.component';
import { authGuard } from './core/guards/auth.guard';
import { DniLoginComponent } from './features/dni-login/dni-login.component';
import { ChatSelectorComponent } from './features/chat-selector/chat-selector.component';
import { clienteAuthGuard } from './core/guards/cliente-auth.guard';
import { PrivacyNoticeComponent } from './features/privacy-notice/privacy-notice.component';
import { PasswordRecoveryComponent } from './features/password-recovery/password-recovery.component';

export const routes: Routes = [
  { path: '', redirectTo: 'dni-login', pathMatch: 'full' },
  { path: 'privacidad', component: PrivacyNoticeComponent },
  { path: 'dni-login', component: DniLoginComponent },
  { path: 'seleccionar-chat', component: ChatSelectorComponent, canActivate: [clienteAuthGuard] },
  { path: 'chat', component: ChatComponent, canActivate: [clienteAuthGuard] },
  { path: 'login', component: LoginComponent },
  { path: 'recuperar-acceso', component: PasswordRecoveryComponent, data: { mode: 'request' } },
  { path: 'restablecer-clave', component: PasswordRecoveryComponent, data: { mode: 'reset' } },
  {
    path: 'admin',
    canActivate: [authGuard],
    loadComponent: () => import('./features/admin/admin.component').then(module => module.AdminComponent)
  },
  {
    path: 'metricas',
    canActivate: [authGuard],
    loadComponent: () => import('./features/metricas/metricas.component').then(module => module.MetricasComponent)
  },
  { path: '**', redirectTo: 'dni-login' }
];
