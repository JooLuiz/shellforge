# ShellForge

O ShellForge ajuda a criar, executar e agendar automações personalizadas no PowerShell do Windows, indo além de comandos básicos de shell.

**Site de documentação:** [shellforge.app.br](https://shellforge.app.br/) — execute localmente com `npm run page:dev` (veja [`page/README.md`](page/README.md)).

## 1. Como criar novos comandos no Windows

Antes de tudo, é importante explicar como criar novos comandos no windows. Para fazer isso você precisará adicionar algumas coisas no seu arquivo `$PROFILE`

### 1.1 Acessando o Profile

Para acessar o `$PROFILE` basta abrir o seu PowerShell e rodar o seguinte comando:

```powershell
notepad $PROFILE
```

> **_DICA:_** caso prefira, abra o `$PROFILE` em outro app como o VSCode ou o Sublime.

### 1.2 Adicionando comandos

Este arquivo carrega sempre que você abre o terminal no windows, então tudo o que você coloca nele torna-se o "padrão do terminal".

Assim, existem 2 formas (que eu conheço) para criarmos novos comandos no nosso terminal e ambas são modificando nosso arquivo `$PROFILE`

#### 1.2.1 Adicionando Aliases

A primeira é adicionando novos aliases ao `$PROFILE`, você pode fazer isso com o seguinte comando:

```powershell
New-Alias -Name meu-comando -Value Caminho\Para\Meu\Comando.bat
```

Agora, o que está acontecendo?

| Ação      | Definição                                                                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New-Alias | Cria aliases que associam comandos a determinados arquivos, [clique aqui para mais informações](https://learn.microsoft.com/pt-br/powershell/module/microsoft.powershell.utility/new-alias?view=powershell-7.4) |
| -Name     | Define o nome do comando que será executado no powershell, no caso do exemplo seria "meu-comando"                                                                                                               |
| -Value    | Define qual arquivo será chamado quando o comando for executado                                                                                                                                                 |

#### 1.2.2 Criando functions

A outra forma que você pode criar novos comando é adicionando functions ao `$PROFILE`, por exemplo:

```powershell
Function meu-comando-custom {
    param (
        [string[]]$ExtraArgs
    )
    $loginCommand = "meu-comando"
    $loginCommand += " --meu-parametro=meu-valor"
    echo $ExtraArgs
    foreach ($arg in $ExtraArgs) {
        echo $arg
        if ($arg.StartsWith("--")) {
            $loginCommand += " $arg"
        } elseif ($arg.StartsWith("-")) {
            $loginCommand += " $arg"
        } else {
            $loginCommand += " '$arg'"
        }
    }
    Invoke-Expression $loginCommand
}
```

Neste caso,estamos criando uma function chamada `meu-comando-custom` e ele chama o comando previamente definido `meu-comando` passando parâmetros específicos.

## 2 Instalação

### App desktop (recomendado)

Baixe o instalador Windows mais recente em [GitHub Releases](https://github.com/JooLuiz/shellforge/releases/latest) ou use o botão de download em [shellforge.app.br](https://shellforge.app.br/).

### A partir do código-fonte

Assim que você clonar esse repositório rode seguinte comando para instalar as dependências do app

```
npm install
```

Para gerar o instalador localmente:

```
npm run ui:dist
```

## 3. Comandos Disponíveis

### 3.1 action-runner

#### 3.1.1 Especificações

O comando `action-runner` executa um fluxo definido em `actionRunner`, que pode combinar automação de browser, requisições de API e comandos de shell. Ele aceita os seguintes parâmetros:

| Parâmetro longo      | Parâmetro curto | Obrigatório | Descrição                                              |
| -------------------- | --------------- | ----------- | ------------------------------------------------------ |
| --action             | -a              | SIM         | Indica qual ação o action-runner irá realizar          |
| --verbose            | -v              | NÃO         | Indica se irá mostrar logs durante a execução          |
| --arg.\<nome\>=valor | —               | NÃO         | Passa um argumento customizado para o contexto da ação |

**Argumentos customizados** permitem passar valores da CLI para qualquer ação. Por exemplo:

```powershell
action-runner --action=perform-api-request "--arg.message=Olá da CLI"
```

Dentro da ação, `{{context.message}}` resolve para `"Olá da CLI"` (após um passo `getArguments` mapeá-lo).

#### 3.1.2 Configuração

Antes de usar o comando `action-runner`, é necessário configurar as ações desejadas. Para isso é preciso criar o arquivo `config.json` no diretório `./config/`. Há um exemplo na mesma pasta (`config-example.json`).

Cada ação em `actionRunner` usa um array `steps`. Campos planos legados de login (`url`, `usernameInput`, `passwordInput`, etc.) ainda são suportados pelo `normalizeSteps` em configs antigas, mas ações novas devem usar `steps`.

**Login em várias etapas (`steps`)** — use quando precisar de cliques extras, esperas ou ordem customizada (ex.: clicar em "Próximo" após o usuário):

```json
{
  "actionRunner": {
    "login-multi-etapas": {
      "steps": [
        { "action": "navigate", "url": "https://example.com/login" },
        { "action": "type", "selector": "#username", "value": "seu-usuario" },
        {
          "action": "click",
          "selector": "#nextBtn",
          "waitForSelector": "#password"
        },
        { "action": "type", "selector": "#password", "value": "sua-senha" },
        { "action": "click", "selector": "#loginbtn" }
      ]
    }
  }
}
```

Configuração opcional de navegador por ação:

```json
{
  "actionRunner": {
    "clockify-calendar": {
      "browserProfile": "clockify",
      "steps": [{ "action": "navigate", "url": "https://app.clockify.me/calendar" }]
    }
  }
}
```

`browserProfile` configura uma chave de perfil para aquela ação. Em runtime, ela é sempre resolvida para `{PROJECT_FOLDER}/.shellforge-browser-profiles/<browserProfile>` e passada ao Puppeteer como `userDataDir`, mantendo cookies e storage entre execuções. Isso é recomendado para apps com login sensível (ex.: Clockify) que rotacionam estado de sessão.

Valores suportados em `action` de cada passo:

| action            | campos obrigatórios                                             | campos opcionais                                                                                                          |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `navigate`        | `url`                                                           | —                                                                                                                         |
| `type`            | `selector`, `value`                                             | `delay`, `waitForLoading`, `timeout`                                                                                      |
| `click`           | `selector`                                                      | `waitForNavigation`, `waitForUrl`, `waitForSelector`, `waitForLoading`, `timeout` (ms, padrão 30000), `jsClick`, `iframe` |
| `wait`            | `ms` (número não-negativo)                                      | —                                                                                                                         |
| `waitForPageState`| ao menos um entre `selector`, `urlContains` ou `waitForLoading: true` | `timeout`                                                                                                          |
| `setWebStorage`   | ao menos um entre `localStorage`, `sessionStorage` ou `cookies` | —                                                                                                                         |
| `closeBrowser`    | —                                                               | —                                                                                                                         |
| `forEachElement`  | `selector`, `steps`                                             | `textContentSelector`, `excludeTextPatterns`, `clickSelector`, `skipIfPositionMatch`                                      |
| `forEach`         | `steps` e exatamente um entre `list` ou `count`                 | `as`, `continueOnError`, `storeFailuresAs`                                                                                |
| `while`           | `steps`, e `left` + `operator` ou `condition`                   | `right`, `flags` (como no `ifElse`), `maxIterations` (padrão 1000), `as`                                                  |
| `break`           | —                                                               | —                                                                                                                         |
| `continue`        | —                                                               | —                                                                                                                         |
| `apiRequest`      | `url`                                                           | `method`, `params`, `headers`, `auth`, `body`, `timeout`, `ignoreHttpErrors`, `storeAs`, `secret`, `secretPaths`, `paginate`, `form`, `saveTo`, `saveToDir`, `fileName`, `wsl`, `wslDistro` |
| `setVariable`     | `source`, `storeAs`                                             | `secret`                                                                                                                  |
| `shell`           | `command` ou `commands`                                         | `cwd`, `shell`, `shellArgs`, `env`, `forwardEnvToWsl`, `timeout`, `ignoreExitCode`, `maxBuffer`, `storeAs`, `outputFormat`, `secret`, `liveOutput` |
| `readFile`        | `path`, `storeAs`                                               | `format`, `encoding`, `optional`, `secret`, `wsl`, `wslDistro`, `timeout`                                                 |
| `writeFile`       | `path`, `content`                                               | `backupIfExists`, `append`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                      |
| `listPaths`       | `path`, `storeAs`                                               | `pattern`, `type`, `recursive`, `maxDepth`, `contains`, `caseSensitive`, `optional`, `wsl`, `wslDistro`, `timeout`        |
| `copyPath`        | `from`, `to`                                                    | `exclude`, `overwrite`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                          |
| `deletePath`      | `path` (caminho completo)                                       | `recursive`, `optional`, `storeAs`, `wsl`, `wslDistro`, `timeout`                                                         |
| `createDir`       | `path`                                                          | `storeAs`, `wsl`, `wslDistro`, `timeout`                                                                                  |
| `transform`       | `expression`, `storeAs`                                         | `timeoutMs` (1–10000, padrão 1000), `secret`                                                                              |
| `getArguments`    | —                                                               | `required`, `optional`, `defaults`                                                                                        |
| `invokeAction`    | `name`                                                          | `args`, `continueOnError`, `storeAs`                                                                                      |
| `tryCatch`        | `try`                                                           | `catch`, `finally`                                                                                                        |
| `fail`            | —                                                               | `message`                                                                                                                 |
| `log`             | `message`                                                       | `level`                                                                                                                   |
| `ifElse`          | `then`, e `left` + `operator` ou `condition`                    | `right` (obrigatório exceto quando `operator` é `exists`, `fileExists` ou `dirExists`), `flags` (só `matches`), `else`       |

Os sub-passos de `forEachElement` suportam todas as ações de browser mais uma allowlist explícita de ações não-browser: `wait`, `apiRequest` e `log`.

`shell`, `apiRequest`, `readFile`, `writeFile`, `listPaths`, `copyPath`, `deletePath`, `createDir`, `invokeAction`, `navigate`, `click`, `type`, `waitForPageState` e `setWebStorage` também aceitam `retry` (veja abaixo).

**Repetindo um passo.** Adicione `retry` para executar um passo de novo quando ele falhar, esperando entre as tentativas (como um script que repete até um arquivo ser liberado ou um serviço subir):

```json
{ "action": "apiRequest", "url": "https://api.example.com/items", "storeAs": "items",
  "retry": { "times": 3, "delayMs": 1000, "backoff": "exponential", "maxDelayMs": 5000 } }
```

| campo        | significado                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `times`      | Obrigatório. Repetições **depois** da primeira tentativa, de 1 a 100: `"times": 2` significa até 3 tentativas no total. |
| `delayMs`    | Espera antes de cada repetição, de 0 a 3600000 ms (padrão 1000).                                          |
| `backoff`    | `fixed` (padrão): `delayMs` toda vez. `linear`: `delayMs` × número da repetição (1s, 2s, 3s). `exponential`: dobra a cada vez (1s, 2s, 4s). |
| `maxDelayMs` | Só com `linear` ou `exponential`: nenhuma espera passa disso (no mínimo `delayMs`, no máximo 3600000).     |

- Só há repetição quando o passo falha (lança um erro). Um `shell` com `ignoreExitCode: true` ou um `apiRequest` com `ignoreHttpErrors: true` não falha pelo exit code ou status HTTP, então não é repetido. No `apiRequest`, timeouts e erros de rede continuam sendo; um `shell` com `ignoreExitCode: true` nunca falha, nem por timeout. Da mesma forma, `readFile` com `optional: true` não falha quando o arquivo não existe, então não é repetido por isso (um arquivo que não pode ser lido ou interpretado continua sendo); para esperar um arquivo aparecer, não use `optional`.
- Erros que repetir não resolve falham na hora, sem repetições nem espera: uma variável ausente (os templates do passo são resolvidos uma vez, antes da primeira tentativa, e também dentro de uma ação filha), `invokeAction` com um nome de ação desconhecido, acima do limite de profundidade ou cuja ação filha tem passos inválidos, um programa de `shell` que não existe (detectado só quando `shellArgs` não está definido; com `shellArgs` o comando passa pelo shell do sistema, então um programa ausente falha como um exit code diferente de zero) e um comando ou `env` de `shell` que não pode ser passado ao processo (um nome de env vazio ou um caractere NUL). Um `shell` cujo `cwd` não existe falha com `working directory not found` e é repetido, já que uma unidade de rede pode voltar. O próprio `retry` deve ser escrito com números e texto simples (sem templates).
- `type` com `retry` limpa o campo antes de digitar em toda tentativa, para que uma nova tentativa não digite o valor duas vezes.
- Cada tentativa que falha imprime um aviso, também sem `-v`, ex.: `[WARN] - [Action Runner] - [minha-acao] Step 2 (apiRequest) attempt 1/4 failed: <erro>. Retrying in 1000ms` (segredos mascarados).
- Quando todas as tentativas falham, o passo falha com o último erro mais `(failed after N attempts)`. `tryCatch` (`{{context.errorMessage}}`) e `forEach` com `continueOnError` veem só esse erro final.
- Em `invokeAction`, cada tentativa executa a ação filha de novo desde o início. Ali, `retry` não pode ser usado com `continueOnError: true`, já que a falha seria ignorada e nunca repetida.
- `retry` também funciona nos sub-passos de `forEachElement` listados acima.

**Paginando uma API.** Adicione `paginate` a um `apiRequest` para pedir todas as páginas e juntar os itens, em vez de fazer o loop num script:

```json
{ "action": "apiRequest", "url": "https://seu-site.atlassian.net/rest/api/3/search/jql",
  "params": { "jql": "assignee = currentUser()", "maxResults": 50, "fields": "key,summary,status" },
  "auth": { "type": "basic", "username": "{{env.JIRA_EMAIL}}", "password": "{{env.JIRA_TOKEN}}" },
  "storeAs": "search",
  "paginate": { "tokenPath": "nextPageToken", "tokenParam": "nextPageToken", "itemsPath": "issues", "stopPath": "isLast" } }
```

```json
{ "action": "apiRequest", "url": "https://api.github.com/repos/owner/repo/issues", "params": { "per_page": 100 },
  "storeAs": "issues", "paginate": { "type": "link" } }
```

| campo        | significado                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| `type`       | `token` (padrão): lê o token da próxima página em cada resposta e o envia de volta. `link`: segue a URL `rel="next"` do header `Link` (estilo GitHub). |
| `tokenPath`  | Só `token`, obrigatório. Caminho com ponto do próximo token no corpo da resposta, ex.: `nextPageToken` ou `meta.next`. |
| `tokenParam` | Só `token`, obrigatório. O nome com que o token é enviado de volta.                                       |
| `tokenIn`    | Só `token`. `query` (padrão): enviado como parâmetro da URL. `body`: enviado como campo do `body` JSON (exige um método com corpo e um `body` objeto, ex.: `POST /search/jql` do Jira). |
| `itemsPath`  | Caminho com ponto da lista a coletar de cada página, ex.: `issues`. Omita quando o corpo já é a lista.    |
| `stopPath`   | Para quando esse valor do corpo da resposta é `true`, ex.: `isLast`.                                      |
| `maxPages`   | Limite de segurança, de 1 a 1000 (padrão 100).                                                            |
| `onMaxPages` | O que acontece quando `maxPages` é atingido e ainda há páginas: `fail` (padrão) falha o passo; `stop` imprime um aviso e mantém os itens coletados até ali. |

- `storeAs` guarda `{ status, headers, body, items, pageCount, stopReason }`: `items` junta a lista de todas as páginas; `status`, `headers` e `body` vêm da última página pedida. `stopReason` é `noNextPage`, `lastPage` (`stopPath` era true), `emptyPage`, `maxPages` ou `httpError`.
- `paginate` não pode ser usado com o método `HEAD` (ele não retorna corpo).
- A paginação para quando não há próximo token ou link, `stopPath` é `true`, uma página vem sem itens ou `maxPages` é atingido.
- Um erro HTTP falha o passo, como sempre. Com `ignoreHttpErrors: true`, ele encerra a paginação e mantém os itens coletados até ali (`stopReason: "httpError"`, `status`/`body` da página com erro).
- Uma página que não é JSON, um `itemsPath` ausente ou que não é lista, ou um próximo token ou link já pedido falha o passo (um token que você já envia em `params` ou `body` conta como pedido). Tipos de mídia JSON terminados em `+json` (ex.: `application/vnd.api+json`) são lidos como JSON ao paginar. No modo `link`, um próximo link em outra origem (esquema, host e porta) que não a da primeira requisição, nem a origem para onde ela foi redirecionada, falha o passo, para que seus headers de autenticação nunca sejam enviados a outro host; links relativos são resolvidos a partir da URL final de onde a página veio.
- `headers`, `auth` e `body` são enviados em toda página, assim como `params` no modo `token` (no modo `link` a próxima URL é usada como veio, já que ela traz os parâmetros). `timeout` vale para cada página. `secret` e `secretPaths` valem para o corpo de cada página. Com `retry`, uma página que falha recomeça toda a paginação desde a primeira página; erros que se repetiriam em toda tentativa (`maxPages` com `onMaxPages: "fail"`, um próximo link em outra origem, um token ou link repetido, um token ou lista de itens inválidos) falham na hora, sem repetições. `paginate` deve ser escrito como texto e números simples (sem templates).

**Enviando dados de formulário.** Use `form` em vez de `body` para endpoints que esperam `application/x-www-form-urlencoded`, como a renovação de um token OAuth:

```json
{ "action": "apiRequest", "method": "POST", "url": "https://oauth2.googleapis.com/token",
  "form": { "client_id": "{{env.GOOGLE_CLIENT_ID}}", "client_secret": "{{env.GOOGLE_CLIENT_SECRET}}",
            "refresh_token": "{{env.GOOGLE_REFRESH_TOKEN}}", "grant_type": "refresh_token" },
  "storeAs": "auth", "secret": true, "secretPaths": ["access_token"] }
```

- Os valores podem ser texto, números, `true`/`false` ou uma lista (o campo é enviado uma vez por item), e aceitam templates. `form` também pode ser um único placeholder, ex.: `"form": "{{context.oauthForm}}"`, com um objeto montado num passo anterior; os campos são verificados quando o passo roda.
- O header `Content-Type` vira `application/x-www-form-urlencoded`. Se `headers` definir um `Content-Type`, ele precisa ser esse tipo (parâmetros como `; charset=UTF-8` são aceitos); qualquer outro tipo falha o passo, quando a configuração é carregada ou, para um header com template, quando o passo roda.
- `form` não pode ser usado junto com `body` e exige um método que envia corpo (não `GET`, `HEAD` nem `OPTIONS`). Um `form` vazio (`{}`) é ignorado.
- Com `paginate`, o formulário é enviado em toda página; envie o token na query (`tokenIn: "query"`, o padrão), já que `tokenIn: "body"` exige um `body` JSON.

**Baixando arquivos.** Use `saveTo` (caminho completo do arquivo) para gravar o corpo da resposta num arquivo em vez de guardá-lo no contexto. Quando o nome do arquivo vem dos dados (por exemplo, o nome de um anexo retornado por uma API), use `saveToDir` + `fileName`, para que o nome não aponte para fora da pasta:

```json
{ "action": "forEach", "list": "{{context.ticket.body.fields.attachment}}", "as": "att", "steps": [
  { "action": "apiRequest", "url": "{{context.att.content}}",
    "auth": { "type": "basic", "username": "{{env.JIRA_EMAIL}}", "password": "{{env.JIRA_TOKEN}}" },
    "saveToDir": "C:/work/{{context.ticketKey}}/attachments", "fileName": "{{context.att.filename}}",
    "retry": { "times": 2 } } ] }
```

- O corpo é gravado num arquivo temporário `.part` na mesma pasta e renomeado quando termina, então um download que falha ou estoura o tempo nunca deixa um arquivo pela metade (um arquivo existente mantém o conteúdo antigo). As pastas são criadas e um arquivo existente é sobrescrito.
- `fileName` deve ser só um nome: sem pastas, sem `\ / : * ? " < > |` ou caracteres de controle, sem ponto ou espaço no final, e não pode ser um nome de dispositivo do Windows (`CON`, `NUL`, `CONIN$`, `COM1`, `COM¹`, ..., também com extensão). Um nome inseguro falha o passo antes da requisição e não é repetido. Um nome sem templates é verificado quando a configuração é carregada.
- O `storeAs` guarda `{ status, headers, body, path, bytes, saved }`: depois de salvar, `body` é `null`, `saved` é `true` e `bytes` é o tamanho do arquivo. Um erro HTTP falha o passo e nada é gravado; com `ignoreHttpErrors: true`, `saved` é `false` e `body` traz a resposta de erro.
- Use apenas um entre `saveTo` ou `saveToDir` + `fileName`. Eles não podem ser usados com `paginate` nem `HEAD`. O `timeout` cobre o download inteiro. `secret`/`secretPaths` não valem para o arquivo salvo; eles mascaram o corpo de erro que é guardado (com `ignoreHttpErrors`) ou informado quando nada é salvo.
- Um erro de arquivo aparece como `[Action Runner] apiRequest saveTo: can't write "<caminho>": <erro>`. Erros que se repetiriam em toda tentativa (`ENOTDIR`, `EISDIR`, `ENAMETOOLONG`, `EEXIST`, `EINVAL`, ex.: uma pasta do caminho que é um arquivo) não são repetidos; erros de permissão e de bloqueio (`EACCES`, `EPERM`, `EBUSY`) e erros de rede continuam sendo.

**`setWebStorage`** injeta dados no web storage ou cookies do navegador. Útil para pré-autenticar sessões que exigem fluxos de login complexos (ex.: códigos OTP). Valores que são objetos ou arrays são automaticamente convertidos com `JSON.stringify` antes de serem armazenados. Cookies usam o formato nativo do `page.setCookie()` do Puppeteer.

Exemplo:

```json
{
  "action": "setWebStorage",
  "localStorage": {
    "token": "seu-jwt-token",
    "user": { "id": "123", "name": "john" }
  }
}
```

> **_NOTA:_** `setWebStorage` deve ser usado **após** um passo `navigate` para o domínio alvo, pois localStorage/sessionStorage está vinculado à origem da página. Para aplicar a sessão injetada, adicione outro passo `navigate` após `setWebStorage` para recarregar a página.
>
> **_NOTA:_** para apps que invalidam ou rotacionam autenticação com frequência, prefira `browserProfile` em vez de injetar tokens fixos via `setWebStorage`. Com perfil persistente, você faz login manual uma vez e reutiliza a sessão nas próximas execuções.

**`closeBrowser`** fecha o navegador de forma controlada. Geralmente usado como último passo de uma ação.

**`apiRequest`** executa chamadas HTTP e pode salvar o retorno no contexto com `storeAs`. O valor armazenado é sempre um objeto com três chaves: `status` (código HTTP), `headers` (cabeçalhos da resposta) e `body` (JSON parseado ou texto bruto); `paginate` adiciona `items`, `pageCount` e `stopReason`, e `saveTo`/`saveToDir` adicionam `path`, `bytes` e `saved`. Por exemplo, `{{context.apiResponse.body.id}}` acessa o campo `id` do corpo da resposta, e `{{context.apiResponse.status}}` lê o status HTTP.

**`wait`** é um delay genérico que pausa a ação por `ms` milissegundos. Não depende de browser, então pode ser usado com segurança entre passos não-browser (por exemplo, para limitar taxa entre `apiRequest`s dentro de um `forEach`, ou para dar tempo a um processo `shell` em background antes de testá-lo). Ele também é permitido em sub-passos de `forEachElement`.

```json
{
  "action": "forEach",
  "list": "{{context.userIds}}",
  "steps": [
    { "action": "apiRequest", "url": "https://api.example.com/users/{{context.item}}", "storeAs": "user" },
    { "action": "wait", "ms": 500 }
  ]
}
```

**`waitForPageState`** é o equivalente exclusivo de browser: aguarda até que um `selector` fique visível, a URL contenha um trecho, ou todos os overlays de loading terminem. Use `timeout` (padrão 30000 ms) para limitar a espera. Este passo exige um browser, então prefira `wait` para pausas não relacionadas a browser.

**`setVariable`** salva um valor resolvido no contexto para reutilização em passos seguintes. Útil para criar atalhos para valores aninhados ou para materializar variáveis de ambiente em chaves mais convenientes.

**`forEach`** itera sobre uma `list` (array, com suporte a interpolação) ou repete `count` vezes, executando `steps` a cada iteração. Quando `list` é informada, os sub-passos podem ler o item atual via `{{context.item}}`. O índice atual está sempre disponível como `{{context.index}}`. Valores externos de `item` e `index` são restaurados ao final do bloco, então `forEach` aninhados são seguros. Sub-passos podem ser qualquer ação registrada.

Defina `as` para dar nome às variáveis do loop: com `"as": "ticket"`, os sub-passos leem `{{context.ticket}}` e `{{context.ticketIndex}}` em vez de `item` e `index` (que não são alterados). Use em loops aninhados para que o loop interno ainda consiga ler o item do externo. `as` precisa ser um nome simples (letras, dígitos e `_`, sem começar com dígito). Com `count`, apenas `<as>Index` é definido.

```json
{ "action": "forEach", "list": "{{context.tickets}}", "as": "ticket", "steps": [
  { "action": "forEach", "list": "{{context.ticket.comments}}", "steps": [
    { "action": "shell", "command": "Write-Output '{{context.ticket.key}}: {{context.item.id}}'" }
  ] }
] }
```

Defina `continueOnError: true` para seguir em frente quando uma iteração falhar (como um script em lote que conta os tickets com falha e passa para o próximo). Cada falha é registrada no log e guardada como `{ index, item, error }` (`item` só com `list`; `error` com segredos mascarados). Ao final do loop, o passo falha se alguma iteração falhou, com uma mensagem que lista cada uma:

```text
[Action Runner] forEach: 1 of 3 iteration(s) failed:
- iteration 2 (ABC-12): [Action Runner] fail: ABC-12 has no workspace
```

Assim a ação termina com código 1, como um script que termina com `exit 1`. Defina `storeFailuresAs` (exige `continueOnError: true`) para também guardar a lista de falhas no contexto (`[]` quando nenhuma falhou, e também quando o loop falha antes de começar, ex.: `list` não é um array). Não pode ser o nome do item/índice deste loop (`item`/`index`, ou `<as>`/`<as>Index`). Para terminar com sucesso mesmo assim, ou para reportar as falhas, envolva o loop em `tryCatch` e leia `{{context.errorMessage}}` ou a lista guardada no `catch`. Um loop aninhado que falha conta como uma falha do loop externo. `continueOnError` precisa ser `true` ou `false`.

```json
{ "action": "forEach", "list": "{{context.ticketKeys}}", "as": "ticket", "continueOnError": true, "storeFailuresAs": "failures", "steps": [
  { "action": "ifElse", "left": "{{context.workspaces.parsed}}", "operator": "contains", "right": "{{context.ticket}}",
    "then": [{ "action": "invokeAction", "name": "review-ticket", "args": { "ticket": "{{context.ticket}}" } }],
    "else": [{ "action": "fail", "message": "{{context.ticket}} has no workspace" }] }
] }
```

**`fail`** interrompe a ação com um erro: `[Action Runner] fail: <message>` (mensagem padrão `Action stopped by fail step`). `message` suporta interpolação; um placeholder que ocupa a mensagem inteira e contém um número ou objeto é mostrado como texto (objetos como JSON). Como qualquer passo que falha, é capturado por `tryCatch` (como `{{context.errorMessage}}`), e dentro de um `forEach` com `continueOnError` marca como falha apenas a iteração atual. Use com `ifElse` para parar a partir de uma condição.

**`log`** imprime `message` com o nome da ação atual: `[INFO] - [Action Runner] - [minha-acao] Found 3 issue(s)`. `level` é `debug`, `info` (padrão), `warn` ou `error`. Diferente dos logs de passo do próprio runner, `info`, `warn` e `error` aparecem sem `-v` (`warn` e `error` vão para o stderr, `info` e `debug` para o stdout); `debug` só aparece com `-v`. `message` suporta interpolação; um placeholder que ocupa a mensagem inteira e contém um número ou objeto é mostrado como texto (objetos como JSON). Segredos são mascarados como em qualquer outro log. Dentro de uma ação filha chamada com `invokeAction`, aparece o nome da filha. `error` apenas imprime: não interrompe a ação (use `fail` para isso). `level` deve ser um dos quatro valores (não um template). Os templates em `message` são resolvidos mesmo quando uma linha `debug` é ocultada, então uma variável ausente faz o passo falhar também sem `-v`; use um padrão, ex.: `{{context.ticket ?? '-'}}`. `log` também pode ser usado dentro de `forEachElement`.

```json
{ "action": "log", "level": "warn", "message": "{{context.ticket}} sem workspace, pulando" }
```

**`shell`** executa comandos de shell (PowerShell por padrão) e também pode salvar a saída no contexto. Quando `storeAs` é definido, o valor armazenado tem o formato `{ stdout, stderr, exitCode }`, mais `parsed` quando `outputFormat` é definido (veja abaixo). Em caso de sucesso o `exitCode` é `0`; quando `ignoreExitCode: true` está definido e o comando falha, `exitCode` reflete o código de saída não-zero retornado pelo processo. Uma falha sem código de saída (timeout, sinal, `maxBuffer`, erro ao iniciar ou entrada inválida) é guardada como `1`, e o motivo é registrado no log.

Use `env` para passar variáveis de ambiente ao comando em vez de colar valores no texto do comando. Os valores suportam interpolação. Com `forwardEnvToWsl: true`, as chaves de `env` também são adicionadas ao `WSLENV`, então comandos iniciados com `wsl` as recebem:

```json
{
  "action": "shell",
  "env": { "JIRA_EMAIL": "eu@exemplo.com", "JIRA_TOKEN": "{{env.JIRA_TOKEN}}" },
  "forwardEnvToWsl": true,
  "commands": ["wsl -e bash /mnt/c/scripts/run.sh"]
}
```

Defina `liveOutput: true` para mostrar cada linha de stdout e stderr enquanto o comando roda (como `shell stdout: ...` / `shell stderr: ...`), útil para comandos longos como execuções de agentes com `timeout: 0`. Essas linhas aparecem mesmo sem `-v`, com segredos mascarados, e o bloco de stdout/stderr que o `-v` mostra no final é omitido nesse passo. A saída é mostrada por linha, e um retorno de carro também encerra a linha, então cada atualização de progresso aparece em sua própria linha. Texto sem quebra de linha aparece quando o comando termina, ou em partes de cerca de 65.536 caracteres. Uma parte nunca é cortada no meio de um segredo registrado: a saída pode ficar retida até chegar cerca do dobro disso, enquanto um segredo ainda pode estar chegando, e uma parte pode ficar maior para manter um segredo inteiro. Enquanto houver um segredo registrado com mais de 65.536 caracteres, esse texto é mostrado inteiro quando a linha termina. Quando o comando é interrompido (por `timeout`, `maxBuffer` ou um sinal), a última linha incompleta não é mostrada ao vivo (ela continua no resultado armazenado); com `-v` ela é mostrada quando o comando termina, como `shell stdout (unfinished line, not printed live): ...`. Os segredos são mascarados linha por linha, então uma linha de um segredo de várias linhas com menos de 8 caracteres não é mascarada. O resultado armazenado, `maxBuffer`, `timeout`, `ignoreExitCode` e as mensagens de falha são os mesmos de sem ele. `liveOutput` não pode ser usado com `secret: true`, pois o stdout só é mascarado quando o comando termina. A janela **Run Now** do app mostra essas linhas conforme chegam.

```json
{ "action": "shell", "command": "agent --run task.md", "timeout": 0, "liveOutput": true }
```

Defina `outputFormat` (junto com `storeAs`, que ele exige) para transformar o stdout em dados que os passos seguintes usam diretamente. O resultado armazenado mantém `stdout`, `stderr` e `exitCode` e ganha o campo `parsed`: `json` interpreta o stdout como JSON, `lines` gera um array de linhas não vazias e sem espaços nas pontas (funciona com CRLF), e `text` devolve o stdout como está. JSON inválido falha o passo; com `ignoreExitCode: true` e um comando que falha, o erro de interpretação vira um aviso no log e `parsed` fica de fora. Com `secret: true`, cada valor interpretado também é mascarado.

```json
[
  { "action": "shell", "command": "Get-ChildItem C:\\reports -Name", "outputFormat": "lines", "storeAs": "reports" },
  { "action": "forEach", "list": "{{context.reports.parsed}}", "steps": [
    { "action": "shell", "command": "Write-Output 'report: {{context.item}}'" }
  ] }
]
```

**`readFile`** lê um arquivo para o contexto. `format` é `text` (padrão), `json` (valor interpretado) ou `lines` (array de linhas não vazias, sem espaços nas pontas). Um BOM UTF-8 é removido. Prefira caminhos absolutos: caminhos relativos partem do diretório de trabalho, que depende de como a ação é iniciada (UI, terminal, tarefa agendada). Um arquivo inexistente falha o passo, a menos que `optional: true` esteja definido; nesse caso `null` é armazenado; outros erros de leitura (acesso negado, um diretório, um arquivo bloqueado) sempre falham. `encoding` deve ser uma codificação do Node.js, como `utf8` (padrão), `utf16le` ou `latin1`. Use `secret: true` para mascarar o conteúdo nos logs seguintes; o conteúdo em si nunca é registrado no log.

```json
{ "action": "readFile", "path": "C:\\data\\tickets.json", "format": "json", "storeAs": "tickets" }
```

**`writeFile`** grava `content` em `path` (objetos e arrays como JSON indentado), criando as pastas que faltam. `backupIfExists: true` renomeia um arquivo existente com um carimbo de data/hora antes; `storeAs` guarda o caminho do arquivo. Com `append: true` o conteúdo é adicionado ao fim do arquivo (criado se não existir) em vez de substituí-lo. Nenhuma quebra de linha é adicionada, então termine o conteúdo com `\n` em logs por linha. `append` não pode ser combinado com `backupIfExists`.

```json
{ "action": "writeFile", "path": "C:\\jira\\{{context.ticket}}\\STATUS.md", "content": "- {{context.stage}}\n", "append": true }
```

**Passos de caminho** (`listPaths`, `copyPath`, `deletePath`, `createDir`) substituem `mkdir`, `find`, `cp`/`rsync --exclude` e `rm -rf` em scripts. Eles funcionam com caminhos do Windows e com caminhos do WSL (`/home/...` com `"wsl": true`, veja **Caminhos do WSL** abaixo). Os campos de caminho aceitam interpolação; prefira caminhos absolutos (caminhos relativos partem do diretório de trabalho). Os quatro aceitam `retry`, o que ajuda com arquivos bloqueados por outro programa; erros sobre a forma do caminho (um arquivo onde se espera uma pasta, copiar uma pasta para dentro dela mesma) falham na hora.

- **`createDir`** cria `path` e as pastas pai que faltam. Uma pasta existente não é erro. `storeAs` guarda o caminho da pasta.
- **`deletePath`** apaga um arquivo, uma pasta ou um link. `path` deve ser um caminho completo, com letra de unidade ou compartilhamento (`C:\...`, `\\servidor\compartilhamento\...`) ou um caminho do WSL; `\tmp` (e `/tmp` sem `wsl: true`) são recusados porque o Windows os colocaria na unidade atual. Uma pasta com conteúdo precisa de `recursive: true`; sem isso o passo falha e nada é apagado. Um caminho inexistente falha o passo, a menos que `optional: true` (então é ignorado). Um link ou junction é removido como link: a pasta para a qual ele aponta nunca é tocada. Raízes de unidade e de compartilhamento (`C:\`, `\\servidor\compartilhamento`, `\\?\UNC\servidor\compartilhamento`), sua pasta pessoal e as pastas acima dela (ex.: `C:\Users`) e as pastas Windows, Program Files e ProgramData são sempre recusadas; pastas dentro delas (ex.: um cache dentro da sua pasta pessoal) são permitidas. Nomes curtos (`C:\PROGRA~1`) e junctions no caminho são resolvidos antes dessa verificação, e compartilhamentos administrativos (`\\host\C$\Windows`, `\\?\UNC\host\C$\...`, qualquer host) e caminhos `\\?\C:\` são verificados pelo caminho da unidade. `storeAs` guarda `{ path, deleted, type }` (`type` é `file`, `dir`, `link`, ou `null` quando não havia nada).
- **`copyPath`** copia o arquivo ou a pasta em `from` para o caminho exato `to` (como `cp -a from/. to/`: o conteúdo de uma pasta vai para dentro de `to`, criando-a e as pastas pai). `exclude` lista nomes ou padrões a ignorar em qualquer nível (ex.: `["node_modules", "*.log"]`; apenas nomes, sem diferenciar maiúsculas de minúsculas). Arquivos existentes são substituídos, a menos que `overwrite: false`, que falha o passo quando `to` já existe. As datas dos arquivos são mantidas, e links e junctions são copiados como links para o mesmo destino (o conteúdo deles não é copiado); um arquivo ou pasta real no destino nunca é substituído por um link. A cópia de uma pasta não é atômica: se falhar no meio, os arquivos já copiados ficam; por isso `overwrite: false` não pode ser combinado com `retry`. No Windows, criar um symlink de arquivo ou um symlink de pasta relativo exige o Modo de Desenvolvedor ou direitos de administrador; um erro de permissão ao criar um (sem o Modo de Desenvolvedor, ou uma pasta sem permissão de escrita) falha o passo na hora (sem repetir) com uma dica para corrigir ou adicionar o nome do link em `exclude`. Junctions não precisam do Modo de Desenvolvedor. `storeAs` guarda o caminho de destino.
- **`listPaths`** lista as entradas da pasta `path` cujo nome corresponde a `pattern` (`*` quaisquer caracteres, `?` um caractere; padrão `*`; sem diferenciar maiúsculas de minúsculas, a menos que `caseSensitive: true`) e as guarda em `storeAs` como uma lista de `{ path, name, type, relativePath }` (`path` é o caminho absoluto, `type` é `file` ou `dir`), ordenada por `relativePath`. `type` limita o resultado a `file` ou `dir` (padrão `any`). `recursive: true` também lista subpastas, até `maxDepth` níveis (1–100; 1 = apenas as entradas da própria pasta); links e junctions são listados mas não percorridos, e subpastas que não podem ser lidas são ignoradas. `contains` mantém apenas pastas que contêm diretamente aquele nome exato, ex.: `".git"` para encontrar repositórios (`.` e `..` são recusados: toda pasta os tem; `*` e `?` também, inclusive quando o valor vem de um template). Uma pasta inexistente falha o passo, a menos que `optional: true` (então `[]` é guardado).

```json
[
  { "action": "listPaths", "path": "C:\\jira\\{{context.ticket}}\\attachments", "pattern": "*plan*.md", "type": "file", "optional": true, "storeAs": "plans" },
  { "action": "ifElse", "left": "{{context.plans.0.path}}", "operator": "exists",
    "then": [{ "action": "copyPath", "from": "{{context.plans.0.path}}", "to": "C:\\jira\\{{context.ticket}}\\IMPLEMENTATION_PLAN.md" }] },
  { "action": "listPaths", "path": "C:\\Users\\me\\.cursor", "pattern": "statsig-cache.json*.tmp", "type": "file", "storeAs": "tempFiles" },
  { "action": "forEach", "list": "{{context.tempFiles}}", "as": "tempFile",
    "steps": [{ "action": "deletePath", "path": "{{context.tempFile.path}}", "optional": true }] }
]
```

**Caminhos do WSL.** No Windows, os passos de caminho, `readFile`, `writeFile`, `apiRequest` `saveTo`/`saveToDir` e `ifElse` `fileExists`/`dirExists` também aceitam caminhos do WSL. O passo então roda dentro do WSL (pelo `wsl.exe`), então os arquivos do Linux mantêm permissões e links e nada passa pelo compartilhamento lento `\\wsl.localhost`.

- O WSL é opcional por passo. Defina `"wsl": true` no passo: um caminho que começa com uma única `/` (ex.: `/home/eu/repos`) passa a ser um caminho do WSL na sua distro padrão. Definir `wslDistro` (ex.: `"Ubuntu"`) também ativa o WSL e escolhe a distro. Sem nenhum dos dois, `/pasta` mantém o significado do Windows (`C:\pasta`, a raiz da unidade atual).
- Caminhos `\\wsl.localhost\<distro>\...` e `\\wsl$\<distro>\...` são sempre caminhos do WSL nessa distro (`wslDistro`, se definido, deve ser igual). É a única forma que o `ifElse` `fileExists`/`dirExists` trata como WSL, já que o `ifElse` não tem a opção `wsl`.
- Os resultados (`storeAs`, entradas do `listPaths`, logs) usam a forma que você escreveu.
- Com `wsl: true`, caminhos `/mnt/<unidade>/...` são caminhos do Windows (`/mnt/c/x` é `C:\x`) e seguem as regras do Windows. Outros caminhos do Windows (`C:\...`, caminhos relativos) são um erro num passo com WSL ativado, e `"wsl": false` com `wslDistro` também é um erro.
- Escreva caminhos completos: `~` e `$HOME` não são expandidos.
- `timeout` (milissegundos) nos passos de caminho, `readFile` e `writeFile` interrompe o passo quando o WSL demora mais que isso (por exemplo, quando o `wsl.exe` trava ao iniciar); o passo falha e é repetido se tiver `retry`. No `apiRequest`, `timeout` limita a requisição e, separadamente, a passagem do arquivo salvo para o WSL. Sem `timeout` não há limite. Não tem efeito em caminhos do Windows.
- `copyPath` só copia dentro de um mesmo lugar: Windows para Windows, ou dentro de uma mesma distro do WSL. Copiar entre Windows e WSL falha. Dentro do WSL uma pasta é copiada com `tar` (os nomes de `exclude` continuam sem diferenciar maiúsculas; links são mantidos como links).
- `deletePath` recusa `/`, pastas de primeiro nível (`/home`, `/usr`, ...), `/home/<nome>`, `/mnt/<nome>`, sua pasta pessoal do WSL e as pastas acima dela, depois de resolver links. Um caminho que na verdade fica numa unidade do Windows (por um link para `/mnt/c/...`) também é recusado: apague-o pelo caminho do Windows.
- `contains` do `listPaths` não olha dentro de pastas que são links.
- Cada passo no WSL inicia o `wsl.exe`, o que leva cerca de meio a um segundo mesmo com o WSL já rodando. Um `wsl.exe` ausente ou uma distro desconhecida falham na hora, sem novas tentativas.
- Antes da 1.3.0, caminhos `\\wsl.localhost\...` eram lidos e escritos pelo compartilhamento de arquivos do Windows; agora rodam dentro do WSL.

```json
[
  { "action": "listPaths", "wsl": true, "path": "/home/eu/templates", "contains": ".git", "type": "dir", "storeAs": "repos" },
  { "action": "forEach", "list": "{{context.repos}}", "as": "repo",
    "steps": [{ "action": "copyPath", "wsl": true, "from": "{{context.repo.path}}", "to": "/home/eu/workspaces/{{context.ticket}}/{{context.repo.name}}", "exclude": ["node_modules"], "timeout": 600000 }] },
  { "action": "deletePath", "wsl": true, "path": "/home/eu/.npm/_cacache", "recursive": true, "optional": true }
]
```

**`transform`** avalia uma expressão JavaScript e armazena o resultado. Use para contar, mapear, filtrar, combinar ou remodelar dados de passos anteriores. A expressão lê `context`, uma cópia do contexto da ação (alterá-la não afeta outros passos), e os recursos padrão do JavaScript (`JSON`, `Math`, `Date`, `Intl`, `encodeURIComponent`, ...). Ela não tem acesso a `process`, `require`, `env`, arquivos ou rede; para usar um valor de env, guarde-o antes com `setVariable`. Para várias instruções, use uma arrow function chamada na hora: `(() => { const open = ...; return open.length; })()`. Um único `;` no final é permitido. A expressão **não** é interpolada: escreva `context.issues`, não `{{context.issues}}` (templates na expressão são rejeitados). Ela precisa terminar dentro de `timeoutMs` (padrão 1000 ms) e não pode ser assíncrona. O resultado é armazenado como dado JSON: datas viram strings ISO, `NaN` e `Infinity` viram `null` e campos `undefined` são removidos; retornar `undefined`, uma função, uma Promise, um `Map` ou um `Set` falha o passo (converta para array ou objeto). Erros de sintaxe são informados quando a configuração é validada. O resultado nunca é registrado no log, apenas o seu formato (por exemplo `array(12)`). Um valor calculado a partir de um segredo (por exemplo parte de um token) não é mascarado automaticamente; defina `secret: true` para mascarar o resultado. A expressão roda em um contexto `vm` isolado do Node.js, que protege o runner de erros, mas não é uma barreira de segurança: trate expressões como o resto da sua configuração.

```json
[
  { "action": "transform", "expression": "context.tickets.length", "storeAs": "ticketCount" },
  { "action": "transform", "expression": "context.tickets.filter((t) => t.status !== 'Done').map((t) => t.key)", "storeAs": "openKeys" },
  { "action": "transform", "expression": "context.openKeys.filter((key) => !context.handledKeys.includes(key))", "storeAs": "newKeys" },
  { "action": "transform", "expression": "'project = APP AND key in (' + context.newKeys.join(',') + ')'", "storeAs": "jql" },
  { "action": "transform", "expression": "encodeURIComponent(context.jql)", "storeAs": "encodedJql" }
]
```

**Segredos nos logs:** valores resolvidos a partir de `{{env.*}}` são substituídos por `***` nos logs, mensagens de erro do action-runner e em `{{context.errorMessage}}`. Por padrão todo valor `{{env.*}}` é mascarado; defina `secretEnv` na ação para mascarar apenas os nomes listados (os nomes não diferenciam maiúsculas de minúsculas no Windows, então `SF_TOKEN` também cobre `{{env.sf_token}}`). Ações filhas chamadas com `invokeAction` mascaram os nomes da ação pai mais os seus próprios nomes de `secretEnv`; uma filha sem `secretEnv` mascara todo valor de env, como quando roda sozinha (uma filha nunca desliga o modo de mascarar tudo). Para mascarar valores gerados durante a execução, defina `secret: true` em `shell` (stdout e cada valor de `parsed`), `apiRequest` (valores de texto e números do corpo da resposta), `setVariable` (source), `readFile` (conteúdo do arquivo) ou `transform` (resultado). Em `apiRequest`, adicione `secretPaths` (caminhos com ponto dentro do corpo da resposta, ex.: `access_token`, `data.refresh_token`, `items.0.token`) para mascarar apenas esses campos em vez de todos os valores: um valor listado com menos de 4 caracteres não é mascarado (8 para cada valor dentro de um objeto listado), caminhos não encontrados são ignorados e um corpo que não é JSON continua sendo mascarado inteiro. `secretPaths` requer `secret: true`. O mascaramento substitui toda ocorrência do texto, então valores curtos precisam de um tamanho mínimo para não esconder texto comum dos logs: valores marcados explicitamente (um valor inteiro guardado com `secret: true`, ou um nome listado em `secretEnv`) precisam de 4+ caracteres; valores mascarados implicitamente (valores de env mascarados pelo padrão, campos dentro de uma resposta ou objeto secreto e linhas individuais de um valor com várias linhas) precisam de 8+ caracteres. Para mascarar um valor curto, liste-o em `secretEnv` ou guarde-o sozinho com `setVariable` e `secret: true`. Um passo shell que falha informa o código de saída, timeout, sinal ou erro ao iniciar, mais o stderr, nunca a linha de comando.

```json
{
  "secretEnv": ["JIRA_TOKEN"],
  "steps": [
    { "action": "apiRequest", "url": "https://auth.example.com/token", "storeAs": "auth", "secret": true, "secretPaths": ["access_token", "refresh_token"] }
  ]
}
```

No editor da UI, o `secretEnv` fica em **Action settings** (junto do perfil de navegador): clique no botão **Settings** na barra do editor para exibi-las no painel da direita; clique em um passo ou no botão de novo para voltar. O botão mostra um resumo curto e um marcador `!` quando alguma configuração é inválida. Nas configurações, deixe **Mask all env values** marcado para o padrão, ou desmarque e liste os nomes a mascarar. Os nomes de env usados nos passos da ação aparecem como sugestões para adicionar com um clique.

**`getArguments`** valida e mapeia argumentos da CLI (passados via `--arg.<nome>=<valor>`) ou argumentos de uma ação pai (via `invokeAction`) para o contexto de execução. Use `required` para listar argumentos obrigatórios (lança erro se ausente), `optional` para argumentos mapeados somente quando presentes, e `defaults` para fornecer valores padrão para argumentos ausentes.

**`invokeAction`** chama outra ação definida no config `actionRunner` pelo nome. A ação filha executa com um contexto isolado alimentado por `args`. Use `storeAs` para copiar o contexto final da ação filha de volta para o contexto pai. `continueOnError: true` impede que falhas na ação filha abortem a ação pai (precisa ser `true` ou `false`). A recursão é limitada a 5 níveis. No editor da UI, uma ação não pode invocar a si mesma fora de um bloco `ifElse`; coloque auto-invocações protegidas dentro de `then` ou `else` (por exemplo, loops de retry com contador).

Exemplo de ação composável:

```json
{
  "actionRunner": {
    "perform-api-request": {
      "steps": [
        { "action": "getArguments", "required": ["message"] },
        {
          "action": "apiRequest",
          "method": "POST",
          "url": "https://api.example.com/v1/notify",
          "params": {
            "userId": "{{env.GENERIC_USER_ID}}",
            "message": "{{context.message}}",
            "apiKey": "{{env.GENERIC_API_KEY}}"
          },
          "ignoreHttpErrors": true
        }
      ]
    },
    "meu-fluxo": {
      "steps": [
        { "action": "shell", "command": "echo 'trabalhando'" },
        {
          "action": "invokeAction",
          "name": "perform-api-request",
          "args": { "message": "fluxo concluído" },
          "continueOnError": true
        }
      ]
    }
  }
}
```

**`ifElse`** avalia uma condição em runtime e executa o array de passos `then` ou `else`. O array `else` é opcional. Uma condição simples usa `left`, `operator` e `right`:

| Operador | Verdadeiro quando | `right` |
| --- | --- | --- |
| `eq`, `neq`, `gt`, `gte`, `lt`, `lte` | A comparação é verdadeira. Quando os dois valores são números finitos, a comparação é numérica; caso contrário, como strings. | obrigatório |
| `exists` | `left` está definido e não vazio. Um placeholder que ocupa o campo inteiro e não tem valor conta como inexistente (o passo não falha). | — |
| `contains` | `left` é uma lista com um item igual a `right`, ou um texto que contém `right`. Itens da lista são comparados como números quando os dois lados são números ou texto numérico, senão como texto (`null` e booleanos nunca são iguais a `0` ou `1`). | obrigatório |
| `in` | `right` é uma lista com um item igual a `left` (uma lista no JSON ou uma lista `{{context.*}}`), ou um texto que contém `left`. Itens da lista são comparados como em `contains`. | obrigatório |
| `matches` | `left` corresponde à regex JavaScript em `right`. `flags` opcional: `i`, `m`, `s`, `u`. | obrigatório |
| `fileExists`, `dirExists` | `left` é o caminho de um arquivo / pasta existente. Caminhos relativos partem do diretório de trabalho do runner. Um placeholder que ocupa o campo inteiro sem valor, ou um caminho que não pode ser lido (sem acesso, caminho inválido), conta como inexistente. | — |

No editor da UI, `left` deve ser um único placeholder `{{context.*}}`, `{{env.*}}` ou `{{date.*}}`, exceto em `fileExists` e `dirExists`, onde é um caminho que pode conter placeholders.

Para combinar condições, use `condition` no lugar de `left`/`operator`/`right`. Cada nó é `{ "and": [...] }`, `{ "or": [...] }`, `{ "not": {...} }` ou uma condição simples. `and` para na primeira condição falsa e `or` na primeira verdadeira, então as condições seguintes não são resolvidas (uma variável ausente nelas não faz o passo falhar).

```json
{
  "action": "ifElse",
  "condition": {
    "and": [
      { "left": "C:\\workspaces\\{{context.ticket}}", "operator": "dirExists" },
      { "not": { "left": "{{context.fileName}}", "operator": "matches", "right": "plan", "flags": "i" } }
    ]
  },
  "then": [{ "action": "shell", "command": "echo workspace pronto" }]
}
```

Exemplo:

```json
{
  "action": "ifElse",
  "left": "{{context.retries}}",
  "operator": "lt",
  "right": "3",
  "then": [
    {
      "action": "invokeAction",
      "name": "retryWorkflow",
      "args": { "retries": "{{context.retries}}" }
    }
  ],
  "else": [
    { "action": "shell", "command": "echo max retries reached" }
  ]
}
```

**`while`** repete seus `steps` enquanto uma condição for verdadeira. Usa os mesmos campos de condição e operadores do `ifElse` (`left`/`operator`/`right`/`flags`, ou `condition` com `and`/`or`/`not`). A condição é checada antes de cada iteração, então os passos dentro do loop podem mudar o resultado, e uma condição falsa no início não roda nenhuma iteração. Durante o loop `{{context.index}}` guarda a iteração a partir de 0 (ou `{{context.<as>Index}}` quando `as` é definido); ele é definido antes de cada checagem, então a condição pode lê-lo, e o valor anterior é restaurado quando o loop termina. `maxIterations` (inteiro positivo, padrão 1000) limita o loop: se a condição ainda for verdadeira depois desse número de iterações, o passo falha com `while: maxIterations (N) reached`. Não há pausa entre iterações, então adicione um passo `wait` ao fazer polling.

**`break`** sai do `while` ou `forEach` mais interno, e a execução continua depois desse loop. **`continue`** encerra a iteração atual; em um `while` a condição é checada de novo e a iteração pulada ainda conta para o `maxIterations`. Os dois não têm campos e precisam estar dentro de um `while` ou `forEach` da mesma ação (também dentro de `ifElse` ou `tryCatch` dentro do loop, mas não dentro de `forEachElement`); caso contrário a config é rejeitada. Em loops aninhados eles afetam só o loop mais interno. Em um `tryCatch` eles pulam o `catch`, não definem `errorMessage` e ainda rodam o `finally`. Nunca são repetidos por `retry` nem contados como falha pelo `continueOnError` do `forEach`. Um `break`/`continue` que escapa de uma ação filha do `invokeAction` vira um erro normal na ação pai.

```json
{
  "action": "while",
  "left": "{{context.status}}",
  "operator": "neq",
  "right": "done",
  "maxIterations": 30,
  "steps": [
    { "action": "apiRequest", "url": "https://api.example.com/v1/jobs/{{context.jobId}}", "storeAs": "job" },
    { "action": "setVariable", "source": "{{context.job.body.status}}", "storeAs": "status" },
    {
      "action": "ifElse",
      "left": "{{context.status}}",
      "operator": "eq",
      "right": "failed",
      "then": [{ "action": "break" }]
    },
    { "action": "wait", "ms": 2000 }
  ]
}
```

**`tryCatch`** envolve passos em semântica try/catch/finally. Se algum passo em `try` lançar erro, a mensagem é armazenada em `context.errorMessage` e os passos de `catch` são executados. Passos em `finally` sempre executam, independentemente de sucesso ou falha. Se nenhum `catch` for definido, o erro é relançado para o fluxo pai.

Exemplo:

```json
{
  "action": "tryCatch",
  "try": [
    { "action": "shell", "command": "comando-arriscado" },
    {
      "action": "invokeAction",
      "name": "perform-api-request",
      "args": { "message": "tarefa concluída com sucesso" }
    }
  ],
  "catch": [
    {
      "action": "invokeAction",
      "name": "perform-api-request",
      "args": { "message": "tarefa falhou, erro: {{context.errorMessage}}" }
    }
  ]
}
```

### Placeholders dinâmicos

Todos os campos string dos passos aceitam interpolação:

- `{{context.algum.campo}}` para ler valores produzidos por passos anteriores.
- `{{env.VARIAVEL}}` para ler variáveis de ambiente da máquina.
- `{{date.*}}` para inserir a data ou hora atual (veja **Valores de data** abaixo).

Um placeholder sem valor (`undefined` ou `null`) faz o passo falhar. Adicione `??` e um valor padrão para usar no lugar: `{{context.nome ?? 'visitante'}}`, `{{env.PORT ?? 8080}}`. O padrão é um único literal: uma string entre aspas (`'texto'` ou `"texto"`), um número, `true`, `false` ou `[]`. Ele só é usado quando o valor está ausente, não quando é `""`, `0` ou `false`. Quando o placeholder ocupa o campo inteiro, o padrão mantém o tipo (`{{context.retries ?? 3}}` é o número `3`); dentro de um texto maior ele é inserido como texto. Um padrão inválido é informado quando a configuração é validada, assim como um padrão entre aspas que contém `{` ou `}` (ex.: `{{context.x ?? '{}'}}`), que não pode ser usado. Um padrão não é registrado como segredo (apenas um valor real de env é). Casos úteis: `"list": "{{context.items ?? []}}"` faz o `forEach` rodar zero vezes quando `items` nunca foi definido (o padrão de `list` precisa ser `[]`), e `"left": "{{context.ticket ?? ''}}"` com `contains` ou `matches` faz o `ifElse` seguir pelo `else` em vez de falhar (`exists`, `fileExists` e `dirExists` já tratam um valor ausente como falso).

**Valores de data:** `{{date.*}}` aceita uma destas chaves:

| Placeholder | Valor | Exemplo |
| --- | --- | --- |
| `{{date.now}}` | Data e hora em UTC (ISO 8601) | `2026-12-20T14:03:05.123Z` |
| `{{date.localNow}}` | Data e hora locais com o deslocamento de UTC | `2026-12-20T11:03:05.123-03:00` |
| `{{date.today}}` | Data local | `2026-12-20` |
| `{{date.time}}` | Hora local | `11:03:05` |
| `{{date.timestamp}}` | Milissegundos desde 1970-01-01 UTC | `1797775385123` |

Os valores locais usam o fuso horário da máquina que executa a ação (a variável de ambiente `TZ` tem prioridade). O relógio é lido uma vez por passo: todos os `{{date.*}}` de um passo (e todas as condições de um `ifElse`) mostram o mesmo instante, e um passo repetido com `retry` mantém o valor da primeira tentativa (no `invokeAction`, isso vale para os `args`; os passos da ação filha leem o relógio de novo a cada tentativa); o passo seguinte lê o relógio de novo. `{{date.timestamp}}` é um número quando ocupa o campo inteiro e texto dentro de uma string maior. Uma chave desconhecida (ex.: `{{date.week}}`) e um padrão `??` (uma data sempre tem valor) são reportados na validação do config. Valores de data não são segredos e não podem ser usados como `list` de um `forEach`. Para cálculos com datas (intervalos de semana ou mês, outros formatos), use `Date` em um passo `transform`, ex.: `"expression": "new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)"`. Exemplo: `{ "action": "writeFile", "path": "C:\\work\\STATUS.md", "content": "- {{date.localNow}} planned\n", "append": true }`.

Exemplo:

```json
{
  "action": "apiRequest",
  "url": "{{API_URL}}",
  "params": {
    "firstParam": "paramFirst"
  },
  "auth": {
    "type": "basic",
    "username": "email@example.com",
    "password": "{{env.PASSKEY}}"
  },
  "storeAs": "apiResponse"
}
```

A variável `apiResponse` terá o formato `{ status, headers, body }`. Acesse campos aninhados com `{{context.apiResponse.body.someField}}`.

### 3.2 touch

#### 3.2.1 Especificações

O comando `touch` cria um novo arquivo vazio ou atualiza a data de modificação de um arquivo existente. Ele funciona de maneira semelhante ao comando `touch` no Unix.

Por exemplo, o comando `touch arquivo.txt` cria o arquivo `arquivo.txt` se ele não existir ou atualiza a data de modificação para o momento atual se já existir.

#### 3.2.2 Configuração

De maneira semelhante ao comando anterior e como mencionado na seção 1.2 deste README, é preciso configurar o comando no `$PROFILE`. Uma vez aberto o profile o comando fica da seguinte maneira:

```
New-Alias -Name touch -Value Path\To\Your\Cloned\Repo\touch\touch.bat
```

### 3.3 reinitialize

#### 3.3.1 Especificações

O comando `reinitialize` reinicializa o seu PowerShell, carregando quaisquer novas alterações feitas no seu `$PROFILE` sem que você precise fechar o terminal.

#### 3.3.2 Configuração

da mesma forma que o comando anterior e conforme mencionado na seção 1.2 deste README, você precisa configurar o comando no `$PROFILE`. Uma vez aberto o profile, o comando fica assim:

```powershell
New-Alias -Name reinitialize -Value Caminho\Para\Seu\Repositorio\Clonado\commands\reinitialize\reinitialize.bat
```

Claro, aqui está o markdown traduzido para o português:

---

### 3.4 Catálogo de comandos pré-definidos

O ShellForge inclui **20 comandos pré-definidos**. Ative-os na UI desktop (aba `Pre-defined Commands`) ou adicionando aliases no bloco gerenciado do `$PROFILE`.

Novos comandos ficam **desabilitados por padrão** até serem ativados na UI.

| Categoria | Comando | Descrição |
| --- | --- | --- |
| Core | `action-runner` | Executa fluxos de ações customizadas do `config/config.json` |
| Ciclo do shell | `reinitialize` | Recarrega o profile do PowerShell atual |
| Ciclo do shell | `reload-env` | Atualiza o `PATH` na sessão atual |
| Ciclo do shell | `profile` | Abre o `$PROFILE` no editor preferido |
| Paridade Unix | `touch` | Cria arquivo ou atualiza data de modificação |
| Paridade Unix | `which` | Imprime o caminho resolvido de um comando |
| Paridade Unix | `mkdirp` | Cria diretórios aninhados |
| Paridade Unix | `open` | Abre arquivos, pastas ou URLs |
| Paridade Unix | `pbcopy` | Copia stdin ou arquivo para a área de transferência |
| Paridade Unix | `pbpaste` | Imprime conteúdo da área de transferência |
| Paridade Unix | `realpath` | Resolve caminho absoluto canônico |
| Paridade Unix | `uuid` | Gera UUID (`-n` sem quebra de linha) |
| Paridade Unix | `head` | Imprime primeiras linhas (`-n` opcional) |
| Paridade Unix | `tail` | Imprime últimas linhas (`-n` opcional) |
| Paridade Unix | `watch` | Reexecuta comando a cada N segundos (`-n` opcional) |
| Paridade Unix | `git-root` | Encontra raiz do repositório Git (`--cd` muda diretório) |
| Utilitários Windows | `kill-port` | Encerra processo na porta TCP (`-f` opcional) |
| Utilitários Windows | `as-admin` | Executa comando como administrador |
| Utilitários Windows | `hidden` | Executa comando em janela oculta |

Detalhes de implementação:

- Cada comando fica em `<command-key>/<command-key>.bat`.
- Novos comandos usam scripts PowerShell com helpers em [`command-lib/ShellForge.CommandLib.ps1`](command-lib/ShellForge.CommandLib.ps1).
- O ShellForge não inclui `sleep`; use o alias nativo `sleep` ou `Start-Sleep` do PowerShell.
- Metadados e ordem canônica (Action Runner primeiro) ficam em [`ui/src/shared/predefinedCommandsRegistry.ts`](ui/src/shared/predefinedCommandsRegistry.ts).

### 3.5 Tarefas Agendadas

#### 3.5.1 Especificações

A pasta `scheduled-tasks/` contém um script PowerShell de exemplo que cria uma Tarefa Agendada do Windows para executar qualquer comando customizado em um cronograma recorrente. Ele utiliza `Register-ScheduledTask` para criar uma tarefa com gatilhos semanais configuráveis. A tarefa carrega seu `$PROFILE` antes de executar para que funções e aliases customizados estejam disponíveis.

Você pode encontrar o exemplo em `scheduled-tasks/setup-scheduled-task.example.ps1`.

#### 3.5.2 Configuração

1. Copie o arquivo de exemplo e renomeie-o (ex.: `setup-minha-tarefa.ps1`).
2. Abra a cópia e substitua os placeholders:
   - `$TaskName` — defina um nome único para sua tarefa agendada.
   - `$triggerTimes` — defina os horários em que deseja que a tarefa seja disparada (formato 24h).
   - `$weekdays` — defina os dias da semana.
   - `{{YOUR_COMMAND_HERE}}` — substitua pelo comando ou função que deseja executar (ex.: uma função definida no seu `$PROFILE`).

3. Execute o script uma vez em um terminal PowerShell **elevado** (Administrador):

```powershell
.\scheduled-tasks\setup-minha-tarefa.ps1
```

Para remover a tarefa agendada:

```powershell
.\scheduled-tasks\setup-minha-tarefa.ps1 -Remove
```

Você pode verificar se a tarefa foi criada com:

```powershell
Get-ScheduledTask -TaskName "YourTaskName" | Get-ScheduledTaskInfo
```

> **_NOTA:_** certifique-se de que o comando referenciado já está definido no seu `$PROFILE` antes de executar o script de configuração, pois a tarefa agendada depende dele.

---

## 4. Interface Desktop

O repositório agora também possui um gerenciador desktop em `ui/` para configurar:

- comandos pré-definidos e aliases (20 comandos; Action Runner sempre primeiro)
- ações customizadas do `config/config.json` (com toggle `availableOnCLI`, favoritas e aliases)
- arquivos de tarefas agendadas em `scheduled-tasks/`

Comportamentos principais da UI desktop:

- busca no cabeçalho da aba filtra linhas em todas as abas (a busca é resetada ao trocar de aba)
- a estrela ao lado do nome de uma ação customizada a marca como favorita (salvo em `ui.customActions.<nome>.favorite`); as favoritas aparecem sempre primeiro, também durante a busca
- o campo **Grupo** de cada ação customizada a coloca em um grupo recolhível (salvo em `ui.customActions.<nome>.group`); os grupos aparecem em ordem alfabética com **Sem grupo** por último, e quais grupos estão recolhidos fica salvo localmente, não no `config.json`
- aba de comandos pré-definidos inclui filtros por categoria (`Core`, `Shell lifecycle`, `Unix parity`, `Windows utilities`)
- modais de edição salvam automaticamente após 10 segundos sem alterações e também aceitam salvar manualmente
- modais de criação salvam apenas ao clicar em `Save`
- estados do botão de salvar em edição: `Save`, `Saving...` e `Saved`
- toggles das linhas de tarefas agendadas executam o script `.ps1` correspondente (`-Remove` ao desligar); depois de desligar uma tarefa, o app confere o Agendador de Tarefas do Windows e mostra um erro se a tarefa continuar registrada
- cada linha de tarefa agendada mostra o estado no Agendador de Tarefas do Windows quando ela não vai ser executada: **Não registrada**, **Desativada no Agendador de Tarefas** ou **Status desconhecido** (o Agendador de Tarefas não pôde ser lido; um aviso aparece acima da lista e os toggles ficam bloqueados). **Atualizar** recarrega os estados
- ao excluir uma tarefa agendada registrada, o app pergunta se ela também deve ser removida do Agendador de Tarefas do Windows (marcado por padrão; exige privilégios de administrador). Excluir apenas o script deixa a tarefa do Windows em execução
- **Tarefas do Windows sem script do ShellForge** lista tarefas que um script de configuração do ShellForge registrou (na pasta raiz do Agendador de Tarefas, executando `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command ". '<perfil>'; <comando>"`), mas que nenhum script em `scheduled-tasks/` referencia mais; elas podem ser removidas do Agendador de Tarefas ali (exige privilégios de administrador)

Para instalação e comandos de desenvolvimento, veja [`ui/README.md`](ui/README.md).

## 5. Segurança e privilégios

O ShellForge é uma ferramenta de automação para usuários avançados. Vários recursos executam com os privilégios da sua conta Windows:

- `as-admin`, `hidden` e passos `shell` do action-runner podem executar comandos arbitrários.
- Passos `writeFile` podem criar ou sobrescrever arquivos em qualquer local onde sua conta tenha permissão de escrita.
- Passos `readFile` podem ler qualquer arquivo que sua conta consiga ler e colocar o conteúdo no contexto da ação.
- Passos `copyPath` e `deletePath` podem substituir ou apagar arquivos e pastas em que sua conta pode gravar. `deletePath` recusa raízes de unidade, sua pasta pessoal (e as pastas acima dela) e as principais pastas de sistema do Windows, mas qualquer coisa dentro delas pode ser apagada.
- Expressões `transform` rodam em um contexto `vm` do Node.js sem acesso a `process`, arquivos ou rede, mas `vm` não é uma barreira de segurança: use apenas expressões em que você confia.
- Ações personalizadas expostas na CLI via aliases no `$PROFILE` rodam da mesma forma que invocar o `action-runner` manualmente.
- Perfis de navegador em `.shellforge-browser-profiles/` podem armazenar cookies e dados de sessão.

Ative apenas comandos e carregue configs de ações em que você confia. Revise arquivos de config compartilhados antes de executá-los em máquinas com dados sensíveis.

Veja também [`commands/README.md`](commands/README.md).

## Licença

Este projeto está licenciado sob a Elastic License 2.0 (ELv2) - veja o arquivo [LICENSE](LICENSE) para mais detalhes.

# Other versions

[Readme em Inglês (EN)](README.md)
