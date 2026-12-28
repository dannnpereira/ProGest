// As mesmas contas da API (OrcamentoService e PedidoErpResponse), para o orçamento
// da demonstração reagir aos preços que a pessoa mudar em "Produtos e Valores".

import { ClienteErp } from '../core/clientes.service';
import { moeda } from '../core/formato';
import { Pedido } from '../core/modelos';
import { Orcamento, PedidoOrcamento } from '../core/produtos.service';
import type { BancoDemo } from './dados-demo';

/** Erro que a API devolveria: vira um HttpErrorResponse no interceptor. */
export class ErroDemo extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

const reais = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export function calcularOrcamento(banco: BancoDemo, req: PedidoOrcamento): Orcamento {
  const ativo = (chave: string) => banco.produtos.some(p => p.chave === chave && p.ativo);
  const tela = banco.precos.find(t =>
    t.unidade === 'M2' && t.arame === req.arame && t.malha === req.malha && t.tratamento === req.tratamento);
  if (!tela || ![req.arame, req.malha, req.tratamento].every(ativo)) {
    throw new ErroDemo(422, 'Esta combinação não está disponível no momento.');
  }

  const areaM2 = reais(req.alturaM * req.comprimentoM);
  const materiaPrima = reais(areaM2 * (tela.valorPrazo ?? tela.valorVista));
  const acessorioPorMetro = banco.produtos
    .filter(p => p.categoria === 'ACESSORIOS' && p.ativo)
    .reduce((s, p) => s + p.valor, 0);
  const acessorios = reais(req.comprimentoM * acessorioPorMetro);
  const frete = req.entrega ? calcularFrete(req.cep) : { valor: 0, distanciaKm: null, combustivel: null, pedagios: null };

  const desconto = reais(
    Math.max(0, materiaPrima - reais(areaM2 * tela.valorVista))
    + reais((acessorios * banco.regras.descontoAVistaPct) / 100),
  );
  const base = materiaPrima + acessorios;
  const cheio = base + frete.valor;
  const parcelas = Math.max(1, banco.regras.parcelasMax);
  return {
    areaM2, materiaPrima, acessorios, frete, desconto,
    descontoPct: base ? reais((desconto * 100) / base) : 0,
    total: reais(cheio - desconto),
    parcelas,
    valorParcela: reais(cheio / parcelas),
  };
}

function calcularFrete(cep: string | null): Orcamento['frete'] {
  const digitos = (cep ?? '').replace(/\D/g, '');
  if (digitos.length !== 8) return { valor: 150, distanciaKm: null, combustivel: null, pedagios: null };
  const porFaixa: Record<string, number> = { '180': 10, '181': 22, '182': 48, '133': 60 };
  const distanciaKm = porFaixa[digitos.slice(0, 3)] ?? 95;
  const combustivel = reais(distanciaKm * 1.45);
  const pedagios = distanciaKm > 25 ? reais(distanciaKm * 0.75) : 0;
  return { valor: reais(combustivel + pedagios + 50), distanciaKm, combustivel, pedagios };
}

/** Pedido recém-feito no site, no formato que a API manda para o painel. */
export function montarPedido(
  banco: BancoDemo, id: number, cliente: ClienteErp,
  dados: { tela: [string, string, string]; altura: number; metros: number; obra?: [string, string, string] },
  orcamento: Orcamento, criadoEm: Date,
): Pedido {
  const [fio, malha, tratamento] = dados.tela;
  const nome = (chave: string) => banco.produtos.find(p => p.chave === chave)?.nome ?? chave;
  const retirada = 'Retirada na fábrica (Sorocaba/SP)';
  const { obra } = dados;
  return {
    id, codigo: `AM-${1000 + id}`, criadoEm: criadoEm.toISOString(),
    cliente: {
      nome: cliente.nome, tipo: 'Pessoa física',
      documento: `CPF ${cliente.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}`,
      cidade: obra ? obra[2] : 'Retirada', uf: obra ? 'SP' : 'na fábrica',
      telefone: cliente.telefone ?? '', email: cliente.email ?? undefined,
    },
    destino: obra ? `${obra[1]} - ${obra[2]}/SP` : retirada,
    fio, malha, tratamento, alturaM: dados.altura, metragemM: dados.metros,
    fioNome: nome(fio), malhaNome: nome(malha), tratamentoNome: nome(tratamento),
    rolos: `${Math.ceil(dados.metros / 15)} rolos x 15m`,
    frete: obra
      ? { tipo: 'ENTREGA', distanciaKm: orcamento.frete.distanciaKm ?? undefined, descricao: `Entrega técnica própria • ${orcamento.frete.distanciaKm} km` }
      : { tipo: 'RETIRADA', descricao: retirada },
    valorMaterial: reais(orcamento.materiaPrima + orcamento.acessorios - orcamento.desconto),
    valorFrete: orcamento.frete.valor,
    observacao: `Pedido feito pelo site • ${orcamento.parcelas}x de ${moeda(orcamento.valorParcela)}`,
    status: 'AGUARDANDO_APROVACAO',
  };
}
