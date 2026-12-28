// "API" do acesso de demonstração: responde às mesmas rotas do backend com dados
// fictícios que vivem só na memória desta aba. Recarregar a página volta ao começo.

import { isoDia } from '../core/formato';
import { Lancamento, Pedido, PrecoTela, Produto, StatusPedido } from '../core/modelos';
import { BancoDemo, criarBancoDemo } from './dados-demo';
import { ErroDemo, calcularOrcamento } from './regras-demo';

export { ErroDemo } from './regras-demo';

const PRAZO_PADRAO_DIAS = 7;
const PRODUCAO: StatusPedido[] = ['A_FAZER', 'EM_PROCESSO', 'ENTREGUE'];

type Rota = [metodo: string, caminho: RegExp, acao: (corpo: any, id: number, params: URLSearchParams) => unknown];

export class ApiDemo {
  private readonly rotas: Rota[];

  constructor(private readonly banco: BancoDemo = criarBancoDemo()) {
    const b = this.banco;
    this.rotas = [
      ['GET', /^\/api\/erp\/pedidos$/, () => b.pedidos],
      ['POST', /^\/api\/erp\/pedidos\/aprovar$/, c => c.ids.map((id: number) => this.aprovar(id))],
      ['POST', /^\/api\/erp\/pedidos\/(\d+)\/recusar$/, (c, id) => this.recusar(id, c.motivo)],
      ['POST', /^\/api\/erp\/pedidos\/(\d+)\/voltar-para-fila$/, (_, id) => this.voltarParaFila(id)],
      ['POST', /^\/api\/erp\/pedidos\/(\d+)\/pagamento$/, (c, id) => this.pagar(id, c)],
      ['DELETE', /^\/api\/erp\/pedidos\/(\d+)\/pagamento$/, (_, id) =>
        Object.assign(this.pedido(id), { pagoEm: undefined, formaPagamento: undefined })],

      ['GET', /^\/api\/erp\/producao\/pedidos$/, () => b.pedidos.filter(p => PRODUCAO.includes(p.status))],
      ['POST', /^\/api\/erp\/producao\/pedidos\/(\d+)\/avancar$/, (_, id) => this.avancar(id)],
      ['POST', /^\/api\/erp\/producao\/pedidos\/(\d+)\/voltar$/, (_, id) => this.voltarEtapa(id)],

      ['GET', /^\/api\/erp\/financeiro\/lancamentos$/, (_, __, q) =>
        b.lancamentos.filter(l => l.data >= (q.get('de') ?? '') && l.data <= (q.get('ate') ?? '9999'))],
      ...this.cadastro<Lancamento>(/financeiro\/lancamentos/, b.lancamentos),

      ['GET', /^\/api\/erp\/produtos$/, () => b.produtos],
      ...this.cadastro<Produto>(/produtos/, b.produtos, (novo, id) => {
        novo.chave = b.produtos.find(p => p.id === id)?.chave ?? `PROD_${id}`;
      }),
      ['GET', /^\/api\/erp\/precos$/, () => b.precos],
      ...this.cadastro<PrecoTela>(/precos/, b.precos, (novo, id) => this.exigirPrecoUnico(novo, id)),
      ['GET', /^\/api\/erp\/regras-orcamento$/, () => b.regras],
      ['PUT', /^\/api\/erp\/regras-orcamento$/, c => Object.assign(b.regras, c)],
      ['POST', /^\/api\/orcamento$/, c => calcularOrcamento(b, c)],

      ['POST', /^\/api\/erp\/clientes\/busca$/, c => this.buscarCliente(c.cpf)],
      ['POST', /^\/api\/erp\/clientes$/, c => this.cadastrarCliente(c)],
      ['POST', /^\/api\/erp\/clientes\/(\d+)\/link-senha$/, () => ({
        // Endereço reservado para exemplos (RFC 2606): não leva a lugar nenhum
        link: 'https://site.example/nova-senha?demonstracao',
        expiraEm: new Date(Date.now() + 24 * 3_600_000).toISOString(),
      })],
    ];
  }

  /** Devolve uma cópia, como faria a rede: a tela nunca mexe direto nos dados daqui. */
  responder(metodo: string, url: string, corpo?: unknown): unknown {
    const [caminho, busca] = url.split('?');
    for (const [m, padrao, acao] of this.rotas) {
      const achou = m === metodo && padrao.exec(caminho);
      if (achou) {
        return structuredClone(acao(structuredClone(corpo ?? {}), Number(achou[1]), new URLSearchParams(busca)) ?? null);
      }
    }
    // Rota desconhecida nunca segue para o servidor de verdade
    throw new ErroDemo(501, 'Esta ação não está disponível na demonstração.');
  }

  // ---------- Pedidos (mesmas regras do PedidoClienteService) ----------

  private pedido(id: number): Pedido {
    const p = this.banco.pedidos.find(x => x.id === id);
    if (!p) throw new ErroDemo(404, 'Pedido não encontrado.');
    return p;
  }

  private exigir(p: Pedido, ...permitidos: StatusPedido[]): void {
    if (!permitidos.includes(p.status)) {
      throw new ErroDemo(409, `O pedido ${p.codigo} não pode mudar a partir da etapa atual.`);
    }
  }

  private aprovar(id: number): Pedido {
    const p = this.pedido(id);
    this.exigir(p, 'AGUARDANDO_APROVACAO');
    const agora = new Date();
    return Object.assign(p, {
      status: 'A_FAZER', aprovadoEm: agora.toISOString(),
      previsaoEntrega: isoDia(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + PRAZO_PADRAO_DIAS)),
    });
  }

  private recusar(id: number, motivo?: string): Pedido {
    const p = this.pedido(id);
    this.exigir(p, 'AGUARDANDO_APROVACAO');
    return Object.assign(p, {
      status: 'RECUSADO', recusadoEm: new Date().toISOString(), motivoRecusa: motivo?.trim() || undefined,
    });
  }

  private voltarParaFila(id: number): Pedido {
    const p = this.pedido(id);
    this.exigir(p, 'A_FAZER', 'RECUSADO');
    if (p.pagoEm) throw new ErroDemo(409, `O pedido ${p.codigo} já foi pago. Estorne o pagamento no Financeiro antes.`);
    return Object.assign(p, {
      status: 'AGUARDANDO_APROVACAO', aprovadoEm: undefined, recusadoEm: undefined,
      motivoRecusa: undefined, previsaoEntrega: undefined,
    });
  }

  private avancar(id: number): Pedido {
    const p = this.pedido(id);
    this.exigir(p, 'A_FAZER', 'EM_PROCESSO');
    const agora = new Date().toISOString();
    return Object.assign(p, p.status === 'A_FAZER'
      ? { status: 'EM_PROCESSO', producaoIniciadaEm: agora }
      : { status: 'ENTREGUE', entregueEm: agora });
  }

  private voltarEtapa(id: number): Pedido {
    const p = this.pedido(id);
    this.exigir(p, 'EM_PROCESSO', 'ENTREGUE');
    return Object.assign(p, p.status === 'ENTREGUE'
      ? { status: 'EM_PROCESSO', entregueEm: undefined }
      : { status: 'A_FAZER', producaoIniciadaEm: undefined });
  }

  private pagar(id: number, c: { data?: string; forma?: Pedido['formaPagamento'] }): Pedido {
    const p = this.pedido(id);
    this.exigir(p, ...PRODUCAO);
    if (!c.data || !c.forma) throw new ErroDemo(400, 'Informe a data e a forma de pagamento.');
    if (c.data > isoDia()) throw new ErroDemo(400, 'A data do pagamento não pode ser no futuro.');
    return Object.assign(p, { pagoEm: c.data, formaPagamento: c.forma });
  }

  // ---------- Cadastros ----------

  /** Criar, alterar e excluir de uma lista simples. */
  private cadastro<T extends { id: number }>(
    recurso: RegExp, lista: T[], antes: (novo: T, id: number) => void = () => undefined,
  ): Rota[] {
    const base = `^/api/erp/${recurso.source}`;
    const posicao = (id: number) => {
      const i = lista.findIndex(x => x.id === id);
      if (i < 0) throw new ErroDemo(404, 'Registro não encontrado.');
      return i;
    };
    let proximo = Math.max(0, ...lista.map(x => x.id)) + 1;
    return [
      ['POST', new RegExp(`${base}$`), corpo => {
        const novo = { ...corpo, id: proximo } as T;
        antes(novo, novo.id);
        proximo++;
        lista.push(novo);
        return novo;
      }],
      ['PUT', new RegExp(`${base}/(\\d+)$`), (corpo, id) => {
        const i = posicao(id);
        const novo = { ...corpo, id } as T;
        antes(novo, id);
        return (lista[i] = novo);
      }],
      ['DELETE', new RegExp(`${base}/(\\d+)$`), (_, id) => {
        lista.splice(posicao(id), 1);
        return null;
      }],
    ];
  }

  private exigirPrecoUnico(novo: PrecoTela, id: number): void {
    if (novo.unidade === 'KG') novo.malha = null;
    const repetido = this.banco.precos.some(o =>
      o.id !== id && o.unidade === novo.unidade && o.arame === novo.arame
      && o.malha === novo.malha && o.tratamento === novo.tratamento);
    if (repetido) throw new ErroDemo(409, 'Já existe um preço para esta combinação. Edite a linha existente.');
  }

  private buscarCliente(cpf: string) {
    const c = this.banco.clientes.find(x => x.cpf === cpf);
    if (!c) throw new ErroDemo(404, 'Cliente não encontrado.');
    return c;
  }

  /** A senha digitada é descartada: não fica guardada nem na memória. */
  private cadastrarCliente(c: { nome: string; cpf: string; telefone: string; email: string }) {
    if (this.banco.clientes.some(x => x.cpf === c.cpf)) throw new ErroDemo(409, 'Este CPF já tem conta no site.');
    const novo = {
      id: this.banco.clientes.length + 1, nome: c.nome, cpf: c.cpf, telefone: c.telefone, email: c.email, temConta: true,
    };
    this.banco.clientes.push(novo);
    return novo;
  }
}
