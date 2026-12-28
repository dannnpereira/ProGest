import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, map } from 'rxjs';
import { SessaoService } from '../core/sessao.service';
import type { ApiDemo } from './api-demo';

// Carregado só quando alguém abre a demonstração, para não pesar no login de quem trabalha.
let api: Promise<{ api: ApiDemo; ErroDemo: typeof import('./api-demo').ErroDemo }> | undefined;

const carregarApi = () =>
  (api ??= import('./api-demo').then(m => ({ api: new m.ApiDemo(), ErroDemo: m.ErroDemo })));

/**
 * Na sessão de demonstração, NENHUMA chamada para /api/ sai do navegador: a resposta
 * vem dos dados fictícios de api-demo.ts. Precisa ser o primeiro interceptor.
 */
export const demoInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || !inject(SessaoService).demonstracao()) return next(req);

  return from(carregarApi()).pipe(
    map(({ api, ErroDemo }) => {
      const url = req.urlWithParams;
      try {
        return new HttpResponse({ status: 200, url, body: api.responder(req.method, url, req.body) });
      } catch (e) {
        if (!(e instanceof ErroDemo)) throw e;
        throw new HttpErrorResponse({ status: e.status, url, error: { message: e.message } });
      }
    }),
  );
};
