/**
 * Textos do comando `pnpm modulo` e dos guias INSTALAR que ele gera, em português (o texto de origem), inglês e espanhol.
 * Todas as chaves começam por "cli.". O comando registra os três dicionários ao carregar este arquivo: quem precisa de `t`
 * importa `t` daqui (e não de "../../i18n"), e assim os textos estão sempre no ar, também nos testes.
 *
 * Regras (as mesmas de docs/modulos/IDIOMAS.md):
 * - Cada chave é uma frase completa com {valores}. Nunca se juntam pedaços traduzidos.
 * - Os símbolos ✓ ✗ ! das linhas ficam no código, e comandos de terminal e caminhos de arquivo não se traduzem.
 * - Os três idiomas têm as mesmas chaves e os mesmos {valores}. Nenhum travessão em texto algum.
 * - Chaves "cli.doc.*" são os textos dos guias INSTALAR (docs.ts). As demais são o que o comando imprime.
 */
import { definirIdioma, idiomaAtual, registrarMensagens, t, type Idioma, type Mensagens } from "../../i18n"

export { t }

export const pt = {
  // Manifesto do módulo (arquivos.ts)
  "cli.manifesto.invalido": "O manifesto modulos/{id}.json não é um JSON válido.",
  "cli.manifesto.incompleto": "O manifesto modulos/{id}.json está incompleto (precisa de id igual ao nome do arquivo, nome e versao).",
  "cli.manifesto.versao": 'A versao "{versao}" de {id} precisa ter o formato 1.2.3.',
  "cli.manifesto.nucleoMinimo": 'A versão mínima do núcleo "{versao}" de {id} precisa ter o formato 1.2.3.',
  "cli.manifesto.dependeVersoes": 'O campo dependeVersoes do manifesto de {id} precisa ser uma lista de módulo e versão mínima, como "pesquisa": "1.10.0".',
  "cli.manifesto.dependeVersoesSemDepende": 'O manifesto de {id} pede uma versão mínima do módulo "{dep}" em dependeVersoes, mas "{dep}" não está em depende. Ponha "{dep}" em depende ou tire essa linha.',
  "cli.manifesto.dependeVersoesVersao": 'A versão mínima "{versao}" do módulo "{dep}" em dependeVersoes de {id} precisa ter o formato 1.2.3.',

  // Zip (zip.ts)
  "cli.zip.naoEhZip": "Este arquivo não parece um .zip (ou está corrompido).",
  "cli.zip.indice": "O índice do .zip está corrompido.",
  "cli.zip.arquivoCorrompido": "O arquivo {nome} está corrompido dentro do .zip.",
  "cli.zip.compressao": "O arquivo {nome} usa um método de compressão que este instalador não conhece.",
  "cli.zip.crc": "O arquivo {nome} não confere com o CRC do .zip (download incompleto?).",

  // Conferência de um módulo instalado (instalar.ts, conferirModulo)
  "cli.conferir.manifesto": "manifesto modulos/{id}.json ({nome} {versao})",
  "cli.conferir.dependeOk": 'depende de "{dep}", que está instalado',
  "cli.conferir.dependeFalta": 'depende de "{dep}", que NÃO está instalado. Instale "{dep}" primeiro.',
  "cli.conferir.nucleoAntigo": "precisa do núcleo {minimo} ou mais novo, e este projeto tem o {nucleo}. Instale o pacote base novo.",
  "cli.conferir.nucleoOk": "núcleo {minimo} ou mais novo, como o módulo exige",
  "cli.conferir.dependeVersaoAntiga": 'precisa do módulo "{dep}" na versão {minimo} ou mais nova, mas ele está na versão {instalada}. Instale primeiro o zip novo do módulo "{dep}".',
  "cli.conferir.dependeVersaoOk": 'módulo "{dep}" na versão {minimo} ou mais nova, como o módulo exige',
  "cli.conferir.semLista": "falta modulos/arquivos/{id}.json (a lista de arquivos do módulo). Descompacte o zip do módulo de novo na raiz do projeto.",
  "cli.conferir.arquivosNoLugar": "{n} arquivos no lugar",
  "cli.conferir.arquivosFaltando": "{n} arquivo(s) faltando: {lista}",
  "cli.conferir.arquivosEditados": "{n} arquivo(s) foram editados depois da instalação: {lista}",
  "cli.conferir.servidorOk": "servidor: index.ts do módulo presente",
  "cli.conferir.servidorFalta": "servidor: falta apps/server/src/modulos/{id}/index.ts",
  "cli.conferir.bancoSemMigracao": "banco: nenhuma migração em apps/server/src/modulos/{id}/migracoes",
  "cli.conferir.bancoSequencia": "banco: as migrações precisam ser numeradas em sequência (0001_, 0002_...): {lista}",
  "cli.conferir.bancoOk": "banco: {n} migração(ões) ({lista}), aplicadas sozinhas quando o servidor ligar",
  "cli.conferir.telaOk": "tela: index.tsx do módulo presente",
  "cli.conferir.telaFalta": "tela: falta apps/web/src/modulos/{id}/index.tsx",

  // Instalar (instalar.ts e index.ts)
  "cli.instalar.caminhosPerigosos": "O zip tem caminhos perigosos ({caminho}). Não instalei nada.",
  "cli.instalar.ehBase": "Este é o pacote BASE do Clonador, não um módulo. Descompacte-o numa pasta nova e siga o INSTALAR.md que vem dentro.",
  "cli.instalar.semModulo": "Este zip não traz nenhum módulo (falta modulos/<id>.json). Confira se é o arquivo certo.",
  "cli.instalar.precisaDe": 'O módulo "{id}" precisa do módulo "{dep}", que não está instalado. Instale "{dep}" primeiro.',
  "cli.instalar.versaoMaisNova": 'Já existe o módulo "{id}" na versão {instalada}, mais nova que a do zip ({zip}). Não instalei nada.',
  "cli.instalar.nucleoAntigo": 'O módulo "{id}" precisa do núcleo {minimo} ou mais novo, e este projeto tem o {nucleo}. Instale o pacote base novo antes. Não instalei nada.',
  "cli.instalar.dependeVersaoAntiga": 'O módulo "{id}" precisa do módulo "{dep}" na versão {minimo} ou mais nova, mas ele está na versão {instalada}. Instale primeiro o zip do módulo "{dep}" na versão {minimo} ou mais nova. Não instalei nada.',
  "cli.instalar.zipSemLista": 'O zip do módulo "{id}" não traz modulos/arquivos/{id}.json. Baixe o zip de novo.',
  "cli.instalar.foraDoModulo": "O zip tenta mexer em {caminho}, que não é deste módulo. Não instalei nada.",
  "cli.instalar.faltaNoZip": "A lista do módulo cita {caminho}, mas o arquivo não está no zip. Baixe o zip de novo.",
  "cli.instalar.naoConfere": "{caminho} não confere com a lista do módulo (zip adulterado ou incompleto).",
  "cli.instalar.alheio": "O zip traz {caminho}, que não está na lista de nenhum módulo. Não instalei nada.",
  "cli.instalar.conflitos":
    "Estes arquivos já existem e são diferentes do zip (alguém os editou):\n{lista}\nNão instalei nada. Para trocar mesmo assim, guardando uma cópia dos seus arquivos em .clonador-backup, rode de novo com --sobrescrever.",
  "cli.instalar.diga": "Diga o caminho do zip: pnpm modulo instalar caminho/do/modulo.zip",
  "cli.instalar.resumo": "{gravados} arquivo(s) gravado(s), {iguais} já estavam iguais.",
  "cli.instalar.resumoComApagados": "{gravados} arquivo(s) gravado(s), {iguais} já estavam iguais, {apagados} antigo(s) removido(s).",
  "cli.instalar.backup": "Os arquivos que você tinha editado estão guardados em {pasta}.",
  "cli.instalar.mantidos": "Ficaram no lugar (você os editou, e a versão nova não os usa mais): {lista}",
  "cli.instalar.proximoPasso": "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas.",
  "cli.instalar.terminouComErro": "A instalação terminou com itens ✗. Leia as linhas acima.",

  // Remover (instalar.ts e index.ts)
  "cli.remover.naoInstalado": 'O módulo "{id}" não está instalado.',
  "cli.remover.dependentes_one": 'Não dá para remover "{id}": o módulo {lista} depende dele. Remova esse primeiro.',
  "cli.remover.dependentes_other": 'Não dá para remover "{id}": os módulos {lista} dependem dele. Remova esses primeiro.',
  "cli.remover.semLista": "Falta modulos/arquivos/{id}.json: sem a lista de arquivos não sei o que é do módulo. Nada foi removido.",
  "cli.remover.diga": "Diga qual módulo: pnpm modulo remover <id>",
  "cli.remover.apagados": "{n} arquivo(s) removido(s).",
  "cli.remover.mantidos": "Ficaram porque foram editados: {lista}",
  "cli.remover.dadosNoBanco": "Os dados do módulo continuam no banco. Reinicie o servidor.",

  // Empacotar (empacotar.ts e index.ts)
  "cli.empacotar.diga": "Diga o que empacotar: pnpm modulo empacotar <id|base>",
  "cli.empacotar.resumo": "{n} arquivo(s), {kb} KB",
  "cli.empacotar.resumoBase": "{n} arquivo(s), {kb} KB, módulos: {modulos}",
  "cli.empacotar.semPasta": 'O módulo "{id}" não tem a pasta apps/server/src/modulos/{id}/. Nada para empacotar.',
  "cli.empacotar.naoInstalado": 'O módulo "{id}" não está instalado nesta pasta.',
  "cli.empacotar.dependeFora": 'O módulo "{id}" depende de "{dep}", que não está no pacote. Inclua "{dep}" também.',

  // Módulo novo (novo.ts e index.ts)
  "cli.novo.uso": 'Use: pnpm modulo novo <id> "<Nome>" [--depende pesquisa]',
  "cli.novo.criado": 'Módulo "{id}" criado:\n{lista}\n\nReinicie o servidor e a tela: o {nome} já aparece no menu. Siga docs/modulos/{id}/README.md.',
  "cli.novo.idInvalido": 'O id "{id}" precisa ter só letras minúsculas, números e hífen, e começar com letra (por exemplo: funil).',
  "cli.novo.idReservado": 'O id "arquivos" é reservado.',
  "cli.novo.jaExiste": 'O módulo "{id}" já existe.',
  "cli.novo.dependenciaAusente": 'O módulo "{id}" não pode depender de "{dep}": ele não está instalado.',

  // Listar e verificar (index.ts)
  "cli.nenhumModulo": "Nenhum módulo instalado.",
  "cli.modulo.titulo": "Módulo {id}",
  "cli.listar.linha": "{nome} {versao} ({id})",
  "cli.listar.linhaPrecisa": "{nome} {versao} ({id})  precisa de: {lista}",
  "cli.listar.linhaEditados": "{nome} {versao} ({id})  [{n} arquivo(s) editado(s)]",
  "cli.listar.linhaPrecisaEditados": "{nome} {versao} ({id})  precisa de: {lista}  [{n} arquivo(s) editado(s)]",
  "cli.verificar.servidor": "Servidor {url}",
  "cli.verificar.servidorMudo": "não respondeu em /api/modulos. Ele está ligado?",
  "cli.verificar.carregado": "{id} {versao} carregado",
  "cli.verificar.versaoDiferente": "{id}: o servidor roda a versão {servidor}, mas o disco tem a {disco}. Reinicie o servidor.",
  "cli.verificar.naoCarregou": "{id}: o servidor ainda não carregou este módulo. Reinicie o servidor.",
  "cli.verificar.tudoCerto": "Tudo certo.",
  "cli.verificar.haProblemas": "Há itens com ✗. Corrija e rode a verificação de novo.",

  // Ajuda, idioma e erros gerais (index.ts)
  "cli.ajuda.titulo": "Módulos do Clonador",
  "cli.ajuda.listar": "Módulos instalados e se estão íntegros",
  "cli.ajuda.verificar": "Confere arquivos, dependências e banco (todos, se não disser o id)",
  "cli.ajuda.instalar": "Instala ou atualiza um módulo a partir do zip",
  "cli.ajuda.remover": "Tira um módulo (os dados dele continuam no banco)",
  "cli.ajuda.empacotar": "Gera o zip de um módulo, ou o pacote base",
  "cli.ajuda.novo": "Cria o esqueleto de um módulo novo",
  "cli.ajuda.opcaoRaiz": "Opção geral: --raiz <pasta>  (usa outra pasta de projeto; serve para testes)",
  "cli.ajuda.opcaoIdioma": "Opção geral: --idioma <pt|en|es>  (idioma do comando; a variável CLONADOR_IDIOMA também vale)",
  "cli.comandoDesconhecido": 'Não conheço o comando "{comando}".',
  "cli.arquivoNaoEncontrado": "Não encontrei o arquivo: {caminho}",
  "cli.idioma.invalido": 'Não conheço o idioma "{valor}". Use pt, en ou es.',

  // Guias INSTALAR: partes comuns ao módulo e ao pacote base
  "cli.doc.outrosIdiomas": "Este guia também existe em outros idiomas: {a} e {b}.",
  "cli.doc.idiomaDoComando":
    "O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.",
  "cli.doc.tabelaErro": "| O que aparece | O que fazer |",

  // Guia INSTALAR de um módulo
  "cli.doc.modulo.titulo": "Instalar o módulo {nome} (versão {versao})",
  "cli.doc.modulo.antes": "Antes de começar",
  "cli.doc.modulo.baseInstalada": "O Clonador base já está instalado e abre no navegador em http://localhost:5310.",
  "cli.doc.modulo.precisaDe": "Este módulo precisa de: {precisa}. Para ver o que já está instalado, rode `pnpm modulo listar`.",
  "cli.doc.modulo.precisaDoNucleo": "Este módulo precisa do núcleo **{versao}** ou mais novo (a versão que está em `package.json`).",
  "cli.doc.modulo.precisaDeVersao": "O módulo **{nome}** precisa estar na versão **{versao}** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.",
  "cli.doc.modulo.naoPrecisa": "Este módulo não precisa de outros módulos. Para ver o que já está instalado, rode `pnpm modulo listar`.",
  "cli.doc.modulo.chaves": "Chaves que ele usa: {chaves}. Você cola cada uma em Configurações, dentro do app.",
  "cli.doc.modulo.arquivoRecebido": "O arquivo que você recebeu se chama `{zip}`. Guarde-o fora da pasta do projeto.",
  "cli.doc.modulo.caminhoAuto": "Instalar, caminho automático (recomendado)",
  "cli.doc.modulo.auto1": "Abra o terminal na pasta do projeto (a pasta que tem o `package.json`).",
  "cli.doc.modulo.auto2": "Rode (troque o caminho pelo lugar onde você guardou o zip):",
  "cli.doc.modulo.auto3":
    'O comando confere o zip, copia os arquivos para os lugares certos e termina com a lista de verificação. Todas as linhas devem começar com ✓. Quando tudo dá certo, a última linha é: "{proximoPasso}"',
  "cli.doc.modulo.auto4":
    "Reinicie o servidor: no terminal onde o app roda, aperte `Ctrl+C` e rode `pnpm dev:all` de novo. As tabelas novas do banco nascem sozinhas nessa partida.",
  "cli.doc.modulo.caminhoManual": "Instalar, caminho manual (sem o comando)",
  "cli.doc.modulo.manualIntro":
    "O zip tem a mesma estrutura de pastas do projeto: cada arquivo já está no caminho final. Basta descompactar por cima da pasta do projeto, mesclando as pastas.",
  "cli.doc.modulo.manualMac": "Mac ou Linux, na pasta do projeto:",
  "cli.doc.modulo.manualWindows": "Windows (PowerShell), na pasta do projeto:",
  "cli.doc.modulo.manualReiniciar": "Reinicie o servidor (`Ctrl+C` e `pnpm dev:all`).",
  "cli.doc.modulo.manualVerificar": "Rode a verificação:",
  "cli.doc.modulo.manualNucleo":
    "Nenhum arquivo do núcleo do Clonador é editado. O módulo só acrescenta arquivos novos e se encaixa sozinho: o servidor descobre a pasta do módulo ao ligar, e a tela descobre o `index.tsx` dele ao carregar.",
  "cli.doc.modulo.confirmar": "Como confirmar que funcionou",
  "cli.doc.modulo.confirmaTerminal": 'No terminal, `pnpm modulo verificar {id}` termina com "{sucesso}".',
  "cli.doc.modulo.confirmaServidor": "Com o servidor ligado, `pnpm modulo verificar {id} --servidor http://127.0.0.1:3310` confirma que o servidor já carregou o módulo.",
  "cli.doc.modulo.confirmaMenu": "No navegador, o menu lateral passa a mostrar: {telas}.",
  "cli.doc.modulo.confirmaEncaixes": 'Ele preenche estes encaixes da tela: {encaixes}. Onde antes havia um aviso de "módulo não instalado", agora aparece o recurso.',
  "cli.doc.modulo.banco": "O que muda no banco de dados",
  "cli.doc.modulo.bancoMigracoes":
    "O servidor aplica sozinho, na ordem, estas migrações (cada uma só uma vez): {migracoes}. Elas só criam tabelas novas do módulo. Os dados que você já tem não são apagados.",
  "cli.doc.modulo.bancoNada": "Este módulo não cria tabelas.",
  "cli.doc.modulo.arquivos": "Onde cada arquivo vai",
  "cli.doc.modulo.arquivosIntro": "Cada arquivo vem no caminho do destino: o zip e a pasta do projeto têm a mesma estrutura. Abaixo, para que serve cada pasta.",
  "cli.doc.modulo.arquivosTotal": "Total: {n} arquivos.",
  "cli.doc.modulo.erro": "Se algo der errado",
  "cli.doc.modulo.erroPrecisa": '| `O módulo "{id}" precisa do módulo ...` | Instale o módulo que a mensagem pede e rode de novo. |',
  "cli.doc.modulo.erroConflito":
    "| `Estes arquivos já existem e são diferentes do zip` | Alguém editou arquivos do módulo. Rode de novo com `--sobrescrever`: o instalador guarda uma cópia dos seus arquivos em `.clonador-backup`. |",
  "cli.doc.modulo.erroFaltando":
    '| `pnpm modulo verificar {id}` mostra ✗ em "arquivo(s) faltando" | Rode o instalador de novo com o mesmo zip. Ele só recoloca o que falta. |',
  "cli.doc.modulo.erroMenu": "| O menu não mostra o módulo | Reinicie o servidor e recarregue a página (Cmd+Shift+R). |",
  "cli.doc.modulo.remover": "Remover",
  "cli.doc.modulo.removerTexto":
    "O comando apaga só os arquivos que ainda estão como foram instalados. Os dados do módulo continuam no banco, então instalar de novo traz tudo de volta.",

  // Guia INSTALAR do pacote base
  "cli.doc.base.titulo": "Instalar o Clonador (versão {versao})",
  "cli.doc.base.intro":
    "Este pacote traz o app completo com {lista}. Outros módulos chegam em zips separados e se instalam por cima, sem mexer no que já existe.",
  "cli.doc.base.requisitos": "O que você precisa ter",
  "cli.doc.base.reqCabecalho": "| Item | Versão | Como conferir |",
  "cli.doc.base.reqNode": "| Node.js | 22 ou mais novo | `node -v` |",
  "cli.doc.base.reqPnpm": "| pnpm | 11 | `pnpm -v` (se faltar: `corepack enable`) |",
  "cli.doc.base.reqDocker": "| Docker | qualquer versão atual | `docker -v` |",
  "cli.doc.base.reqDockerNota":
    "O Docker serve só para rodar o banco de dados (Postgres 17) numa caixa isolada. Se você já tem um Postgres 17, pode usá-lo: pule o passo 4 e aponte `DATABASE_URL` no `.env` para ele.",
  "cli.doc.base.passos": "Instalar, passo a passo",
  "cli.doc.base.passosIntro": "Cada passo tem o comando exato e o resultado esperado.",
  "cli.doc.base.p1": "Descompacte o zip numa pasta só dele. Evite pastas dentro do iCloud, Dropbox ou OneDrive.",
  "cli.doc.base.p2": "Crie o arquivo de configuração. Não precisa preencher nada nele: as chaves dos serviços entram depois, dentro do app.",
  "cli.doc.base.p3": "Instale as peças que o app usa. Resultado esperado: termina sem erro em 1 a 3 minutos.",
  "cli.doc.base.p4": "Ligue o banco de dados. Resultado esperado: `docker ps` mostra `clonador-postgres` com a porta `127.0.0.1:5433`.",
  "cli.doc.base.p5":
    "Ligue o app. As tabelas do banco nascem sozinhas nesta partida. Resultado esperado: o terminal mostra `[módulos] instalados: ...` e `Clonador: API em http://127.0.0.1:3310/api`.",
  "cli.doc.base.p6": "Abra http://localhost:5310 no navegador. A tela inicial é **Novo pedido**.",
  "cli.doc.base.p7": "Cole as suas chaves em **Configurações**.",
  "cli.doc.base.p7Chaves": "Cole as suas chaves em **Configurações** (os módulos deste pacote usam: {chaves}).",
  "cli.doc.base.p8": "Confira a instalação:",
  "cli.doc.base.p8Resultado": 'Todas as linhas devem começar com ✓, e o comando termina com "{sucesso}".',
  "cli.doc.base.outroModulo": "Instalar outro módulo depois",
  "cli.doc.base.outroModuloTexto":
    "Cada módulo vem num zip com o próprio guia de instalação, em português, inglês e espanhol (`INSTALAR.md`, `INSTALL.md` e `INSTALAR.es.md`, na pasta `docs/modulos/<id>/`). O caminho curto é:",
  "cli.doc.base.outroModuloDepois":
    'Depois reinicie o servidor (`Ctrl+C` e `pnpm dev:all`). Quando tudo dá certo, a última linha do comando é: "{proximoPasso}"',
  "cli.doc.base.comandos": "Comandos úteis",
  "cli.doc.base.comandosCabecalho": "| Comando | Para que serve |",
  "cli.doc.base.cmdListar": "Mostra os módulos instalados e se estão íntegros.",
  "cli.doc.base.cmdVerificar": "Confere arquivos, dependências e banco de um módulo (ou de todos).",
  "cli.doc.base.cmdInstalar": "Instala ou atualiza um módulo a partir do zip.",
  "cli.doc.base.cmdRemover": "Remove um módulo. Os dados dele continuam no banco.",
  "cli.doc.base.cmdQualidade": "Checagens de qualidade do código.",
  "cli.doc.base.idioma": "Idioma do comando",
  "cli.doc.base.agente": "Quem usa Claude Code ou Codex",
  "cli.doc.base.agenteTexto":
    'Abra a pasta do projeto no agente e peça: "Siga o INSTALAR.md deste projeto, passo a passo, e me diga o resultado de cada passo." Todos os passos acima são comandos exatos, então o agente não precisa adivinhar nada.',
  "cli.doc.base.erro": "Se algo der errado",
  "cli.doc.base.erroPorta": "| `A porta 3310 já está em uso` | Outro programa usa a porta. Troque `PORT` no `.env` (e `API_URL` ao rodar a tela). |",
  "cli.doc.base.erroBanco": "| `ECONNREFUSED 127.0.0.1:5433` | O banco não está de pé. Rode `pnpm db:subir` e espere 5 segundos. |",
  "cli.doc.base.erroModulo": "| `Cannot find module` | Falta instalar as peças. Rode `pnpm install`. |",
  "cli.doc.base.erroTela":
    "| Tela abre mas nada carrega | O servidor não ligou. Olhe o terminal do `pnpm dev:all`: a primeira linha de erro diz o motivo. |",

  // O que cada pasta guarda (lista "Onde cada arquivo vai")
  "cli.doc.pasta.modulos": "O cartão de identidade do módulo: nome, versão e de quais módulos ele precisa.",
  "cli.doc.pasta.arquivos": "A lista de arquivos do módulo, com a impressão digital de cada um. O comando de verificação usa essa lista.",
  "cli.doc.pasta.docs": "Esta documentação, em português, inglês e espanhol.",
  "cli.doc.pasta.servidorRaiz": "Servidor: o ponto de entrada do módulo e o que ele faz sem tela.",
  "cli.doc.pasta.i18n": "Idiomas: os textos do módulo em português, inglês e espanhol.",
  "cli.doc.pasta.routes": "Servidor: os endereços da API, isto é, o que a tela pede ao servidor.",
  "cli.doc.pasta.jobs": "Servidor: tarefas que rodam em segundo plano, na fila.",
  "cli.doc.pasta.providers": "Servidor: conversa com serviços de fora (OpenRouter, Apify e parecidos).",
  "cli.doc.pasta.migracoes": "Banco de dados: cria as tabelas do módulo. Roda sozinho quando o servidor liga.",
  "cli.doc.pasta.scripts": "Servidor: comandos de apoio (importação, manutenção).",
  "cli.doc.pasta.servidorApoio": "Servidor: apoio interno do módulo.",
  "cli.doc.pasta.telaRaiz": "Tela: o ponto de entrada do módulo (rotas, menu e encaixes).",
  "cli.doc.pasta.pages": "Tela: as páginas inteiras do módulo.",
  "cli.doc.pasta.components": "Tela: peças de página usadas pelas telas do módulo.",
  "cli.doc.pasta.lib": "Tela: pedidos ao servidor, tipos e cálculos do módulo.",
  "cli.doc.pasta.data": "Tela: dados de exemplo do módulo.",
  "cli.doc.pasta.padrao": "Arquivos do módulo.",
}

export const en: Record<keyof typeof pt, string> = {
  // Module manifest (arquivos.ts)
  "cli.manifesto.invalido": "The manifest modulos/{id}.json is not valid JSON.",
  "cli.manifesto.incompleto": "The manifest modulos/{id}.json is incomplete (it needs id equal to the file name, nome and versao).",
  "cli.manifesto.versao": 'The versao "{versao}" of {id} must look like 1.2.3.',
  "cli.manifesto.nucleoMinimo": 'The minimum core version "{versao}" of {id} must look like 1.2.3.',
  "cli.manifesto.dependeVersoes": 'The dependeVersoes field of the manifest of {id} must be a list of module and minimum version, like "pesquisa": "1.10.0".',
  "cli.manifesto.dependeVersoesSemDepende": 'The manifest of {id} asks for a minimum version of the module "{dep}" in dependeVersoes, but "{dep}" is not in depende. Add "{dep}" to depende or remove that line.',
  "cli.manifesto.dependeVersoesVersao": 'The minimum version "{versao}" of the module "{dep}" in dependeVersoes of {id} must look like 1.2.3.',

  // Zip (zip.ts)
  "cli.zip.naoEhZip": "This file does not look like a .zip (or it is corrupted).",
  "cli.zip.indice": "The .zip index is corrupted.",
  "cli.zip.arquivoCorrompido": "The file {nome} is corrupted inside the .zip.",
  "cli.zip.compressao": "The file {nome} uses a compression method this installer does not support.",
  "cli.zip.crc": "The file {nome} does not match the .zip CRC (incomplete download?).",

  // Check of an installed module (instalar.ts, conferirModulo)
  "cli.conferir.manifesto": "manifest modulos/{id}.json ({nome} {versao})",
  "cli.conferir.dependeOk": 'depends on "{dep}", which is installed',
  "cli.conferir.dependeFalta": 'depends on "{dep}", which is NOT installed. Install "{dep}" first.',
  "cli.conferir.nucleoAntigo": "needs core {minimo} or newer, and this project has {nucleo}. Install the new base package.",
  "cli.conferir.nucleoOk": "core {minimo} or newer, as the module requires",
  "cli.conferir.dependeVersaoAntiga": 'needs the module "{dep}" in version {minimo} or newer, but it is in version {instalada}. Install the new zip of the module "{dep}" first.',
  "cli.conferir.dependeVersaoOk": 'module "{dep}" in version {minimo} or newer, as the module requires',
  "cli.conferir.semLista": "modulos/arquivos/{id}.json is missing (the module's file list). Unzip the module zip again at the project root.",
  "cli.conferir.arquivosNoLugar": "{n} files in place",
  "cli.conferir.arquivosFaltando": "{n} file(s) missing: {lista}",
  "cli.conferir.arquivosEditados": "{n} file(s) were edited after the installation: {lista}",
  "cli.conferir.servidorOk": "server: the module's index.ts is present",
  "cli.conferir.servidorFalta": "server: apps/server/src/modulos/{id}/index.ts is missing",
  "cli.conferir.bancoSemMigracao": "database: no migration in apps/server/src/modulos/{id}/migracoes",
  "cli.conferir.bancoSequencia": "database: migrations must be numbered in sequence (0001_, 0002_...): {lista}",
  "cli.conferir.bancoOk": "database: {n} migration(s) ({lista}), applied on their own when the server starts",
  "cli.conferir.telaOk": "screen: the module's index.tsx is present",
  "cli.conferir.telaFalta": "screen: apps/web/src/modulos/{id}/index.tsx is missing",

  // Install (instalar.ts and index.ts)
  "cli.instalar.caminhosPerigosos": "The zip has dangerous paths ({caminho}). Nothing was installed.",
  "cli.instalar.ehBase": "This is the Clonador BASE package, not a module. Unzip it into a new folder and follow the INSTALL.md inside.",
  "cli.instalar.semModulo": "This zip has no module (modulos/<id>.json is missing). Make sure it is the right file.",
  "cli.instalar.precisaDe": 'The module "{id}" needs the module "{dep}", which is not installed. Install "{dep}" first.',
  "cli.instalar.versaoMaisNova": 'The module "{id}" is already installed at version {instalada}, which is newer than the zip ({zip}). Nothing was installed.',
  "cli.instalar.nucleoAntigo": 'The module "{id}" needs core {minimo} or newer, and this project has {nucleo}. Install the new base package first. Nothing was installed.',
  "cli.instalar.dependeVersaoAntiga": 'The module "{id}" needs the module "{dep}" in version {minimo} or newer, but it is in version {instalada}. Install the zip of the module "{dep}" in version {minimo} or newer first. Nothing was installed.',
  "cli.instalar.zipSemLista": 'The zip for the module "{id}" does not include modulos/arquivos/{id}.json. Download the zip again.',
  "cli.instalar.foraDoModulo": "The zip tries to change {caminho}, which does not belong to this module. Nothing was installed.",
  "cli.instalar.faltaNoZip": "The module's file list mentions {caminho}, but the file is not in the zip. Download the zip again.",
  "cli.instalar.naoConfere": "{caminho} does not match the module's file list (tampered or incomplete zip).",
  "cli.instalar.alheio": "The zip has {caminho}, which is not on any module's file list. Nothing was installed.",
  "cli.instalar.conflitos":
    "These files already exist and differ from the zip (someone edited them):\n{lista}\nNothing was installed. To replace them anyway, run again with --sobrescrever (a copy of your files is kept in .clonador-backup).",
  "cli.instalar.diga": "Give the path of the zip: pnpm modulo instalar path/to/module.zip",
  "cli.instalar.resumo": "{gravados} file(s) written, {iguais} already up to date.",
  "cli.instalar.resumoComApagados": "{gravados} file(s) written, {iguais} already up to date, {apagados} old one(s) removed.",
  "cli.instalar.backup": "The files you had edited are saved in {pasta}.",
  "cli.instalar.mantidos": "Left in place (you edited them, and the new version no longer uses them): {lista}",
  "cli.instalar.proximoPasso": "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically.",
  "cli.instalar.terminouComErro": "The installation finished with ✗ items. Read the lines above.",

  // Remove (instalar.ts and index.ts)
  "cli.remover.naoInstalado": 'The module "{id}" is not installed.',
  "cli.remover.dependentes_one": 'Cannot remove "{id}": the module {lista} depends on it. Remove that one first.',
  "cli.remover.dependentes_other": 'Cannot remove "{id}": the modules {lista} depend on it. Remove those first.',
  "cli.remover.semLista": "modulos/arquivos/{id}.json is missing: without the file list, there is no way to know which files belong to the module. Nothing was removed.",
  "cli.remover.diga": "Specify the module: pnpm modulo remover <id>",
  "cli.remover.apagados": "{n} file(s) removed.",
  "cli.remover.mantidos": "Kept because they were edited: {lista}",
  "cli.remover.dadosNoBanco": "The module's data stays in the database. Restart the server.",

  // Pack (empacotar.ts and index.ts)
  "cli.empacotar.diga": "Specify what to pack: pnpm modulo empacotar <id|base>",
  "cli.empacotar.resumo": "{n} file(s), {kb} KB",
  "cli.empacotar.resumoBase": "{n} file(s), {kb} KB, modules: {modulos}",
  "cli.empacotar.semPasta": 'The module "{id}" has no apps/server/src/modulos/{id}/ folder. Nothing to pack.',
  "cli.empacotar.naoInstalado": 'The module "{id}" is not installed in this folder.',
  "cli.empacotar.dependeFora": 'The module "{id}" depends on "{dep}", which is not in the package. Include "{dep}" too.',

  // New module (novo.ts and index.ts)
  "cli.novo.uso": 'Usage: pnpm modulo novo <id> "<Name>" [--depende pesquisa]',
  "cli.novo.criado": 'Module "{id}" created:\n{lista}\n\nRestart the server and the web app: {nome} now shows up in the menu. Follow docs/modulos/{id}/README.md.',
  "cli.novo.idInvalido": 'The id "{id}" can only contain lowercase letters, numbers and hyphens, and must start with a letter (for example: funil).',
  "cli.novo.idReservado": 'The id "arquivos" is reserved.',
  "cli.novo.jaExiste": 'The module "{id}" already exists.',
  "cli.novo.dependenciaAusente": 'The module "{id}" cannot depend on "{dep}": it is not installed.',

  // List and check (index.ts)
  "cli.nenhumModulo": "No modules installed.",
  "cli.modulo.titulo": "Module {id}",
  "cli.listar.linha": "{nome} {versao} ({id})",
  "cli.listar.linhaPrecisa": "{nome} {versao} ({id})  needs: {lista}",
  "cli.listar.linhaEditados": "{nome} {versao} ({id})  [{n} file(s) edited]",
  "cli.listar.linhaPrecisaEditados": "{nome} {versao} ({id})  needs: {lista}  [{n} file(s) edited]",
  "cli.verificar.servidor": "Server {url}",
  "cli.verificar.servidorMudo": "did not respond at /api/modulos. Is it running?",
  "cli.verificar.carregado": "{id} {versao} loaded",
  "cli.verificar.versaoDiferente": "{id}: the server is running version {servidor}, but version {disco} is on disk. Restart the server.",
  "cli.verificar.naoCarregou": "{id}: the server has not loaded this module yet. Restart the server.",
  "cli.verificar.tudoCerto": "All good.",
  "cli.verificar.haProblemas": "Some items have ✗. Fix them and run the check again.",

  // Help, language and general errors (index.ts)
  "cli.ajuda.titulo": "Clonador modules",
  "cli.ajuda.listar": "Installed modules and whether they are intact",
  "cli.ajuda.verificar": "Checks files, dependencies and database (all modules if no id is given)",
  "cli.ajuda.instalar": "Installs or updates a module from the zip",
  "cli.ajuda.remover": "Removes a module (its data stays in the database)",
  "cli.ajuda.empacotar": "Builds a module's zip, or the base package",
  "cli.ajuda.novo": "Scaffolds a new module",
  "cli.ajuda.opcaoRaiz": "General option: --raiz <folder>  (uses another project folder; meant for tests)",
  "cli.ajuda.opcaoIdioma": "General option: --idioma <pt|en|es>  (command language; the CLONADOR_IDIOMA variable also works)",
  "cli.comandoDesconhecido": 'I do not know the command "{comando}".',
  "cli.arquivoNaoEncontrado": "File not found: {caminho}",
  "cli.idioma.invalido": 'I do not know the language "{valor}". Use pt, en or es.',

  // INSTALL guides: parts shared by the module and the base package
  "cli.doc.outrosIdiomas": "This guide is also available in other languages: {a} and {b}.",
  "cli.doc.idiomaDoComando":
    "The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.",
  "cli.doc.tabelaErro": "| What you see | What to do |",

  // INSTALL guide of a module
  "cli.doc.modulo.titulo": "Install the {nome} module (version {versao})",
  "cli.doc.modulo.antes": "Before you start",
  "cli.doc.modulo.baseInstalada": "The Clonador base package is already installed and opens in your browser at http://localhost:5310.",
  "cli.doc.modulo.precisaDe": "This module needs: {precisa}. To see what is already installed, run `pnpm modulo listar`.",
  "cli.doc.modulo.precisaDoNucleo": "This module needs core **{versao}** or newer (the version in `package.json`).",
  "cli.doc.modulo.precisaDeVersao": "The **{nome}** module must be in version **{versao}** or newer. If yours is older, install its new zip first.",
  "cli.doc.modulo.naoPrecisa": "This module does not need any other module. To see what is already installed, run `pnpm modulo listar`.",
  "cli.doc.modulo.chaves": "Keys it uses: {chaves}. Paste each one in Settings, inside the app.",
  "cli.doc.modulo.arquivoRecebido": "The file you received is called `{zip}`. Keep it outside the project folder.",
  "cli.doc.modulo.caminhoAuto": "Install automatically (recommended)",
  "cli.doc.modulo.auto1": "Open the terminal in the project folder (the folder with the `package.json`).",
  "cli.doc.modulo.auto2": "Run this (change the path to where you saved the zip):",
  "cli.doc.modulo.auto3":
    'The command checks the zip, copies the files to the right places and ends with a checklist. Every line must start with ✓. When everything works, the last line is: "{proximoPasso}"',
  "cli.doc.modulo.auto4":
    "Restart the server: in the terminal where the app runs, press `Ctrl+C` and run `pnpm dev:all` again. The new database tables are created automatically on startup.",
  "cli.doc.modulo.caminhoManual": "Install manually (without the command)",
  "cli.doc.modulo.manualIntro":
    "The zip has the same folder structure as the project: every file is already in its final location. Just unzip it over the project folder, merging the folders.",
  "cli.doc.modulo.manualMac": "Mac or Linux, in the project folder:",
  "cli.doc.modulo.manualWindows": "Windows (PowerShell), in the project folder:",
  "cli.doc.modulo.manualReiniciar": "Restart the server (`Ctrl+C` and `pnpm dev:all`).",
  "cli.doc.modulo.manualVerificar": "Run the check:",
  "cli.doc.modulo.manualNucleo":
    "No Clonador core file is edited. The module only adds new files and plugs itself in: the server finds the module folder on startup, and the web app finds its `index.tsx` when it loads.",
  "cli.doc.modulo.confirmar": "How to confirm it worked",
  "cli.doc.modulo.confirmaTerminal": 'In the terminal, `pnpm modulo verificar {id}` ends with "{sucesso}".',
  "cli.doc.modulo.confirmaServidor": "With the server running, `pnpm modulo verificar {id} --servidor http://127.0.0.1:3310` confirms that the server has already loaded the module.",
  "cli.doc.modulo.confirmaMenu": "In the browser, the side menu now shows: {telas}.",
  "cli.doc.modulo.confirmaEncaixes": 'It fills these slots in the app: {encaixes}. Where a "module not installed" notice used to appear, the feature now shows up.',
  "cli.doc.modulo.banco": "What changes in the database",
  "cli.doc.modulo.bancoMigracoes":
    "The server applies these migrations automatically, in order (each one only once): {migracoes}. They only create new tables for the module. Your existing data is not erased.",
  "cli.doc.modulo.bancoNada": "This module does not create tables.",
  "cli.doc.modulo.arquivos": "Where each file goes",
  "cli.doc.modulo.arquivosIntro": "Each file is already at its destination path: the zip and the project folder share the same structure. Below is what each folder is for.",
  "cli.doc.modulo.arquivosTotal": "Total: {n} files.",
  "cli.doc.modulo.erro": "If something goes wrong",
  "cli.doc.modulo.erroPrecisa": '| `The module "{id}" needs the module ...` | Install the module the message asks for and run again. |',
  "cli.doc.modulo.erroConflito":
    "| `These files already exist and differ from the zip` | Someone edited the module's files. Run again with `--sobrescrever`: the installer keeps a copy of your files in `.clonador-backup`. |",
  "cli.doc.modulo.erroFaltando":
    '| `pnpm modulo verificar {id}` shows ✗ on "file(s) missing" | Run the installer again with the same zip. It only restores what is missing. |',
  "cli.doc.modulo.erroMenu": "| The menu does not show the module | Restart the server and reload the page (Cmd+Shift+R). |",
  "cli.doc.modulo.remover": "Remove",
  "cli.doc.modulo.removerTexto":
    "The command only deletes files that are unchanged since installation. The module's data stays in the database, so installing again brings everything back.",

  // INSTALL guide of the base package
  "cli.doc.base.titulo": "Install Clonador (version {versao})",
  "cli.doc.base.intro":
    "This package contains the full app with {lista}. Other modules come as separate zips and install on top, without touching what is already there.",
  "cli.doc.base.requisitos": "What you need",
  "cli.doc.base.reqCabecalho": "| Item | Version | How to check |",
  "cli.doc.base.reqNode": "| Node.js | 22 or newer | `node -v` |",
  "cli.doc.base.reqPnpm": "| pnpm | 11 | `pnpm -v` (if missing: `corepack enable`) |",
  "cli.doc.base.reqDocker": "| Docker | any current version | `docker -v` |",
  "cli.doc.base.reqDockerNota":
    "Docker is only used to run the database (Postgres 17) in an isolated container. If you already have Postgres 17, you can use it: skip step 4 and point `DATABASE_URL` in the `.env` to it.",
  "cli.doc.base.passos": "Install, step by step",
  "cli.doc.base.passosIntro": "Each step has the exact command and the expected result.",
  "cli.doc.base.p1": "Unzip the file into a folder of its own. Avoid folders inside iCloud, Dropbox or OneDrive.",
  "cli.doc.base.p2": "Create the configuration file. You do not need to fill in anything: the service keys are added later, inside the app.",
  "cli.doc.base.p3": "Install the packages the app uses. Expected result: it finishes without errors in 1 to 3 minutes.",
  "cli.doc.base.p4": "Start the database. Expected result: `docker ps` shows `clonador-postgres` with port `127.0.0.1:5433`.",
  "cli.doc.base.p5":
    "Start the app. The database tables are created automatically on this first start. Expected result: the terminal shows `[módulos] instalados: ...` and `Clonador: API em http://127.0.0.1:3310/api` (the server prints these lines in Portuguese).",
  "cli.doc.base.p6": "Open http://localhost:5310 in the browser. The home screen is **New request**.",
  "cli.doc.base.p7": "Paste your keys in **Settings**.",
  "cli.doc.base.p7Chaves": "Paste your keys in **Settings** (the modules of this package use: {chaves}).",
  "cli.doc.base.p8": "Check the installation:",
  "cli.doc.base.p8Resultado": 'Every line must start with ✓, and the command ends with "{sucesso}".',
  "cli.doc.base.outroModulo": "Install another module later",
  "cli.doc.base.outroModuloTexto":
    "Each module comes in a zip with its own install guide, in Portuguese, English and Spanish (`INSTALAR.md`, `INSTALL.md` and `INSTALAR.es.md`, in the `docs/modulos/<id>/` folder). The quick way is:",
  "cli.doc.base.outroModuloDepois":
    'Then restart the server (`Ctrl+C` and `pnpm dev:all`). When everything works, the last line of the command is: "{proximoPasso}"',
  "cli.doc.base.comandos": "Useful commands",
  "cli.doc.base.comandosCabecalho": "| Command | What it does |",
  "cli.doc.base.cmdListar": "Shows the installed modules and whether they are intact.",
  "cli.doc.base.cmdVerificar": "Checks a module's files, dependencies and database (or all modules at once).",
  "cli.doc.base.cmdInstalar": "Installs or updates a module from the zip.",
  "cli.doc.base.cmdRemover": "Removes a module. Its data stays in the database.",
  "cli.doc.base.cmdQualidade": "Code quality checks.",
  "cli.doc.base.idioma": "Command language",
  "cli.doc.base.agente": "If you use Claude Code or Codex",
  "cli.doc.base.agenteTexto":
    'Open the project folder in the agent and ask: "Follow the INSTALL.md of this project, step by step, and tell me the result of each step." All the steps above are exact commands, so the agent does not need to guess anything.',
  "cli.doc.base.erro": "If something goes wrong",
  "cli.doc.base.erroPorta":
    "| `A porta 3310 já está em uso` (the server prints it in Portuguese) | Another program is using the port. Change `PORT` in the `.env` (and `API_URL` when you run the web app). |",
  "cli.doc.base.erroBanco": "| `ECONNREFUSED 127.0.0.1:5433` | The database is not running. Run `pnpm db:subir` and wait 5 seconds. |",
  "cli.doc.base.erroModulo": "| `Cannot find module` | The packages are not installed. Run `pnpm install`. |",
  "cli.doc.base.erroTela":
    "| The page opens but nothing loads | The server did not start. Check the `pnpm dev:all` terminal: the first error line shows why. |",

  // What each folder holds (list "Where each file goes")
  "cli.doc.pasta.modulos": "The module's ID card: name, version and which modules it needs.",
  "cli.doc.pasta.arquivos": "The module's file list, with each file's fingerprint. The check command uses this list.",
  "cli.doc.pasta.docs": "This documentation, in Portuguese, English and Spanish.",
  "cli.doc.pasta.servidorRaiz": "Server: the module's entry point and what it does behind the scenes.",
  "cli.doc.pasta.i18n": "Languages: the module's text in Portuguese, English and Spanish.",
  "cli.doc.pasta.routes": "Server: the API endpoints, that is, what the screens request from the server.",
  "cli.doc.pasta.jobs": "Server: background tasks that run from the queue.",
  "cli.doc.pasta.providers": "Server: talks to outside services (OpenRouter, Apify and the like).",
  "cli.doc.pasta.migracoes": "Database: creates the module's tables. It runs automatically when the server starts.",
  "cli.doc.pasta.scripts": "Server: support commands (import, maintenance).",
  "cli.doc.pasta.servidorApoio": "Server: the module's internal helpers.",
  "cli.doc.pasta.telaRaiz": "Screen: the module's entry point (routes, menu and slots).",
  "cli.doc.pasta.pages": "Screen: the module's full pages.",
  "cli.doc.pasta.components": "Screen: components used by the module's pages.",
  "cli.doc.pasta.lib": "Screen: the module's server requests, types and calculations.",
  "cli.doc.pasta.data": "Screen: the module's sample data.",
  "cli.doc.pasta.padrao": "Module files.",
}

export const es: Record<keyof typeof pt, string> = {
  // Manifiesto del módulo (arquivos.ts)
  "cli.manifesto.invalido": "El manifiesto modulos/{id}.json no es un JSON válido.",
  "cli.manifesto.incompleto": "El manifiesto modulos/{id}.json está incompleto (necesita id igual al nombre del archivo, nome y versao).",
  "cli.manifesto.versao": 'La versao "{versao}" de {id} debe tener el formato 1.2.3.',
  "cli.manifesto.nucleoMinimo": 'La versión mínima del núcleo "{versao}" de {id} debe tener el formato 1.2.3.',
  "cli.manifesto.dependeVersoes": 'El campo dependeVersoes del manifiesto de {id} debe ser una lista de módulo y versión mínima, como "pesquisa": "1.10.0".',
  "cli.manifesto.dependeVersoesSemDepende": 'El manifiesto de {id} pide una versión mínima del módulo "{dep}" en dependeVersoes, pero "{dep}" no está en depende. Pon "{dep}" en depende o quita esa línea.',
  "cli.manifesto.dependeVersoesVersao": 'La versión mínima "{versao}" del módulo "{dep}" en dependeVersoes de {id} debe tener el formato 1.2.3.',

  // Zip (zip.ts)
  "cli.zip.naoEhZip": "Este archivo no parece un .zip (o está dañado).",
  "cli.zip.indice": "El índice del .zip está dañado.",
  "cli.zip.arquivoCorrompido": "El archivo {nome} está dañado dentro del .zip.",
  "cli.zip.compressao": "El archivo {nome} usa un método de compresión que este instalador no conoce.",
  "cli.zip.crc": "El archivo {nome} no coincide con el CRC del .zip (¿descarga incompleta?).",

  // Revisión de un módulo instalado (instalar.ts, conferirModulo)
  "cli.conferir.manifesto": "manifiesto modulos/{id}.json ({nome} {versao})",
  "cli.conferir.dependeOk": 'depende de "{dep}", que está instalado',
  "cli.conferir.dependeFalta": 'depende de "{dep}", que NO está instalado. Instala "{dep}" primero.',
  "cli.conferir.nucleoAntigo": "necesita el núcleo {minimo} o más nuevo, y este proyecto tiene el {nucleo}. Instala el paquete base nuevo.",
  "cli.conferir.nucleoOk": "núcleo {minimo} o más nuevo, como exige el módulo",
  "cli.conferir.dependeVersaoAntiga": 'necesita el módulo "{dep}" en la versión {minimo} o más nueva, pero este está en la versión {instalada}. Instala primero el zip nuevo del módulo "{dep}".',
  "cli.conferir.dependeVersaoOk": 'módulo "{dep}" en la versión {minimo} o más nueva, como exige el módulo',
  "cli.conferir.semLista": "falta modulos/arquivos/{id}.json (la lista de archivos del módulo). Descomprime de nuevo el zip del módulo en la raíz del proyecto.",
  "cli.conferir.arquivosNoLugar": "{n} archivos en su lugar",
  "cli.conferir.arquivosFaltando": "{n} archivo(s) que faltan: {lista}",
  "cli.conferir.arquivosEditados": "{n} archivo(s) se editaron después de la instalación: {lista}",
  "cli.conferir.servidorOk": "servidor: el index.ts del módulo está presente",
  "cli.conferir.servidorFalta": "servidor: falta apps/server/src/modulos/{id}/index.ts",
  "cli.conferir.bancoSemMigracao": "base de datos: ninguna migración en apps/server/src/modulos/{id}/migracoes",
  "cli.conferir.bancoSequencia": "base de datos: las migraciones deben numerarse en secuencia (0001_, 0002_...): {lista}",
  "cli.conferir.bancoOk": "base de datos: {n} migración(es) ({lista}), que se aplican solas cuando el servidor arranca",
  "cli.conferir.telaOk": "pantalla: el index.tsx del módulo está presente",
  "cli.conferir.telaFalta": "pantalla: falta apps/web/src/modulos/{id}/index.tsx",

  // Instalar (instalar.ts e index.ts)
  "cli.instalar.caminhosPerigosos": "El zip tiene rutas peligrosas ({caminho}). No instalé nada.",
  "cli.instalar.ehBase": "Este es el paquete BASE de Clonador, no un módulo. Descomprímelo en una carpeta nueva y sigue el INSTALAR.es.md que viene dentro.",
  "cli.instalar.semModulo": "Este zip no trae ningún módulo (falta modulos/<id>.json). Comprueba que sea el archivo correcto.",
  "cli.instalar.precisaDe": 'El módulo "{id}" necesita el módulo "{dep}", que no está instalado. Instala "{dep}" primero.',
  "cli.instalar.versaoMaisNova": 'Ya existe el módulo "{id}" en la versión {instalada}, más nueva que la del zip ({zip}). No instalé nada.',
  "cli.instalar.nucleoAntigo": 'El módulo "{id}" necesita el núcleo {minimo} o más nuevo, y este proyecto tiene el {nucleo}. Instala el paquete base nuevo antes. No instalé nada.',
  "cli.instalar.dependeVersaoAntiga": 'El módulo "{id}" necesita el módulo "{dep}" en la versión {minimo} o más nueva, pero este está en la versión {instalada}. Instala primero el zip del módulo "{dep}" en la versión {minimo} o más nueva. No instalé nada.',
  "cli.instalar.zipSemLista": 'El zip del módulo "{id}" no trae modulos/arquivos/{id}.json. Descarga el zip de nuevo.',
  "cli.instalar.foraDoModulo": "El zip intenta modificar {caminho}, que no es de este módulo. No instalé nada.",
  "cli.instalar.faltaNoZip": "La lista del módulo menciona {caminho}, pero el archivo no está en el zip. Descarga el zip de nuevo.",
  "cli.instalar.naoConfere": "{caminho} no coincide con la lista del módulo (zip alterado o incompleto).",
  "cli.instalar.alheio": "El zip trae {caminho}, que no está en la lista de ningún módulo. No instalé nada.",
  "cli.instalar.conflitos":
    "Estos archivos ya existen y son distintos del zip (alguien los editó):\n{lista}\nNo instalé nada. Para reemplazarlos de todos modos, guardando una copia de tus archivos en .clonador-backup, ejecuta de nuevo con --sobrescrever.",
  "cli.instalar.diga": "Indica la ruta del zip: pnpm modulo instalar ruta/del/modulo.zip",
  "cli.instalar.resumo": "{gravados} archivo(s) escrito(s), {iguais} ya estaban iguales.",
  "cli.instalar.resumoComApagados": "{gravados} archivo(s) escrito(s), {iguais} ya estaban iguales, {apagados} antiguo(s) eliminado(s).",
  "cli.instalar.backup": "Los archivos que habías editado están guardados en {pasta}.",
  "cli.instalar.mantidos": "Se quedaron en su lugar (los editaste y la versión nueva ya no los usa): {lista}",
  "cli.instalar.proximoPasso": "Siguiente paso: reinicia el servidor (Ctrl+C y pnpm dev:all). Las tablas nuevas se crean solas.",
  "cli.instalar.terminouComErro": "La instalación terminó con elementos ✗. Lee las líneas de arriba.",

  // Quitar (instalar.ts e index.ts)
  "cli.remover.naoInstalado": 'El módulo "{id}" no está instalado.',
  "cli.remover.dependentes_one": 'No se puede quitar "{id}": el módulo {lista} depende de él. Quita ese primero.',
  "cli.remover.dependentes_other": 'No se puede quitar "{id}": los módulos {lista} dependen de él. Quita esos primero.',
  "cli.remover.semLista": "Falta modulos/arquivos/{id}.json: sin la lista de archivos no sé qué es del módulo. No se quitó nada.",
  "cli.remover.diga": "Indica qué módulo: pnpm modulo remover <id>",
  "cli.remover.apagados": "{n} archivo(s) eliminado(s).",
  "cli.remover.mantidos": "Se conservaron porque se editaron: {lista}",
  "cli.remover.dadosNoBanco": "Los datos del módulo siguen en la base de datos. Reinicia el servidor.",

  // Empaquetar (empacotar.ts e index.ts)
  "cli.empacotar.diga": "Indica qué empaquetar: pnpm modulo empacotar <id|base>",
  "cli.empacotar.resumo": "{n} archivo(s), {kb} KB",
  "cli.empacotar.resumoBase": "{n} archivo(s), {kb} KB, módulos: {modulos}",
  "cli.empacotar.semPasta": 'El módulo "{id}" no tiene la carpeta apps/server/src/modulos/{id}/. No hay nada que empaquetar.',
  "cli.empacotar.naoInstalado": 'El módulo "{id}" no está instalado en esta carpeta.',
  "cli.empacotar.dependeFora": 'El módulo "{id}" depende de "{dep}", que no está en el paquete. Incluye "{dep}" también.',

  // Módulo nuevo (novo.ts e index.ts)
  "cli.novo.uso": 'Uso: pnpm modulo novo <id> "<Nombre>" [--depende pesquisa]',
  "cli.novo.criado": 'Módulo "{id}" creado:\n{lista}\n\nReinicia el servidor y la pantalla: {nome} ya aparece en el menú. Sigue docs/modulos/{id}/README.md.',
  "cli.novo.idInvalido": 'El id "{id}" debe tener solo letras minúsculas, números y guiones, y empezar con una letra (por ejemplo: funil).',
  "cli.novo.idReservado": 'El id "arquivos" está reservado.',
  "cli.novo.jaExiste": 'El módulo "{id}" ya existe.',
  "cli.novo.dependenciaAusente": 'El módulo "{id}" no puede depender de "{dep}": no está instalado.',

  // Listar y verificar (index.ts)
  "cli.nenhumModulo": "Ningún módulo instalado.",
  "cli.modulo.titulo": "Módulo {id}",
  "cli.listar.linha": "{nome} {versao} ({id})",
  "cli.listar.linhaPrecisa": "{nome} {versao} ({id})  necesita: {lista}",
  "cli.listar.linhaEditados": "{nome} {versao} ({id})  [{n} archivo(s) editado(s)]",
  "cli.listar.linhaPrecisaEditados": "{nome} {versao} ({id})  necesita: {lista}  [{n} archivo(s) editado(s)]",
  "cli.verificar.servidor": "Servidor {url}",
  "cli.verificar.servidorMudo": "no respondió en /api/modulos. ¿Está encendido?",
  "cli.verificar.carregado": "{id} {versao} cargado",
  "cli.verificar.versaoDiferente": "{id}: el servidor ejecuta la versión {servidor}, pero el disco tiene la {disco}. Reinicia el servidor.",
  "cli.verificar.naoCarregou": "{id}: el servidor todavía no cargó este módulo. Reinicia el servidor.",
  "cli.verificar.tudoCerto": "Todo en orden.",
  "cli.verificar.haProblemas": "Hay elementos con ✗. Corrígelos y ejecuta la verificación de nuevo.",

  // Ayuda, idioma y errores generales (index.ts)
  "cli.ajuda.titulo": "Módulos de Clonador",
  "cli.ajuda.listar": "Módulos instalados y si están íntegros",
  "cli.ajuda.verificar": "Comprueba archivos, dependencias y base de datos (todos, si no indicas el id)",
  "cli.ajuda.instalar": "Instala o actualiza un módulo a partir del zip",
  "cli.ajuda.remover": "Quita un módulo (sus datos siguen en la base de datos)",
  "cli.ajuda.empacotar": "Genera el zip de un módulo, o el paquete base",
  "cli.ajuda.novo": "Crea el esqueleto de un módulo nuevo",
  "cli.ajuda.opcaoRaiz": "Opción general: --raiz <carpeta>  (usa otra carpeta de proyecto; sirve para pruebas)",
  "cli.ajuda.opcaoIdioma": "Opción general: --idioma <pt|en|es>  (idioma del comando; la variable CLONADOR_IDIOMA también sirve)",
  "cli.comandoDesconhecido": 'No conozco el comando "{comando}".',
  "cli.arquivoNaoEncontrado": "No encontré el archivo: {caminho}",
  "cli.idioma.invalido": 'No conozco el idioma "{valor}". Usa pt, en o es.',

  // Guías INSTALAR: partes comunes al módulo y al paquete base
  "cli.doc.outrosIdiomas": "Esta guía también existe en otros idiomas: {a} y {b}.",
  "cli.doc.idiomaDoComando":
    "El comando `pnpm modulo` habla el idioma de tu terminal (portugués, inglés o español). Para cambiarlo, usa `--idioma pt`, `--idioma en` o `--idioma es` (por ejemplo, `pnpm modulo listar --idioma en`), o define la variable `CLONADOR_IDIOMA`.",
  "cli.doc.tabelaErro": "| Lo que aparece | Qué hacer |",

  // Guía INSTALAR de un módulo
  "cli.doc.modulo.titulo": "Instalar el módulo {nome} (versión {versao})",
  "cli.doc.modulo.antes": "Antes de empezar",
  "cli.doc.modulo.baseInstalada": "El Clonador base ya está instalado y se abre en el navegador en http://localhost:5310.",
  "cli.doc.modulo.precisaDe": "Este módulo necesita: {precisa}. Para ver qué ya está instalado, ejecuta `pnpm modulo listar`.",
  "cli.doc.modulo.precisaDoNucleo": "Este módulo necesita el núcleo **{versao}** o más nuevo (la versión que está en `package.json`).",
  "cli.doc.modulo.precisaDeVersao": "El módulo **{nome}** debe estar en la versión **{versao}** o más nueva. Si el tuyo es más antiguo, instala primero su zip nuevo.",
  "cli.doc.modulo.naoPrecisa": "Este módulo no necesita ningún otro módulo. Para ver qué ya está instalado, ejecuta `pnpm modulo listar`.",
  "cli.doc.modulo.chaves": "Claves que usa: {chaves}. Pegas cada una en Configuración, dentro de la app.",
  "cli.doc.modulo.arquivoRecebido": "El archivo que recibiste se llama `{zip}`. Guárdalo fuera de la carpeta del proyecto.",
  "cli.doc.modulo.caminhoAuto": "Instalar, opción automática (recomendada)",
  "cli.doc.modulo.auto1": "Abre la terminal en la carpeta del proyecto (la carpeta que tiene el `package.json`).",
  "cli.doc.modulo.auto2": "Ejecuta esto (cambia la ruta por el lugar donde guardaste el zip):",
  "cli.doc.modulo.auto3":
    'El comando revisa el zip, copia los archivos a los lugares correctos y termina con la lista de verificación. Todas las líneas deben empezar con ✓. Cuando todo sale bien, la última línea es: "{proximoPasso}"',
  "cli.doc.modulo.auto4":
    "Reinicia el servidor: en la terminal donde se ejecuta la app, presiona `Ctrl+C` y ejecuta `pnpm dev:all` de nuevo. Las tablas nuevas de la base de datos se crean solas en ese arranque.",
  "cli.doc.modulo.caminhoManual": "Instalar, opción manual (sin el comando)",
  "cli.doc.modulo.manualIntro":
    "El zip tiene la misma estructura de carpetas que el proyecto: cada archivo ya está en su ruta final. Basta con descomprimirlo encima de la carpeta del proyecto, combinando las carpetas.",
  "cli.doc.modulo.manualMac": "Mac o Linux, en la carpeta del proyecto:",
  "cli.doc.modulo.manualWindows": "Windows (PowerShell), en la carpeta del proyecto:",
  "cli.doc.modulo.manualReiniciar": "Reinicia el servidor (`Ctrl+C` y `pnpm dev:all`).",
  "cli.doc.modulo.manualVerificar": "Ejecuta la verificación:",
  "cli.doc.modulo.manualNucleo":
    "No se edita ningún archivo del núcleo de Clonador. El módulo solo agrega archivos nuevos y se integra solo: el servidor descubre la carpeta del módulo al arrancar, y la pantalla descubre su `index.tsx` al cargar.",
  "cli.doc.modulo.confirmar": "Cómo confirmar que funcionó",
  "cli.doc.modulo.confirmaTerminal": 'En la terminal, `pnpm modulo verificar {id}` termina con "{sucesso}".',
  "cli.doc.modulo.confirmaServidor": "Con el servidor encendido, `pnpm modulo verificar {id} --servidor http://127.0.0.1:3310` confirma que el servidor ya cargó el módulo.",
  "cli.doc.modulo.confirmaMenu": "En el navegador, el menú lateral pasa a mostrar: {telas}.",
  "cli.doc.modulo.confirmaEncaixes": 'Llena estos espacios de la pantalla: {encaixes}. Donde antes había un aviso de "módulo no instalado", ahora aparece la función.',
  "cli.doc.modulo.banco": "Qué cambia en la base de datos",
  "cli.doc.modulo.bancoMigracoes":
    "El servidor aplica por su cuenta, en orden, estas migraciones (cada una solo una vez): {migracoes}. Solo crean tablas nuevas del módulo. Los datos que ya tienes no se borran.",
  "cli.doc.modulo.bancoNada": "Este módulo no crea tablas.",
  "cli.doc.modulo.arquivos": "Dónde va cada archivo",
  "cli.doc.modulo.arquivosIntro": "Cada archivo viene en su ruta de destino: el zip y la carpeta del proyecto tienen la misma estructura. A continuación, para qué sirve cada carpeta.",
  "cli.doc.modulo.arquivosTotal": "Total: {n} archivos.",
  "cli.doc.modulo.erro": "Si algo sale mal",
  "cli.doc.modulo.erroPrecisa": '| `El módulo "{id}" necesita el módulo ...` | Instala el módulo que pide el mensaje y ejecuta de nuevo. |',
  "cli.doc.modulo.erroConflito":
    "| `Estos archivos ya existen y son distintos del zip` | Alguien editó archivos del módulo. Ejecuta de nuevo con `--sobrescrever`: el instalador guarda una copia de tus archivos en `.clonador-backup`. |",
  "cli.doc.modulo.erroFaltando":
    '| `pnpm modulo verificar {id}` muestra ✗ en "archivo(s) que faltan" | Ejecuta el instalador de nuevo con el mismo zip. Solo vuelve a poner lo que falta. |',
  "cli.doc.modulo.erroMenu": "| El menú no muestra el módulo | Reinicia el servidor y recarga la página (Cmd+Shift+R). |",
  "cli.doc.modulo.remover": "Quitar",
  "cli.doc.modulo.removerTexto":
    "El comando borra solo los archivos que siguen como se instalaron. Los datos del módulo siguen en la base de datos, así que instalar de nuevo trae todo de vuelta.",

  // Guía INSTALAR del paquete base
  "cli.doc.base.titulo": "Instalar Clonador (versión {versao})",
  "cli.doc.base.intro":
    "Este paquete trae la app completa con {lista}. Otros módulos llegan en zips separados y se instalan encima, sin tocar lo que ya existe.",
  "cli.doc.base.requisitos": "Lo que necesitas tener",
  "cli.doc.base.reqCabecalho": "| Elemento | Versión | Cómo comprobar |",
  "cli.doc.base.reqNode": "| Node.js | 22 o superior | `node -v` |",
  "cli.doc.base.reqPnpm": "| pnpm | 11 | `pnpm -v` (si falta: `corepack enable`) |",
  "cli.doc.base.reqDocker": "| Docker | cualquier versión actual | `docker -v` |",
  "cli.doc.base.reqDockerNota":
    "Docker sirve solo para ejecutar la base de datos (Postgres 17) en un contenedor aislado. Si ya tienes un Postgres 17, puedes usarlo: salta el paso 4 y apunta `DATABASE_URL` en el `.env` hacia él.",
  "cli.doc.base.passos": "Instalar, paso a paso",
  "cli.doc.base.passosIntro": "Cada paso tiene el comando exacto y el resultado esperado.",
  "cli.doc.base.p1": "Descomprime el zip en una carpeta propia. Evita carpetas dentro de iCloud, Dropbox u OneDrive.",
  "cli.doc.base.p2": "Crea el archivo de configuración. No hace falta completar nada: las claves de los servicios se agregan después, dentro de la app.",
  "cli.doc.base.p3": "Instala las piezas que usa la app. Resultado esperado: termina sin errores en 1 a 3 minutos.",
  "cli.doc.base.p4": "Inicia la base de datos. Resultado esperado: `docker ps` muestra `clonador-postgres` con el puerto `127.0.0.1:5433`.",
  "cli.doc.base.p5":
    "Inicia la app. Las tablas de la base de datos se crean solas en este arranque. Resultado esperado: la terminal muestra `[módulos] instalados: ...` y `Clonador: API em http://127.0.0.1:3310/api` (el servidor escribe estas líneas en portugués).",
  "cli.doc.base.p6": "Abre http://localhost:5310 en el navegador. La pantalla inicial es **Nuevo pedido**.",
  "cli.doc.base.p7": "Pega tus claves en **Configuración**.",
  "cli.doc.base.p7Chaves": "Pega tus claves en **Configuración** (los módulos de este paquete usan: {chaves}).",
  "cli.doc.base.p8": "Comprueba la instalación:",
  "cli.doc.base.p8Resultado": 'Todas las líneas deben empezar con ✓, y el comando termina con "{sucesso}".',
  "cli.doc.base.outroModulo": "Instalar otro módulo después",
  "cli.doc.base.outroModuloTexto":
    "Cada módulo viene en un zip con su propia guía de instalación, en portugués, inglés y español (`INSTALAR.md`, `INSTALL.md` y `INSTALAR.es.md`, en la carpeta `docs/modulos/<id>/`). La forma rápida es:",
  "cli.doc.base.outroModuloDepois":
    'Después reinicia el servidor (`Ctrl+C` y `pnpm dev:all`). Cuando todo sale bien, la última línea del comando es: "{proximoPasso}"',
  "cli.doc.base.comandos": "Comandos útiles",
  "cli.doc.base.comandosCabecalho": "| Comando | Para qué sirve |",
  "cli.doc.base.cmdListar": "Muestra los módulos instalados y si están íntegros.",
  "cli.doc.base.cmdVerificar": "Comprueba archivos, dependencias y base de datos de un módulo (o de todos).",
  "cli.doc.base.cmdInstalar": "Instala o actualiza un módulo a partir del zip.",
  "cli.doc.base.cmdRemover": "Quita un módulo. Sus datos siguen en la base de datos.",
  "cli.doc.base.cmdQualidade": "Comprobaciones de calidad del código.",
  "cli.doc.base.idioma": "Idioma del comando",
  "cli.doc.base.agente": "Si usas Claude Code o Codex",
  "cli.doc.base.agenteTexto":
    'Abre la carpeta del proyecto en el agente y pide: "Sigue el INSTALAR.es.md de este proyecto, paso a paso, y dime el resultado de cada paso." Todos los pasos de arriba son comandos exactos, así que el agente no necesita adivinar nada.',
  "cli.doc.base.erro": "Si algo sale mal",
  "cli.doc.base.erroPorta":
    "| `A porta 3310 já está em uso` (el servidor lo escribe en portugués) | Otro programa usa el puerto. Cambia `PORT` en el `.env` (y `API_URL` al ejecutar la pantalla). |",
  "cli.doc.base.erroBanco": "| `ECONNREFUSED 127.0.0.1:5433` | La base de datos no está en marcha. Ejecuta `pnpm db:subir` y espera 5 segundos. |",
  "cli.doc.base.erroModulo": "| `Cannot find module` | Las piezas no están instaladas. Ejecuta `pnpm install`. |",
  "cli.doc.base.erroTela":
    "| La pantalla se abre pero no carga nada | El servidor no arrancó. Mira la terminal del `pnpm dev:all`: la primera línea de error dice el motivo. |",

  // Lo que guarda cada carpeta (lista "Dónde va cada archivo")
  "cli.doc.pasta.modulos": "La tarjeta de identidad del módulo: nombre, versión y de qué módulos depende.",
  "cli.doc.pasta.arquivos": "La lista de archivos del módulo, con la huella digital de cada uno. El comando de verificación usa esta lista.",
  "cli.doc.pasta.docs": "Esta documentación, en portugués, inglés y español.",
  "cli.doc.pasta.servidorRaiz": "Servidor: el punto de entrada del módulo y lo que hace sin pantalla.",
  "cli.doc.pasta.i18n": "Idiomas: los textos del módulo en portugués, inglés y español.",
  "cli.doc.pasta.routes": "Servidor: las direcciones de la API, es decir, lo que la pantalla le pide al servidor.",
  "cli.doc.pasta.jobs": "Servidor: tareas que se ejecutan en segundo plano, en la cola.",
  "cli.doc.pasta.providers": "Servidor: habla con servicios externos (OpenRouter, Apify y similares).",
  "cli.doc.pasta.migracoes": "Base de datos: crea las tablas del módulo. Se ejecuta automáticamente cuando el servidor arranca.",
  "cli.doc.pasta.scripts": "Servidor: comandos de apoyo (importación, mantenimiento).",
  "cli.doc.pasta.servidorApoio": "Servidor: apoyo interno del módulo.",
  "cli.doc.pasta.telaRaiz": "Pantalla: el punto de entrada del módulo (rutas, menú y espacios).",
  "cli.doc.pasta.pages": "Pantalla: las páginas completas del módulo.",
  "cli.doc.pasta.components": "Pantalla: piezas de página usadas por las pantallas del módulo.",
  "cli.doc.pasta.lib": "Pantalla: pedidos al servidor, tipos y cálculos del módulo.",
  "cli.doc.pasta.data": "Pantalla: datos de ejemplo del módulo.",
  "cli.doc.pasta.padrao": "Archivos del módulo.",
}

export const mensagens: Mensagens = { pt, en, es }

registrarMensagens(mensagens)

/** Roda `fn` com o app falando `idioma` e devolve o idioma anterior ao terminar. Serve para escrever os três guias INSTALAR de uma vez. */
export function noIdioma<T>(idioma: Idioma, fn: () => T): T {
  const antes = idiomaAtual()
  definirIdioma(idioma)
  try {
    return fn()
  } finally {
    definirIdioma(antes)
  }
}
