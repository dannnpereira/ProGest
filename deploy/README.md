# Deploy do ProGest na AWS (EC2)

Tudo roda em **uma única EC2** com Docker Compose:

```
Internet ─► EC2 :80
             └─ web (Nginx)
                 ├─ /        → site do cliente (progest/)
                 ├─ /erp/    → painel de gestão (erp/)
                 └─ /api/*   → backend (Spring Boot, porta 8081 interna)
                                └─ volume "progest-data" → banco H2 em arquivo
```

O banco é **H2 em arquivo**, guardado em um volume do Docker. Ele sobrevive a reinícios
e a novos deploys. Para trocar por Postgres/RDS no futuro, basta mudar `DB_URL`,
`DB_USER` e `DB_PASSWORD` (veja `backend/Backend_api/src/main/resources/application-prod.properties`)
e adicionar o driver do Postgres no `pom.xml`.

As imagens **não** são geradas na EC2: a cada merge na `main`, a Action
*Publicar imagens no Docker Hub* gera e publica `progest-frontend` e `progest-api`,
e a EC2 só baixa as imagens prontas. Assim o deploy leva segundos e a instância pequena
não precisa compilar Java nem Angular.

```
merge na main ─► Action ─► Docker Hub (<conta>/progest-frontend, <conta>/progest-api)
                                 └─► EC2: docker compose pull && docker compose up -d
```

## 0. Docker Hub (uma vez só)

1. Crie (ou use) a conta do Docker Hub do ProGest em https://hub.docker.com.
2. **Account settings → Personal access tokens → Generate new token**, com permissão
   **Read & Write**. Copie o token (ele só aparece uma vez). Use o token, nunca a senha da conta.
3. No GitHub, em **Settings → Secrets and variables → Actions** do repositório
   (precisa ser administrador do repositório), crie:
   | Secret | Valor |
   |---|---|
   | `DOCKERHUB_USERNAME` | nome da conta do Docker Hub |
   | `DOCKERHUB_TOKEN` | o token do passo 2 |
4. Em **Actions → Publicar imagens no Docker Hub → Run workflow**, rode na `main`.
   Ao terminar, a conta terá os repositórios `progest-frontend` e `progest-api`.
5. Os repositórios ficam **públicos** (padrão do Docker Hub), e a EC2 baixa sem login.
   As imagens não levam senhas: elas vêm do `.env` da EC2. Se preferir deixá-los privados,
   rode uma vez na EC2 `docker login -u CONTA` (com um token só de leitura).

## 1. Criar a EC2 (console da AWS)

Os nomes abaixo são os do console em português (entre parênteses, em inglês).

1. **EC2 → Instâncias → Executar instâncias** (*Launch instances*)
   - **Nome:** `progest`
   - **AMI:** em *Início rápido*, clique em **Ubuntu** e escolha **Ubuntu Server 24.04 LTS**.
     Confira o nome antes de seguir: o console às vezes sugere uma versão mais nova (ex.: 26.04),
     e o guia foi testado na 24.04.
   - **Tipo de instância:** **t3.small** (2 vCPU, 2 GB de RAM). O `t3.micro` também funciona graças ao swap, mas o build fica bem mais lento.
   - **Par de chaves:** *Criar novo par de chaves* → nome `progest`, tipo RSA, formato **.pem**.
     O navegador baixa o `progest.pem` (normalmente em `Downloads`). **Guarde o arquivo**: sem ele não há acesso por SSH.
   - **Configurações de rede → Firewall (grupos de segurança):** *Criar grupo de segurança*, com estas regras de entrada:
     | Tipo | Porta | Tipo de origem |
     |---|---|---|
     | SSH | 22 | **Meu IP** (*My IP*) |
     | HTTP | 80 | **Qualquer lugar** (*Anywhere*, `0.0.0.0/0`) |
     | HTTPS | 443 | Qualquer lugar (só se for usar domínio) |

     Por padrão o console cria a regra de SSH com *Qualquer lugar*: troque para **Meu IP**.
     A regra de HTTP é adicionada em *Adicionar regra de grupo de segurança*. Confira se a origem
     ficou preenchida (`0.0.0.0/0`), e não *Personalizado* vazio. O aviso amarelo sobre `0.0.0.0/0`
     é esperado na regra de HTTP: o site precisa ser público.

     **Não** abra as portas 8081 nem 8080.
   - **Configurar armazenamento:** troque os 8 GiB padrão por **20 GiB gp3**. Com 8 GiB o disco
     enche com as imagens do Docker.
   - **Executar instância.**
2. **Elastic IP** (para o endereço do site não mudar quando a instância reinicia):
   1. EC2 → **Rede e segurança → IPs elásticos** → **Alocar endereço IP elástico** → **Alocar**.
   2. Marque o IP criado → **Ações → Associar endereço IP elástico** → Tipo de recurso **Instância**,
      escolha a instância `progest` → **Associar**.
   3. Em **Instâncias**, o *Endereço IPv4 público* da `progest` deve ser o Elastic IP e o estado, **Executando**.

   Alocar sem associar **não basta**: o SSH e o site dão *timeout*. Se um dia apagar a instância,
   libere o IP também (**Ações → Liberar**), senão ele passa a ser cobrado.

## 2. Preparar a instância (uma vez só)

### Chave SSH no Windows (uma vez só)

O SSH do Windows recusa uma chave que outros usuários consigam ler (erro `UNPROTECTED PRIVATE KEY FILE`
ou `bad permissions`). No PowerShell, guarde a chave em `.ssh` e deixe só você com acesso:

```powershell
mkdir $HOME\.ssh -Force
copy $HOME\Downloads\progest.pem $HOME\.ssh\progest.pem
icacls $HOME\.ssh\progest.pem /inheritance:r /grant:r "$($env:USERNAME):R"
```

### Conectar

```powershell
ssh -i $HOME\.ssh\progest.pem ubuntu@SEU_ELASTIC_IP
```

Na primeira vez ele pergunta *Are you sure you want to continue connecting (yes/no)?*: digite `yes`.
O usuário é sempre `ubuntu` (não `ec2-user` nem `root`).

O botão **Conectar** do console (EC2 Instance Connect) **não** funciona com a regra de SSH em *Meu IP*,
porque essa conexão sai dos servidores da AWS, não do seu computador. Use o PowerShell. Se quiser o botão,
adicione no grupo de segurança uma regra SSH com origem na lista de prefixos
`com.amazonaws.<região>.ec2-instance-connect` (ex.: `com.amazonaws.us-east-2.ec2-instance-connect`).
Em contas com permissões restritas, só o administrador da conta consegue editar o grupo de segurança.

Problemas comuns veja em [Problemas de conexão](#problemas-de-conexão).

### Instalar o Docker

Dentro da EC2:

```bash
git clone https://github.com/dannnpereira/ProGest.git
cd ProGest
bash deploy/setup-ec2.sh   # instala Docker e cria 2 GB de swap
exit                       # saia e entre de novo no SSH
```

## 3. Subir o projeto

Entre de novo no SSH e crie o `.env`:

```bash
cd ProGest
cp .env.example .env
chmod 600 .env             # só o usuário ubuntu lê as senhas
nano .env                  # salvar: Ctrl+O, Enter, Ctrl+X
```

No `.env`, preencha:

| Variável | Valor |
|---|---|
| `DOCKERHUB_USUARIO` | a conta do Docker Hub (passo 0) ou `local`, se for gerar as imagens na EC2 |
| `DB_PASSWORD` | senha forte. **Fica fixa** depois que o banco é criado: não troque depois |
| `ADMIN_SENHA` | senha do ERP (mínimo 8 caracteres) |
| `SITE_URL` | `http://SEU_ELASTIC_IP` (vai no link de recuperação de senha) |
| `DEMO_DADOS` | `true` para a apresentação (opcional, veja abaixo) |

Depois, **um** dos dois caminhos:

```bash
# A) Com Docker Hub configurado (passo 0): baixa as imagens prontas, leva segundos
docker compose pull && docker compose up -d

# B) Sem Docker Hub (DOCKERHUB_USUARIO=local): gera as imagens na própria EC2
docker compose up -d --build
```

Para saber se o Docker Hub está configurado: na aba **Actions** do GitHub, uma execução de
*Publicar imagens no Docker Hub* que termina verde em poucos segundos **pulou** a publicação
(faltam os secrets do passo 0). Nesse caso, use o caminho B.

Para a apresentação, coloque `DEMO_DADOS=true` no `.env` antes do `up`: o banco começa com
clientes, pedidos e o financeiro de exemplo (só na primeira vez de cada banco). Para os clientes
de exemplo conseguirem entrar no site, defina também `DEMO_SENHA` (mínimo 8 caracteres).

Para acompanhar o backend iniciando:

```bash
docker compose logs -f backend   # espere "Started BackendApiApplication", depois Ctrl+C
```

Em um ou dois minutos o backend termina de iniciar. Depois, acesse (com `http://`, não `https://`):

- Site: `http://SEU_ELASTIC_IP/`
- Login do cliente: `http://SEU_ELASTIC_IP/login`
- ERP: `http://SEU_ELASTIC_IP/erp/` (entre com `ADMIN_EMAIL` e `ADMIN_SENHA` do `.env`)

A cada início o backend garante que o administrador do ERP exista com o e-mail e a
senha do `.env`. Para trocar a senha: mude `ADMIN_SENHA` no `.env` e rode `docker compose up -d`.

Comandos úteis:

```bash
docker compose ps                     # o que está rodando
docker compose logs -f backend        # logs do backend (Ctrl+C para sair)
```

## 4. Atualizar depois de um merge na main

Espere a Action *Publicar imagens no Docker Hub* do merge ficar verde (aba **Actions** do GitHub). Então:

```bash
cd ProGest
git pull                   # traz mudanças do docker-compose.yml e deste guia
docker compose pull        # baixa as imagens novas
docker compose up -d       # recria só o que mudou
docker image prune -f      # apaga as imagens antigas (libera disco)
```

**Voltar para uma versão anterior:** cada execução da Action publica também a tag `v<número>`
(o número aparece na lista da aba Actions). Ponha, por exemplo, `VERSAO=v42` no `.env` e rode
`docker compose pull && docker compose up -d`. Para voltar à última, `VERSAO=latest`.

**Sem Docker Hub** (`DOCKERHUB_USUARIO=local`, Action com problema, ou para testar uma mudança que não está na `main`):

```bash
cd ProGest
git pull
docker compose up -d --build   # gera as imagens na própria EC2 (de 5 a 15 minutos)
docker image prune -f
```

Os dados do banco **não** são apagados. Nunca rode `docker compose down -v`: o `-v` apaga o volume do banco.

## 5. Backup do banco

```bash
bash deploy/backup.sh      # salva em ~/ProGest/backups (mantém os 7 últimos)
```

Para rodar todo dia às 3h: `crontab -e` e adicione:

```
0 3 * * * cd ~/ProGest && bash deploy/backup.sh >> ~/backup.log 2>&1
```

Para baixar um backup para o seu computador:

```powershell
scp -i $HOME\.ssh\progest.pem ubuntu@SEU_ELASTIC_IP:~/ProGest/backups/ARQUIVO.tar.gz .
```

## Problemas de conexão

| Sintoma | Causa e solução |
|---|---|
| `Connection timed out` no SSH | (1) O Elastic IP foi alocado mas não **associado** à instância (passo 1.2). (2) Seu IP mudou (outra rede, VPN, 4G): a regra de SSH só aceita o IP de quando ela foi criada. Edite a regra para *Meu IP* de novo, ou peça ao administrador da conta. |
| `UNPROTECTED PRIVATE KEY FILE` / `bad permissions` | Rode o `icacls` de [Chave SSH no Windows](#chave-ssh-no-windows-uma-vez-só). |
| `Permission denied (publickey)` | Usuário errado (use `ubuntu@`) ou chave errada (`-i` precisa apontar para o `.pem` do par escolhido na criação). |
| `ssh não é reconhecido como comando` | Use `C:\Windows\System32\OpenSSH\ssh.exe` no lugar de `ssh`. |
| Botão **Conectar** do console: *Falha ao conectar à sua instância* | Esperado com SSH em *Meu IP*. Use o PowerShell ou veja [Conectar](#conectar). |
| Site não abre, mas o SSH funciona | Falta a regra HTTP 80 `0.0.0.0/0`, ou o endereço foi digitado com `https://`. Na EC2, `docker compose ps` mostra se os containers estão de pé. |

## Conta de estudante (AWS Academy Learner Lab)

Se a conta for do **Learner Lab**:

- A EC2 **desliga quando a sessão do lab termina** e volta a ligar quando você clica em *Start Lab*.
  Os containers sobem sozinhos (`restart: unless-stopped`), mas o site só fica no ar enquanto o lab estiver ativo.
- Sem Elastic IP, o IP público **muda** a cada nova sessão.
- Acompanhe o saldo de créditos no painel do lab. Uma `t3.small` ligada o tempo todo custa em torno de US$ 15/mês.
  Pare a instância quando não estiver usando.

## Segurança

- O console do H2 (`/h2-console`) fica **desligado** em produção (perfil `prod`).
- O backend não é exposto diretamente: só o Nginx (porta 80) recebe acessos.
- Senhas guardadas com hash BCrypt; a API nunca devolve senha nem CPF.
- Login e cadastro limitados a ~10 tentativas por minuto por IP (resposta 429), contra quem tenta adivinhar senhas.
- Cabeçalhos de segurança básicos no Nginx (`nosniff`, proteção contra o site ser embutido em outro, etc.).
- O ERP (`/api/erp/*`) e as rotas antigas `/api/clientes`, `/api/pedidos`, `/api/financeiro` e
  `/api/workflow` exigem login do administrador do ERP. Sem login respondem 401; o funcionário recebe 403.
- Sem um domínio, o site roda em **HTTP**, e a senha do login trafega sem criptografia.
  Para a apresentação isso funciona, mas com um domínio dá para ativar HTTPS gratuito com o Certbot (Let's Encrypt).
