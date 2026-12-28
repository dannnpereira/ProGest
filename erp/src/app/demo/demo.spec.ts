import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { cpfValido } from '../core/documentos';
import { Pedido, PrecoTela, Produto } from '../core/modelos';
import { abrirDemonstracao } from '../core/sessao.guard';
import { SessaoService } from '../core/sessao.service';
import { tokenInterceptor } from '../core/token.interceptor';
import { ApiDemo } from './api-demo';
import { CPF_DEMO } from './cpf-demo';
import { criarBancoDemo } from './dados-demo';
import { demoInterceptor } from './demo.interceptor';

const CHAVE = 'progest-erp-sessao';

describe('Acesso de demonstração', () => {
  let http: HttpClient;
  let servidor: HttpTestingController;
  let sessao: SessaoService;

  function preparar() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'demonstracao', canActivate: [abrirDemonstracao], children: [] },
          { path: 'aprovacao', children: [] }, { path: 'producao', children: [] },
        ]),
        provideHttpClient(withInterceptors([demoInterceptor, tokenInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    servidor = TestBed.inject(HttpTestingController);
    sessao = TestBed.inject(SessaoService);
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('o link /demonstracao abre o painel como administrador, só nesta aba', async () => {
    preparar();
    await TestBed.inject(Router).navigateByUrl('/demonstracao');
    expect(TestBed.inject(Router).url).toBe('/aprovacao');
    expect(sessao.demonstracao()).toBe(true);
    expect(sessao.ehAdmin()).toBe(true);
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('não troca a sessão de quem já está logado', async () => {
    localStorage.setItem(CHAVE, JSON.stringify({
      token: 'real', expiraEm: new Date(Date.now() + 3_600_000).toISOString(),
      usuario: { id: 1, nome: 'Func', email: 'f@exemplo.com', perfil: 'FUNCIONARIO' },
    }));
    preparar();
    await TestBed.inject(Router).navigateByUrl('/demonstracao');
    expect(sessao.demonstracao()).toBe(false);
    expect(sessao.token).toBe('real');
    expect(TestBed.inject(Router).url).toBe('/producao');
  });

  it('nenhuma chamada para /api chega ao servidor, nem as desconhecidas', async () => {
    preparar();
    sessao.entrarNaDemonstracao();
    const pedidos = await firstValueFrom(http.get<Pedido[]>('/api/erp/pedidos'));
    expect(pedidos.length).toBeGreaterThan(0);
    const erro = await firstValueFrom(http.delete('/api/erp/rota-nova')).catch(e => e);
    expect(erro).toBeInstanceOf(HttpErrorResponse);
    expect(erro.status).toBe(501);
    servidor.verify();
  });

  it('fora da demonstração as chamadas seguem para o servidor', () => {
    preparar();
    http.get('/api/erp/pedidos').subscribe();
    servidor.expectOne('/api/erp/pedidos').flush([]);
  });
});

describe('ApiDemo', () => {
  let api: ApiDemo;
  const pedidos = () => api.responder('GET', '/api/erp/pedidos') as Pedido[];
  const comStatus = (s: string) => pedidos().find(p => p.status === s)!;

  beforeEach(() => { api = new ApiDemo(); });

  it('monta os dados em qualquer dia do ano, sem nada no futuro', () => {
    for (const dia of ['2026-01-01T09:00', '2026-03-31T22:00', '2028-02-29T12:00', '2026-12-31T23:30']) {
      const agora = new Date(dia);
      const b = criarBancoDemo(agora);
      const hoje = dia.slice(0, 10);
      expect(b.lancamentos.every(l => l.data <= hoje && !isNaN(Date.parse(l.data)))).toBe(true);
      for (const p of b.pedidos) {
        const linha = [p.criadoEm, p.aprovadoEm, p.producaoIniciadaEm, p.entregueEm].filter(Boolean);
        expect([...linha].sort()).toEqual(linha);
        expect(linha.every(x => new Date(x!) <= agora)).toBe(true);
        expect(!p.pagoEm || p.pagoEm <= hoje).toBe(true);
      }
    }
  });

  it('telefones e e-mails não podem ser de ninguém', () => {
    for (const p of pedidos()) {
      expect(p.cliente.telefone.startsWith('00')).toBe(true);
      expect(p.cliente.email).toContain('@exemplo.com.br');
    }
  });

  it('leva um pedido da fila até a entrega e registra o pagamento', () => {
    const { id } = comStatus('AGUARDANDO_APROVACAO');
    const [aprovado] = api.responder('POST', '/api/erp/pedidos/aprovar', { ids: [id] }) as Pedido[];
    expect(aprovado.status).toBe('A_FAZER');
    expect(aprovado.previsaoEntrega).toBeTruthy();
    api.responder('POST', `/api/erp/producao/pedidos/${id}/avancar`, {});
    const entregue = api.responder('POST', `/api/erp/producao/pedidos/${id}/avancar`, {}) as Pedido;
    expect(entregue.status).toBe('ENTREGUE');
    expect(() => api.responder('POST', `/api/erp/producao/pedidos/${id}/avancar`, {})).toThrow();
    const pago = api.responder('POST', `/api/erp/pedidos/${id}/pagamento`, { data: '2026-01-05', forma: 'PIX' }) as Pedido;
    expect(pago.pagoEm).toBe('2026-01-05');
  });

  it('recusa e desfaz', () => {
    const { id } = comStatus('AGUARDANDO_APROVACAO');
    expect((api.responder('POST', `/api/erp/pedidos/${id}/recusar`, { motivo: ' teste ' }) as Pedido).motivoRecusa).toBe('teste');
    const volta = api.responder('POST', `/api/erp/pedidos/${id}/voltar-para-fila`, {}) as Pedido;
    expect(volta.status).toBe('AGUARDANDO_APROVACAO');
    expect(volta.motivoRecusa).toBeUndefined();
  });

  it('o orçamento usa o preço alterado em Produtos e Valores', () => {
    const corpo = { arame: 'FIO_12', malha: 'MALHA_2', tratamento: 'GALVANIZADA', alturaM: 2, comprimentoM: 10, entrega: false, cep: null };
    // 20 m² x 33 a prazo + 10 m x 5 de acessórios; à vista: 20 x 30 + 50 - 5%
    expect(api.responder('POST', '/api/orcamento', corpo)).toMatchObject({ materiaPrima: 660, acessorios: 50, desconto: 62.5, total: 647.5 });
    const preco = (api.responder('GET', '/api/erp/precos') as PrecoTela[])[0];
    const { id, ...dados } = preco;
    api.responder('PUT', `/api/erp/precos/${id}`, { ...dados, valorVista: 40, valorPrazo: 40 });
    expect(api.responder('POST', '/api/orcamento', corpo)).toMatchObject({ total: 847.5 });
  });

  it('cadastra, altera e exclui um produto sem perder a chave', () => {
    const novo = api.responder('POST', '/api/erp/produtos', { nome: 'Novo', categoria: 'ARAME', ativo: true, valor: 1 }) as Produto;
    expect(novo.chave).toBe(`PROD_${novo.id}`);
    const alterado = api.responder('PUT', `/api/erp/produtos/${novo.id}`, { nome: 'Outro', categoria: 'ARAME', ativo: true, valor: 1 }) as Produto;
    expect(alterado).toMatchObject({ nome: 'Outro', chave: novo.chave });
    expect(api.responder('DELETE', `/api/erp/produtos/${novo.id}`)).toBeNull();
    expect((api.responder('GET', '/api/erp/produtos') as Produto[]).some(p => p.id === novo.id)).toBe(false);
  });

  it('filtra os lançamentos pelo período', () => {
    const todos = api.responder('GET', '/api/erp/financeiro/lancamentos?de=2000-01-01&ate=2999-12-31') as unknown[];
    expect(todos.length).toBeGreaterThan(100);
    expect(api.responder('GET', '/api/erp/financeiro/lancamentos?de=2000-01-01&ate=2000-12-31')).toEqual([]);
  });

  it('acha o cliente pelo CPF de teste e não guarda a senha de quem é cadastrado', () => {
    expect(cpfValido(CPF_DEMO)).toBe(true);
    expect(api.responder('POST', '/api/erp/clientes/busca', { cpf: '12345678909' })).toMatchObject({ temConta: true });
    const c = api.responder('POST', '/api/erp/clientes', { nome: 'A', cpf: '52998224725', telefone: '1', email: 'a@b.c', senha: 'segredo' });
    expect(JSON.stringify(c)).not.toContain('segredo');
  });
});
