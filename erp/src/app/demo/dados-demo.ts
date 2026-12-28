// Dados FICTÍCIOS do acesso de demonstração (ver api-demo.ts).
// Nada aqui veio do banco: nomes, documentos, telefones, preços e valores são inventados.
// Os telefones usam o DDD 00, que não existe, para o botão do WhatsApp nunca abrir
// a conversa de uma pessoa de verdade.

import { ClienteErp } from '../core/clientes.service';
import { isoDia, isoMes } from '../core/formato';
import {
  CategoriaDespesa, Lancamento, Pedido, PrecoTela, Produto, RegrasOrcamento, StatusCompra, StatusPedido,
} from '../core/modelos';
import { CPF_DEMO } from './cpf-demo';
import { calcularOrcamento, montarPedido } from './regras-demo';

const HORA = 3_600_000;
const DIA = 24 * HORA;

export interface BancoDemo {
  clientes: ClienteErp[];
  produtos: Produto[];
  precos: PrecoTela[];
  regras: RegrasOrcamento;
  pedidos: Pedido[];
  lancamentos: Lancamento[];
}

const NOMES = [
  ['Roberto Almeida', 'roberto.almeida'],
  ['Carlos Eduardo Mendes', 'carlos.mendes'],
  ['Sebastião Ribeiro', 'sebastiao.ribeiro'],
  ['Ana Paula Rodrigues', 'ana.rodrigues'],
  ['Fernanda Costa', 'fernanda.costa'],
  ['Marcos Vinícius Oliveira', 'marcos.oliveira'],
  ['Patrícia Nogueira', 'patricia.nogueira'],
  ['Juliana Ferreira Santos', 'juliana.santos'],
];

function clientes(): ClienteErp[] {
  return NOMES.map(([nome, email], i) => ({
    id: i + 1,
    nome,
    // Só o primeiro é um CPF que passa na validação (e é o de teste); os outros não existem
    cpf: i === 0 ? CPF_DEMO.replace(/\D/g, '') : `0000000${i}000`,
    email: `${email}@exemplo.com.br`,
    telefone: `0090000000${i}`,
    temConta: true,
  }));
}

function produtos(): Produto[] {
  const p = (
    id: number, chave: string, categoria: Produto['categoria'], nome: string, descricao: string, valor = 0,
  ): Produto => ({
    id, chave, categoria, nome, descricao, valor, ativo: true,
    unidade: categoria === 'ACESSORIOS' ? 'METRO_LINEAR' : 'M2',
  });
  return [
    p(1, 'FIO_12', 'ARAME', 'Fio 12 (2,77 mm)', 'BWG 12 • Alta resistência', 20),
    p(2, 'FIO_14', 'ARAME', 'Fio 14 (2,10 mm)', 'BWG 14 • Padrão comercial', 15),
    p(3, 'FIO_16', 'ARAME', 'Fio 16 (1,65 mm)', 'BWG 16 • Uso leve'),
    p(4, 'MALHA_2', 'MALHA', 'Malha 2" (50 mm)', 'Losangular padrão quadra'),
    p(5, 'MALHA_2_5', 'MALHA', 'Malha 2 1/2" (63 mm)', 'Losangular intermediária'),
    p(6, 'MALHA_3', 'MALHA', 'Malha 3" (75 mm)', 'Losangular abertura larga'),
    p(7, 'GALVANIZADA', 'TRATAMENTO', 'Galvanizada a fogo', 'Zinco pesado NBR 6331'),
    p(8, 'PVC', 'TRATAMENTO', 'Plastificada (PVC)', 'Arame revestido em PVC', 5),
    p(9, 'PVC_PRETO', 'TRATAMENTO', 'Plastificada PVC preto', 'Arame revestido em PVC na cor preta'),
    p(10, 'ACESSORIOS', 'ACESSORIOS', 'Acessórios de fixação (mourões e fixadores)', 'Kit catracas, parafusos e grampos', 5),
  ];
}

/** Preços redondos, inventados: não são a tabela da empresa. */
function precos(): PrecoTela[] {
  const telas: [string, string, string, number, number][] = [
    ['FIO_12', 'MALHA_2', 'GALVANIZADA', 2, 30],
    ['FIO_12', 'MALHA_2_5', 'GALVANIZADA', 1.6, 25],
    ['FIO_12', 'MALHA_3', 'GALVANIZADA', 1.3, 20],
    ['FIO_14', 'MALHA_2', 'GALVANIZADA', 1.1, 20],
    ['FIO_14', 'MALHA_2_5', 'GALVANIZADA', 0.9, 17.5],
    ['FIO_14', 'MALHA_3', 'GALVANIZADA', 0.8, 15],
    ['FIO_16', 'MALHA_2', 'GALVANIZADA', 0.7, 12.5],
    ['FIO_12', 'MALHA_2', 'PVC', 2.4, 50],
    ['FIO_12', 'MALHA_2_5', 'PVC', 2, 45],
    ['FIO_12', 'MALHA_3', 'PVC', 1.6, 35],
    ['FIO_14', 'MALHA_2', 'PVC', 1.4, 35],
    ['FIO_14', 'MALHA_2_5', 'PVC', 1.2, 30],
    ['FIO_14', 'MALHA_3', 'PVC', 0.9, 25],
    ['FIO_12', 'MALHA_2', 'PVC_PRETO', 2.4, 60],
    ['FIO_14', 'MALHA_2', 'PVC_PRETO', 1.4, 40],
    ['FIO_14', 'MALHA_3', 'PVC_PRETO', 0.9, 30],
  ];
  const avulsos: [string, string, number][] = [
    ['FIO_12', 'GALVANIZADA', 20], ['FIO_14', 'GALVANIZADA', 22], ['FIO_16', 'GALVANIZADA', 24],
    ['FIO_12', 'PVC', 25], ['FIO_14', 'PVC', 27],
  ];
  return [
    ...telas.map(([arame, malha, tratamento, pesoKgM2, valorVista]) => ({
      arame, malha, tratamento, unidade: 'M2' as const, pesoKgM2, valorVista, valorPrazo: valorVista * 1.1,
    })),
    ...avulsos.map(([arame, tratamento, valorVista]) => ({
      arame, malha: null, tratamento, unidade: 'KG' as const, pesoKgM2: null, valorVista, valorPrazo: null,
    })),
  ].map((x, i) => ({ id: i + 1, ...x, valorPrazo: x.valorPrazo && Math.round(x.valorPrazo * 100) / 100 }));
}

type Obra = [cep: string, endereco: string, cidade: string];

interface PedidoBase {
  cliente: number;
  tela: [arame: string, malha: string, tratamento: string];
  altura: number;
  metros: number;
  obra?: Obra;
  status: StatusPedido;
  /** Há quanto tempo o cliente fez o pedido */
  ha: number;
  /** Previsão de entrega em dias a partir de hoje (negativo = já passou) */
  previsao?: number;
  motivo?: string;
}

const SOROCABA: Obra = ['18000000', 'Rua de Exemplo, nº 100 - Centro', 'Sorocaba'];
const VOTORANTIM: Obra = ['18110000', 'Avenida Fictícia, nº 455 - Centro', 'Votorantim'];
const ITAPETININGA: Obra = ['18200000', 'Estrada de Exemplo, km 7 - Zona Rural', 'Itapetininga'];
const ITU: Obra = ['13300000', 'Avenida Modelo, nº 1500 (Lote 12) - Jardim Exemplo', 'Itu'];

const PEDIDOS: PedidoBase[] = [
  { cliente: 0, tela: ['FIO_12', 'MALHA_2', 'GALVANIZADA'], altura: 2, metros: 180, obra: SOROCABA, status: 'ENTREGUE', ha: 34 * DIA, previsao: -22 },
  { cliente: 4, tela: ['FIO_12', 'MALHA_2', 'PVC'], altura: 4, metros: 120, obra: VOTORANTIM, status: 'ENTREGUE', ha: 26 * DIA, previsao: -15 },
  { cliente: 2, tela: ['FIO_14', 'MALHA_3', 'GALVANIZADA'], altura: 1.8, metros: 450, obra: ITAPETININGA, status: 'ENTREGUE', ha: 19 * DIA, previsao: -9 },
  { cliente: 5, tela: ['FIO_14', 'MALHA_2_5', 'GALVANIZADA'], altura: 1.5, metros: 40, status: 'ENTREGUE', ha: 12 * DIA, previsao: -4 },
  // Em produção (o primeiro está atrasado, para mostrar o alerta)
  { cliente: 6, tela: ['FIO_12', 'MALHA_2', 'PVC'], altura: 2.5, metros: 160, obra: SOROCABA, status: 'EM_PROCESSO', ha: 9 * DIA, previsao: -1 },
  { cliente: 0, tela: ['FIO_12', 'MALHA_3', 'GALVANIZADA'], altura: 2, metros: 260, obra: ITU, status: 'EM_PROCESSO', ha: 6 * DIA, previsao: 2 },
  { cliente: 1, tela: ['FIO_14', 'MALHA_2', 'PVC_PRETO'], altura: 1.8, metros: 55, status: 'EM_PROCESSO', ha: 5 * DIA, previsao: 3 },
  { cliente: 3, tela: ['FIO_14', 'MALHA_2_5', 'PVC'], altura: 1.5, metros: 38, obra: SOROCABA, status: 'A_FAZER', ha: 3 * DIA, previsao: 5 },
  { cliente: 2, tela: ['FIO_12', 'MALHA_3', 'GALVANIZADA'], altura: 1.5, metros: 600, obra: ITAPETININGA, status: 'A_FAZER', ha: 2 * DIA, previsao: 6 },
  { cliente: 7, tela: ['FIO_14', 'MALHA_3', 'PVC'], altura: 2, metros: 30, status: 'A_FAZER', ha: 30 * HORA, previsao: 7 },
  {
    cliente: 5, tela: ['FIO_16', 'MALHA_2', 'GALVANIZADA'], altura: 3, metros: 900, status: 'RECUSADO', ha: 4 * DIA,
    motivo: 'Quantidade de Fio 16 acima do estoque disponível. Entraremos em contato com uma alternativa.',
  },
  // Fila de aprovação
  { cliente: 4, tela: ['FIO_12', 'MALHA_2', 'GALVANIZADA'], altura: 3, metros: 140, obra: VOTORANTIM, status: 'AGUARDANDO_APROVACAO', ha: 20 * HORA },
  { cliente: 1, tela: ['FIO_12', 'MALHA_2_5', 'PVC'], altura: 1.8, metros: 72, obra: SOROCABA, status: 'AGUARDANDO_APROVACAO', ha: 7 * HORA },
  { cliente: 6, tela: ['FIO_14', 'MALHA_2', 'GALVANIZADA'], altura: 2, metros: 95, obra: ITU, status: 'AGUARDANDO_APROVACAO', ha: 3 * HORA },
  { cliente: 7, tela: ['FIO_14', 'MALHA_3', 'PVC_PRETO'], altura: 1.5, metros: 24, status: 'AGUARDANDO_APROVACAO', ha: 40 * 60_000 },
];

function pedidos(banco: BancoDemo, agora: Date): Pedido[] {
  return PEDIDOS.map((b, i) => {
    const [arame, malha, tratamento] = b.tela;
    const orcamento = calcularOrcamento(banco, {
      arame, malha, tratamento, alturaM: b.altura, comprimentoM: b.metros,
      entrega: !!b.obra, cep: b.obra?.[0] ?? null,
    });
    const criado = agora.getTime() - b.ha;
    const p = montarPedido(banco, i + 1, banco.clientes[b.cliente], b, orcamento, new Date(criado));
    p.status = b.status;

    if (b.status === 'RECUSADO') {
      p.recusadoEm = new Date(criado + 5 * HORA).toISOString();
      p.motivoRecusa = b.motivo;
    } else if (b.previsao !== undefined) {
      const previsao = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + b.previsao, 15, 30);
      p.previsaoEntrega = isoDia(previsao);
      // Pedido -> aprovação -> produção -> entrega, espalhados no tempo que passou
      const fim = b.status === 'ENTREGUE' ? previsao.getTime() : agora.getTime();
      const aprovado = new Date(criado + (fim - criado) * 0.15);
      p.aprovadoEm = aprovado.toISOString();
      if (b.status !== 'A_FAZER') p.producaoIniciadaEm = new Date(criado + (fim - criado) * 0.45).toISOString();
      if (b.status === 'ENTREGUE') p.entregueEm = previsao.toISOString();
      // Os dois mais antigos já foram pagos
      if (i < 2) {
        p.pagoEm = isoDia(new Date(aprovado.getTime() + 12 * DIA));
        p.formaPagamento = i === 0 ? 'PIX' : 'BOLETO';
      }
    }
    return p;
  });
}

const COMPRAS: [number, string, string, string, number, StatusCompra][] = [
  [23, 'Siderúrgica Exemplo', 'Arame galvanizado a fogo Fio 12', '15 bobinas (4,5 ton)', 40000, 'PAGO'],
  [21, 'Mourões Modelo', 'Mourões de concreto curvos 2,50 m', '120 unidades', 18000, 'PAGO'],
  [18, 'Aços Fictícia Distribuidora', 'Arame Fio 14 galvanizado', '8 bobinas (2,4 ton)', 25000, 'A_PAGAR'],
  [15, 'Metalúrgica Demonstração', 'Acessórios de fixação / catracas nº 2', '250 conjuntos', 8000, 'A_PAGAR'],
  [8, 'Arames Exemplo Sul', 'Arame revestido PVC verde', '5 bobinas (1,2 ton)', 14000, 'ATRASADO'],
];

/** O penúltimo campo diz se o valor acompanha o movimento do mês. */
const DESPESAS: [number, CategoriaDespesa, string, string, number, boolean, StatusCompra][] = [
  [5, 'SALARIOS', 'Salários da equipe de produção', 'Folha de pagamento', 25000, false, 'PAGO'],
  [5, 'SALARIOS', 'Salários do administrativo e vendas', 'Folha de pagamento', 11000, false, 'PAGO'],
  [7, 'ENCARGOS', 'FGTS dos funcionários', 'Encargos da folha', 2900, false, 'PAGO'],
  [10, 'ALUGUEL', 'Aluguel do galpão industrial', 'Imobiliária Exemplo', 9000, false, 'PAGO'],
  [12, 'ENERGIA', 'Energia elétrica (teares e solda)', 'Distribuidora de energia', 7000, true, 'A_PAGAR'],
  [12, 'AGUA', 'Água e esgoto', 'Saneamento municipal', 500, false, 'PAGO'],
  [18, 'VEICULOS', 'IPVA da frota (provisão mensal)', 'Secretaria da Fazenda', 1600, false, 'PAGO'],
  [20, 'IMPOSTOS', 'Impostos do mês', 'Receita Federal', 11000, true, 'A_PAGAR'],
  [21, 'FRETE', 'Frete técnico com caminhão Munck', 'Transportes Exemplo', 4500, true, 'PAGO'],
  [24, 'VEICULOS', 'Diesel da frota', 'Posto Modelo', 3600, true, 'PAGO'],
  [26, 'OUTROS', 'Internet e telefonia', 'Provedor local', 400, false, 'PAGO'],
];

const ENTRADAS: [number, string, string, number][] = [
  [24, 'Venda direta: Construtora Exemplo (obra residencial)', 'Transferência TED', 55000],
  [22, 'Venda direta: Sítio Modelo (cercamento rural)', 'PIX', 40000],
  [18, 'Venda direta: Clube Demonstração (quadra poliesportiva)', 'Transferência TED', 62000],
  [12, 'Venda balcão: revendas de material de construção', 'Boleto compensado', 38000],
  [6, 'Venda direta: Condomínio Fictício', 'PIX', 32000],
];

/** Movimento de cada mês em relação ao atual, do mais antigo ao atual */
const FATOR = [0.77, 0.83, 0.9, 0.86, 0.95, 1];

function lancamentos(agora: Date): Lancamento[] {
  const lista: Omit<Lancamento, 'id'>[] = [];
  FATOR.forEach((fator, i) => {
    const mes = new Date(agora.getFullYear(), agora.getMonth() - (FATOR.length - 1 - i), 1);
    const atual = i === FATOR.length - 1;
    const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    // No mês atual, espalha entre o dia 1 e hoje (nada no futuro)
    const data = (dia: number) =>
      `${isoMes(mes)}-${String(atual ? Math.max(1, Math.round((dia * agora.getDate()) / diasNoMes)) : dia).padStart(2, '0')}`;
    const valor = (v: number) => Math.round((v * fator) / 10) * 10;

    for (const [dia, favorecido, descricao, quantidade, v, status] of COMPRAS) {
      lista.push({ tipo: 'COMPRA', data: data(dia), categoria: null, descricao, favorecido, quantidade, valor: valor(v), status: atual ? status : 'PAGO' });
    }
    for (const [dia, categoria, descricao, favorecido, v, varia, status] of DESPESAS) {
      lista.push({ tipo: 'DESPESA', data: data(dia), categoria, descricao, favorecido, quantidade: null, valor: varia ? valor(v) : v, status: atual ? status : 'PAGO' });
    }
    for (const [dia, descricao, favorecido, v] of ENTRADAS) {
      lista.push({ tipo: 'ENTRADA', data: data(dia), categoria: null, descricao, favorecido, quantidade: null, valor: valor(v), status: 'PAGO' });
    }
  });
  return lista.map((l, i) => ({ id: i + 1, ...l }));
}

export function criarBancoDemo(agora = new Date()): BancoDemo {
  const banco: BancoDemo = {
    clientes: clientes(), produtos: produtos(), precos: precos(),
    regras: { descontoAVistaPct: 5, parcelasMax: 10 },
    pedidos: [], lancamentos: lancamentos(agora),
  };
  banco.pedidos = pedidos(banco, agora);
  return banco;
}
