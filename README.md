# ProGest

Sistema de vendas e gestão da **Amaral Alambrados**, fábrica de telas para alambrado em Sorocaba/SP.

O cliente simula o orçamento e faz o pedido pelo **site**. A equipe da fábrica aprova, produz, entrega e controla o financeiro pelo **painel ProGest (ERP)**. Os dois usam a mesma **API**.

```
Site (cliente) ──┐
                 ├──► API Spring Boot ──► Banco (H2 local / PostgreSQL no Supabase)
ERP (fábrica) ───┘
```

| Site da Amaral | Painel ProGest (ERP) |
|---|---|
| ![Página inicial do site](docs/prints/site-01-inicio.png) | ![Aprovação no ERP](docs/prints/erp-02-aprovacao.png) |

Veja [todas as telas](docs/prints/README.md).

## No ar

O projeto está publicado de duas formas.

**Vercel + Render** (com HTTPS):

| | Endereço |
|---|---|
| Site da Amaral Alambrados | https://progest-beryl.vercel.app |
| Painel ProGest (ERP) | https://pro-gest-rho.vercel.app |
| API (Render) | https://progest-backend-n2g6.onrender.com |

O Render gratuito desliga a API depois de um tempo sem uso: o primeiro acesso pode levar cerca de 30 segundos. Para conferir se ela está no ar, abra [`/api/saude`](https://progest-backend-n2g6.onrender.com/api/saude). Detalhes em [deploy/RENDER.md](deploy/RENDER.md).

**AWS EC2**, com Docker Compose (Nginx + API + banco H2 em volume):

| | Endereço |
|---|---|
| Site | http://3.131.112.22/ |
| ERP | http://3.131.112.22/erp/ |

O endereço da EC2 é um Elastic IP: não muda quando a instância reinicia. Ele está em HTTP (sem domínio, não há HTTPS). Detalhes em [deploy/README.md](deploy/README.md).

## O que o sistema faz

**Site da Amaral** ([`progest/`](progest/))
- Configurador de alambrado: arame, malha, tratamento e medidas, com preço em tempo real
- Frete pela distância do CEP (endereço pelo ViaCEP) ou retirada na fábrica
- Ficha técnica e orçamento em PDF
- Cadastro por CPF, login, pedido e acompanhamento das etapas (aprovação, pagamento, produção e entrega)
- "Esqueceu a senha?": link de uso único por e-mail para criar uma senha nova

**Painel ProGest** ([`erp/`](erp/))
- **Aprovação:** fila dos pedidos do site, aprovação em lote, recusa com motivo e prévia técnica
- **Produção e Entregas:** quadro A fazer → Em produção → Entregue, com alerta de atraso
- **Novo orçamento:** orçamento pelo ERP com cliente por CPF e PDF; gera o link de nova senha para o cliente que esqueceu a senha
- **Produtos e Valores:** produtos do site, tabela de preços por combinação e regras de desconto/parcelas
- **Financeiro:** contas a receber, compras de material, saídas, fluxo de caixa e comparativo mensal
- Perfis **Administrador** (tudo) e **Funcionário** (só Produção e Entregas)
- **Demonstração** (`/demonstracao` ou "Explorar demonstração" no login): abre o painel sem senha, com dados fictícios que ficam só na aba. Nenhuma chamada chega à API ([`erp/src/app/demo/`](erp/src/app/demo/))

**API** ([`backend/Backend_api/`](backend/Backend_api/)): Java 21 e Spring Boot. Calcula orçamentos, guarda pedidos e controla o acesso de clientes e da equipe.

## Documentação

| Documento | Conteúdo |
|---|---|
| [Documentação oficial (PDF)](docs/documentacao/progest-documentacao-oficial.pdf) | Projeto integrador completo: requisitos, front-end, back-end e API, sistema desenvolvido e diagramas |
| [Documentação do front-end (PDF)](docs/documentacao/progest-documentacao-front-end.pdf) | Site e painel: arquitetura Angular, rotas, identidade visual, acessibilidade e telas |
| [Back-end e banco de dados (PDF)](docs/documentacao/progest-back-end-e-banco-de-dados.pdf) | API, autenticação, regras de negócio, modelo e tabelas do banco |
| [Prints do sistema](docs/prints/README.md) | Todas as telas do site e do ERP com os dados de demonstração |
| [Diagrama de casos de uso](docs/diagrama-casos-de-uso.md) | Atores, casos de uso e regras (Mermaid e PlantUML) |
| [Diagrama do banco de dados](docs/diagrama-banco-de-dados.md) | DER das tabelas atuais, ciclo de vida do pedido e tabelas antigas |
| [Prototipação no Stitch](docs/prototipacao-stitch.md) | Prompts de todas as telas (atuais e novas) |
| [Deploy na AWS (EC2)](deploy/README.md) | Criação da EC2, SSH, subir com ou sem Docker Hub, atualização, backup e problemas de conexão |
| [Backend no Render e sites na Vercel](deploy/RENDER.md) | Publicação do backend e ligação dos sites |
| [Banco no Supabase](deploy/SUPABASE.md) | Criação e conexão do PostgreSQL |

## Rodar no computador

Pré-requisitos: **Java 21** e **Node.js 20+**.

**1. API** (porta 8081, banco H2 em arquivo):

```bash
cd backend/Backend_api
./mvnw spring-boot:run
```

Para entrar no ERP, crie `backend/Backend_api/src/main/resources/local.properties` (ele não vai para o git):

```properties
progest.admin.senha=uma-senha-com-8-ou-mais
# opcional: dados de exemplo para a apresentação
progest.demo.ativo=true
# opcional: sem SMTP, escreve no console o link do "Esqueceu a senha?" (só no seu computador)
progest.senha.logar-link=true
```

O administrador padrão é `amaralalambrados109@gmail.com` (troque com `progest.admin.email`).

**2. Site** (http://localhost:4200) e **3. ERP** (em outro terminal, http://localhost:4201):

```bash
cd progest && npm install && npm start
cd erp && npm install && npx ng serve --port 4201
```

Os dois encaminham `/api` para `http://localhost:8081` (`proxy.conf.json`).

## Testes

A Action **Testes** roda as três suítes em cada pull request e em cada merge na `main`. Para rodar no computador:

```bash
cd backend/Backend_api && ./mvnw test   # API
cd progest && npm test                  # site
cd erp && npm test                      # ERP
```

## Variáveis de ambiente (produção)

| Variável | Uso |
|---|---|
| `ADMIN_EMAIL`, `ADMIN_NOME`, `ADMIN_SENHA` | Administrador do ERP, criado ou atualizado a cada início |
| `FUNCIONARIO_EMAIL`, `FUNCIONARIO_NOME`, `FUNCIONARIO_SENHA` | Funcionário do ERP (opcional) |
| `DEMO_DADOS`, `DEMO_SENHA` | Dados fictícios para a apresentação (uma vez por banco) |
| `CORS_ORIGENS` | Endereços dos sites que podem chamar a API |
| `SITE_URL` | Endereço público do site, usado no link de nova senha |
| `BREVO_API_KEY`, `MAIL_FROM` | E-mail de nova senha pela API da Brevo, remetente confirmado na Brevo. **É o que funciona no Render gratuito**, que bloqueia SMTP |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` | Alternativa por SMTP (computador, EC2 ou Render pago). Sem e-mail configurado, o administrador gera o link pelo ERP |
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Banco. Sem `DB_URL`, H2 em arquivo; com uma URL `jdbc:postgresql://…`, Postgres (Supabase) |
| `DOCKERHUB_USUARIO`, `VERSAO` | Imagens do Docker na EC2. `DOCKERHUB_USUARIO=local` gera as imagens na própria EC2 (ver [`.env.example`](.env.example)) |

## Como contribuir

1. Cada tarefa tem uma **issue** no [quadro do projeto](https://github.com/users/dannnpereira/projects/1).
2. Crie uma branch a partir da `main`: `feature/...`, `fix/...`, `docs/...` ou `ci/...`.
3. Use commits no padrão `tipo(área): descrição`, por exemplo `feat(erp): ...` ou `fix(site): ...`.
4. Abra o pull request com `Closes #número` na descrição para a issue fechar sozinha no merge.

## Equipe

- Danilo Pereira da Silva ([@dannnpereira](https://github.com/dannnpereira))
- Livia Ghirardi do Amaral ([@liviaghirardi](https://github.com/liviaghirardi))
