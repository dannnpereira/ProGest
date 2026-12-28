import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { tokenInterceptor } from './core/token.interceptor';
import { demoInterceptor } from './demo/demo.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // withComponentInputBinding: o ?q= da busca do topo chega como input na tela de aprovação
    provideRouter(routes, withComponentInputBinding()),
    // demoInterceptor primeiro: na demonstração nenhuma chamada chega ao servidor
    provideHttpClient(withFetch(), withInterceptors([demoInterceptor, tokenInterceptor])),
  ],
};
