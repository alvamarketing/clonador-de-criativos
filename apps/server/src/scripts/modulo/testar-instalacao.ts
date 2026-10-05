/**
 * Prova a instalação do zero, do jeito que o cliente faz: gera os zips (base, Criação e Funil), descompacta o pacote base numa
 * pasta vazia, instala os módulos por cima, liga o servidor e confere cada módulo. Só serve a quem desenvolve o Clonador (não vai
 * em pacote nenhum).
 *
 *   pnpm pacotes:testar            # confere tudo, inclusive banco (precisa do Docker com o clonador-postgres ligado)
 *   pnpm pacotes:testar --sem-banco
 *
 * Usa um banco só dele (clonador_mod_e2e), um banco de integração só dele (e2e_clonador_teste_int, com prefixo para não atropelar
 * quem roda os testes de integração em clonador_teste_int ao mesmo tempo) e a porta 3331 (servidor). Não toca no seu banco nem nas suas portas.
 * O comando `pnpm modulo` roda sempre com CLONADOR_IDIOMA=pt: o teste confere trechos em português da saída, e o idioma do
 * terminal de quem roda o teste não pode mudar isso. Os idiomas em inglês e em espanhol têm a própria verificação (passo 2).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { definirIdioma, IDIOMAS } from "../../i18n"
import { caminhosDoInstalar, donoDoCaminho, lerManifesto, listarProjeto, NOME_DO_INSTALAR, RAIZ_PADRAO, sha256 } from "./arquivos"
import { empacotarBase, empacotarModulo } from "./empacotar"
import { noIdioma, t } from "./mensagens"
import { lerZip } from "./zip"

const semBanco = process.argv.includes("--sem-banco")
const PORTA = 3331
const BANCO = "clonador_mod_e2e"
const URL_BANCO = `postgres://clonador:clonador@localhost:5433/${BANCO}`
const BANCO_INTEGRACAO = "e2e_clonador_teste_int"
const URL_BANCO_INTEGRACAO = `postgres://clonador:clonador@localhost:5433/${BANCO_INTEGRACAO}`

const resultados: { passo: string; ok: boolean; nota?: string }[] = []
let pasta = ""

function falhar(passo: string, detalhe: string): never {
  resultados.push({ passo, ok: false })
  console.log(`  ✗ ${passo}\n${detalhe.split("\n").slice(-30).map((l) => `      ${l}`).join("\n")}`)
  throw new Error(passo)
}

function passou(passo: string, nota?: string) {
  resultados.push({ passo, ok: true, nota })
  console.log(`  ✓ ${passo}${nota ? ` (${nota})` : ""}`)
}

function rodar(passo: string, comando: string, args: string[], opcoes: { cwd: string; env?: Record<string, string>; esperaFalhar?: boolean }) {
  const r = spawnSync(comando, args, { cwd: opcoes.cwd, env: { ...process.env, ...opcoes.env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`
  const ok = r.status === 0
  if (opcoes.esperaFalhar ? ok : !ok) falhar(passo, saida || `código ${r.status}`)
  return saida
}

/** `pnpm modulo ...` sempre em português (veja o topo do arquivo). */
const modulo = (passo: string, args: string[], opcoes: { cwd: string; esperaFalhar?: boolean }) => rodar(passo, "pnpm", ["modulo", ...args], { ...opcoes, env: { CLONADOR_IDIOMA: "pt" } })

/** Confere que os três INSTALAR (português, inglês e espanhol) existem, cada um cita o "Tudo certo." do próprio idioma e todos têm os mesmos comandos. */
function conferirOsTresInstalar(passo: string, textos: Record<string, string>, caminhos: string[]) {
  const blocos = (md: string) => [...md.matchAll(/```\w+\n([\s\S]*?)```/g)].map((m) => m[1]!.trim()).join("\n---\n")
  IDIOMAS.forEach((idioma, i) => {
    const caminho = caminhos[i]!
    const texto = textos[caminho]
    if (texto === undefined) falhar(`${passo}: ${NOME_DO_INSTALAR[idioma.id]}`, `falta ${caminho}`)
    const sucesso = noIdioma(idioma.id, () => t("cli.verificar.tudoCerto"))
    if (!texto.includes(`"${sucesso}"`)) falhar(`${passo}: ${caminho} cita a mensagem do comando`, `não achei "${sucesso}" em ${caminho}`)
    if (blocos(texto) !== blocos(textos[caminhos[0]!]!)) falhar(`${passo}: ${caminho} tem os mesmos comandos`, `os comandos de ${caminho} diferem dos de ${caminhos[0]}`)
  })
  passou(`${passo}: os três INSTALAR existem, citam a mensagem do comando no próprio idioma e trazem os mesmos comandos`)
}

function psql(sql: string) {
  return spawnSync("docker", ["exec", "clonador-postgres", "psql", "-U", "clonador", "-d", "postgres", "-c", sql], { encoding: "utf8" })
}

async function ligarServidor(projeto: string): Promise<{ filho: ChildProcess; parar: () => void }> {
  const filho = spawn("pnpm", ["--filter", "server", "start"], {
    cwd: projeto,
    env: { ...process.env, PORT: String(PORTA), DATABASE_URL: URL_BANCO, STORAGE_DIR: join(pasta, "storage") },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  })
  let log = ""
  filho.stdout?.on("data", (d) => (log += String(d)))
  filho.stderr?.on("data", (d) => (log += String(d)))
  const parar = () => {
    try {
      if (filho.pid) process.kill(-filho.pid, "SIGTERM")
    } catch {
      // já saiu
    }
  }
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 500))
    try {
      if ((await fetch(`http://127.0.0.1:${PORTA}/api/saude`)).ok) return { filho, parar }
    } catch {
      // ainda subindo
    }
    if (filho.exitCode !== null) break
  }
  parar()
  return falhar("servidor ligou", log)
}

async function api<T>(caminho: string): Promise<{ status: number; corpo: T }> {
  const r = await fetch(`http://127.0.0.1:${PORTA}/api${caminho}`)
  return { status: r.status, corpo: (await r.json().catch(() => null)) as T }
}

/** Uma impressão digital dos arquivos de uma pasta (os que passam no filtro, ou todos): se ela muda, algum arquivo mudou, sumiu ou apareceu. */
function impressao(pasta: string, filtro: (caminho: string) => boolean = () => true): string {
  return sha256(
    listarProjeto(pasta)
      .filter(filtro)
      .map((c) => `${c}:${sha256(readFileSync(join(pasta, c)))}`)
      .join("\n"),
  )
}

/** A impressão digital de tudo que é do núcleo: se ela muda ao instalar um módulo, o módulo mexeu no que não devia. */
const impressaoDoNucleo = (projeto: string) => impressao(projeto, (c) => donoDoCaminho(c) === null && c !== "pnpm-lock.yaml")

/** A impressão digital dos arquivos de um módulo: se ela muda ao instalar outro módulo, o outro mexeu no que não era dele. */
const impressaoDoModulo = (projeto: string, id: string) => impressao(projeto, (c) => donoDoCaminho(c) === id)

/** De quais módulos o zip traz arquivos (quem é dono de cada caminho). Os arquivos do núcleo não contam. */
const modulosNoZip = (zip: Buffer) => [...new Set(lerZip(zip).map((e) => donoDoCaminho(e.nome)).filter((d): d is string => d !== null))].sort()

/** Tudo que um módulo instalado ocupa no projeto: as pastas do servidor, da tela e dos docs, o manifesto e a lista de arquivos. */
const lugaresDoModulo = (id: string) => [`apps/server/src/modulos/${id}`, `apps/web/src/modulos/${id}`, `docs/modulos/${id}`, `modulos/${id}.json`, `modulos/arquivos/${id}.json`]

/** A versão logo abaixo de uma versão "1.6.0" (a "1.5.99" quando o último número já é zero): serve a provar a recusa na beirada exata. */
function versaoAbaixo(versao: string): string {
  const [a, b, c] = versao.split(".").map(Number) as [number, number, number]
  if (c > 0) return `${a}.${b}.${c - 1}`
  return b > 0 ? `${a}.${b - 1}.99` : `${a - 1}.99.99`
}

/**
 * Uma chave de tradução da tela de um módulo (a primeira do pt.ts dele): ela só vai parar no build da tela se o módulo estiver lá.
 * Vem da chave, e não de um texto em português, para o teste não quebrar quando alguém reescreve uma frase da tela.
 */
function chaveDaTela(raiz: string, id: string): string {
  const chave = /^\s*"([\w.-]+)":/m.exec(readFileSync(join(raiz, `apps/web/src/modulos/${id}/i18n/pt.ts`), "utf8"))?.[1]
  if (!chave) return falhar(`chave da tela de ${id}`, `não achei nenhuma chave de tradução em apps/web/src/modulos/${id}/i18n/pt.ts`)
  return chave
}

function procurarNoBuild(projeto: string, texto: string): boolean {
  const assets = join(projeto, "apps/web/dist/assets")
  return readdirSync(assets).filter((n) => n.endsWith(".js")).some((n) => readFileSync(join(assets, n), "utf8").includes(texto))
}

function checagens(passo: string, projeto: string, comBanco: boolean) {
  rodar(`${passo}: tipos`, "pnpm", ["typecheck"], { cwd: projeto })
  passou(`${passo}: tipos (servidor e tela)`)
  rodar(`${passo}: lint`, "pnpm", ["lint"], { cwd: projeto })
  passou(`${passo}: lint`)
  rodar(`${passo}: build da tela`, "pnpm", ["--filter", "web", "build"], { cwd: projeto })
  passou(`${passo}: build da tela`)
  // Banco de integração novo a cada rodada: sobra de uma instalação anterior (outros módulos) mudaria as contagens.
  if (comBanco) {
    psql(`drop database if exists ${BANCO_INTEGRACAO}`)
    psql(`create database ${BANCO_INTEGRACAO}`)
  }
  const env: Record<string, string> = comBanco ? { TESTE_BANCO: "1", DATABASE_URL: URL_BANCO_INTEGRACAO } : {}
  const saida = rodar(`${passo}: testes`, "pnpm", ["--filter", "server", "test"], { cwd: projeto, env })
  passou(`${passo}: testes do servidor${comBanco ? " com banco" : ""}`, /Tests\s+(.+)/.exec(saida)?.[1]?.trim())
  const tela = rodar(`${passo}: testes da tela`, "pnpm", ["--filter", "web", "test"], { cwd: projeto })
  passou(`${passo}: testes da tela`, /Tests\s+(.+)/.exec(tela)?.[1]?.trim())
}

async function principal() {
  definirIdioma("pt")
  const raiz = RAIZ_PADRAO
  pasta = mkdtempSync(join(tmpdir(), "clonador-e2e-"))
  const projeto = join(pasta, "clonador")
  const zips = join(pasta, "zips")
  mkdirSync(zips, { recursive: true })
  let servidor: { parar: () => void } | null = null
  console.log(`Pasta de teste: ${pasta}\n`)

  try {
    console.log("1. Gerar os zips")
    const base = empacotarBase(raiz)
    const criacao = empacotarModulo(raiz, "criacao")
    const funil = empacotarModulo(raiz, "funil")
    for (const z of [base, criacao, funil]) writeFileSync(join(zips, z.nome), z.zip)
    passou("zips gerados", [base, criacao, funil].map((z) => `${z.nome} ${(z.zip.length / 1024).toFixed(0)} KB`).join(", "))
    const de = empacotarBase(raiz)
    if (!de.zip.equals(base.zip)) falhar("zip base é reproduzível", "gerar duas vezes deu zips diferentes")
    passou("o mesmo conteúdo gera o mesmo zip, byte a byte")
    const textosDoZip = (zip: Buffer) => Object.fromEntries(lerZip(zip).map((e) => [e.nome, e.dados.toString("utf8")]))
    conferirOsTresInstalar("zip da Criação", textosDoZip(criacao.zip), caminhosDoInstalar("criacao"))
    conferirOsTresInstalar("zip do Funil", textosDoZip(funil.zip), caminhosDoInstalar("funil"))
    conferirOsTresInstalar("zip base (raiz)", textosDoZip(base.zip), IDIOMAS.map((i) => NOME_DO_INSTALAR[i.id]))
    conferirOsTresInstalar("zip base (Pesquisa)", textosDoZip(base.zip), caminhosDoInstalar("pesquisa"))
    // Cada zip traz os arquivos de um módulo só (o base, os dos módulos "base"): um módulo nunca vaza para o zip de outro.
    const donos = { base: modulosNoZip(base.zip), criacao: modulosNoZip(criacao.zip), funil: modulosNoZip(funil.zip) }
    if (donos.base.join() !== "pesquisa") falhar("zip base só com a Pesquisa", `o zip base traz arquivos de: ${donos.base.join(", ") || "nenhum módulo"}`)
    if (donos.criacao.join() !== "criacao") falhar("zip da Criação só com a Criação", `o zip da Criação traz arquivos de: ${donos.criacao.join(", ") || "nenhum módulo"}`)
    if (donos.funil.join() !== "funil") falhar("zip do Funil só com o Funil", `o zip do Funil traz arquivos de: ${donos.funil.join(", ") || "nenhum módulo"}`)
    passou("o zip base não traz o Funil, o zip da Criação não traz o Funil e o zip do Funil só traz o Funil")
    console.log("\n2. Pacote base, numa pasta vazia")
    const entradas = lerZip(base.zip)
    if (entradas.some((e) => /criacao/.test(e.nome))) falhar("base sem Criação", "o zip base tem arquivos da Criação")
    if (entradas.some((e) => donoDoCaminho(e.nome) === "funil")) falhar("base sem Funil", "o zip base tem arquivos do Funil")
    if (entradas.some((e) => /^\.env$|node_modules|\.git\//.test(e.nome))) falhar("base sem lixo", "o zip base tem .env, node_modules ou .git")
    passou("o zip base não traz Criação, Funil, segredos nem lixo")
    mkdirSync(projeto)
    const descompactar = existsSync("/usr/bin/unzip") ? spawnSync("unzip", ["-q", join(zips, base.nome), "-d", projeto], { encoding: "utf8" }) : null
    if (descompactar && descompactar.status !== 0) falhar("descompactar com o unzip do sistema", descompactar.stderr)
    if (!descompactar) for (const e of entradas) (mkdirSync(dirname(join(projeto, e.nome)), { recursive: true }), writeFileSync(join(projeto, e.nome), e.dados))
    passou("descompactado", descompactar ? "unzip do sistema" : "leitor interno")
    for (const nome of Object.values(NOME_DO_INSTALAR)) if (!existsSync(join(projeto, nome))) falhar(`${nome} na raiz`, `o pacote base não traz ${nome}`)
    passou("o pacote base traz INSTALAR.md, INSTALL.md e INSTALAR.es.md na raiz")
    writeFileSync(join(projeto, ".env"), readFileSync(join(projeto, ".env.example"), "utf8"))
    rodar("pnpm install", "pnpm", ["install", "--frozen-lockfile", "--prefer-offline"], { cwd: projeto })
    passou("pnpm install com o lockfile do pacote")
    const verBase = modulo("verificar base", ["verificar"], { cwd: projeto })
    if (!/Tudo certo/.test(verBase)) falhar("pnpm modulo verificar (base)", verBase)
    passou("pnpm modulo verificar na base")
    // O comando instalado fala os três idiomas: a opção --idioma vale quando a variável CLONADOR_IDIOMA está vazia.
    for (const [idioma, frase] of [["en", "All good."], ["es", "Todo en orden."]] as const) {
      const fala = rodar(`verificar em ${idioma}`, "pnpm", ["modulo", "verificar", "--idioma", idioma], { cwd: projeto, env: { CLONADOR_IDIOMA: "" } })
      if (!fala.includes(frase)) falhar(`pnpm modulo verificar --idioma ${idioma}`, fala)
    }
    passou("pnpm modulo verificar --idioma en e --idioma es falam inglês e espanhol")

    checagens("base", projeto, !semBanco)
    const chaveDoFunil = chaveDaTela(raiz, "funil")
    if (procurarNoBuild(projeto, "Marcas e materiais")) falhar("tela da base sem Criação", "o build da base já tem a tela da Criação")
    if (procurarNoBuild(projeto, chaveDoFunil)) falhar("tela da base sem Funil", "o build da base já tem a tela do Funil")
    passou("a tela da base não mostra a Criação nem o Funil")

    if (!semBanco) {
      const criar = psql(`drop database if exists ${BANCO}`)
      if (criar.status !== 0) falhar("banco de teste", `${criar.stderr}\nO Docker com clonador-postgres está ligado? Use --sem-banco para pular esta parte.`)
      psql(`create database ${BANCO}`)
      servidor = await ligarServidor(projeto)
      const mods = await api<{ id: string }[]>("/modulos")
      if (mods.corpo.map((m) => m.id).join() !== "pesquisa") falhar("servidor só com Pesquisa", JSON.stringify(mods.corpo))
      if ((await api("/marcas")).status !== 404) falhar("rotas da Criação ausentes", "/api/marcas respondeu sem o módulo")
      passou("servidor da base liga com só a Pesquisa e as tabelas nascem sozinhas")
      const v = modulo("verificar com servidor", ["verificar", "pesquisa", "--servidor", `http://127.0.0.1:${PORTA}`], { cwd: projeto })
      if (!/Tudo certo/.test(v)) falhar("verificar --servidor (base)", v)
      passou("verificar --servidor confirma que o servidor carregou a Pesquisa")
      servidor.parar()
      servidor = null
    }

    console.log("\n3. Instalar a Criação por cima")
    const zipCriacao = join(zips, criacao.nome)
    const nucleoAntes = impressaoDoNucleo(projeto)
    const saida = modulo("instalar Criação", ["instalar", zipCriacao], { cwd: projeto })
    if (!/Próximo passo: reinicie/.test(saida)) falhar("instalar Criação", saida)
    passou("pnpm modulo instalar", `${/(\d+) arquivo\(s\) gravado/.exec(saida)?.[1]} arquivos`)
    if (!/Criação \d+\.\d+\.\d+/.test(modulo("listar", ["listar"], { cwd: projeto }))) falhar("listar", "módulo não apareceu")
    for (const c of caminhosDoInstalar("criacao")) if (!existsSync(join(projeto, c))) falhar("a Criação traz os três INSTALAR", `falta ${c} depois de instalar`)
    passou("a Criação instalou os três INSTALAR em docs/modulos/criacao/")
    if (impressaoDoNucleo(projeto) !== nucleoAntes) falhar("instalar não mexe no núcleo", "algum arquivo do núcleo mudou ao instalar a Criação")
    passou("nenhum arquivo do núcleo mudou ao instalar a Criação")

    const de2 = modulo("instalar de novo", ["instalar", zipCriacao], { cwd: projeto })
    if (!/0 arquivo\(s\) gravado/.test(de2)) falhar("instalar duas vezes é inofensivo", de2)
    passou("instalar de novo não muda nada")

    checagens("base + Criação", projeto, !semBanco)
    if (!procurarNoBuild(projeto, "Marcas e materiais")) falhar("tela com Criação", "o build não trouxe a tela da Criação")
    passou("a tela agora mostra a Criação (descoberta sozinha, sem editar o núcleo)")
    if (procurarNoBuild(projeto, chaveDoFunil)) falhar("tela com Criação, sem Funil", "o build com a Criação já tem a tela do Funil")
    passou("a tela com a Criação ainda não mostra o Funil")

    if (!semBanco) {
      servidor = await ligarServidor(projeto)
      const mods = await api<{ id: string }[]>("/modulos")
      if (mods.corpo.map((m) => m.id).join() !== "pesquisa,criacao") falhar("servidor com os dois", JSON.stringify(mods.corpo))
      if ((await api("/marcas")).status !== 200) falhar("rotas da Criação", "/api/marcas não respondeu 200")
      passou("servidor religa com os dois módulos e a Criação responde")
      const v = modulo("verificar tudo", ["verificar", "--servidor", `http://127.0.0.1:${PORTA}`], { cwd: projeto })
      if (!/Tudo certo/.test(v)) falhar("verificar --servidor (completo)", v)
      passou("verificar --servidor confirma os dois módulos")
      servidor.parar()
      servidor = null
    }

    console.log("\n4. Instalar o Funil por cima")
    const zipFunil = join(zips, funil.nome)
    const minimoDoFunil = lerManifesto(raiz, "funil").nucleoMinimo ?? "1.0.0"
    // O Funil precisa da Pesquisa. Um projeto só com o núcleo (os arquivos do zip base que não são de módulo nenhum) recusa a instalação.
    const soNucleo = join(pasta, "so-nucleo")
    for (const e of entradas.filter((x) => donoDoCaminho(x.nome) === null)) {
      mkdirSync(dirname(join(soNucleo, e.nome)), { recursive: true })
      writeFileSync(join(soNucleo, e.nome), e.dados)
    }
    if (existsSync(join(soNucleo, "modulos/pesquisa.json"))) falhar("projeto só com o núcleo", "a pasta só com o núcleo traz o manifesto da Pesquisa")
    const nucleoSozinho = impressao(soNucleo)
    const semPesquisa = modulo("Funil sem a Pesquisa", ["instalar", zipFunil, "--raiz", soNucleo], { cwd: projeto, esperaFalhar: true })
    if (!/O módulo "funil" precisa do módulo "pesquisa", que não está instalado/.test(semPesquisa)) falhar("Funil sem a Pesquisa é recusado", semPesquisa)
    if (impressao(soNucleo) !== nucleoSozinho) falhar("recusa sem sobras (sem a Pesquisa)", "a recusa mexeu em arquivos do projeto só com o núcleo")
    if (lugaresDoModulo("funil").some((c) => existsSync(join(soNucleo, c)))) falhar("recusa sem sobras (sem a Pesquisa)", "apareceu arquivo do Funil no projeto só com o núcleo")
    passou("Funil num projeto só com o núcleo é recusado pela dependência da Pesquisa, sem deixar sobras")

    // A impressão digital de cada módulo e do núcleo antes: o Funil não pode mudar nada que não é dele.
    const antes = { nucleo: impressaoDoNucleo(projeto), pesquisa: impressaoDoModulo(projeto, "pesquisa"), criacao: impressaoDoModulo(projeto, "criacao") }
    const instalouFunil = modulo("instalar Funil", ["instalar", zipFunil], { cwd: projeto })
    if (!/Próximo passo: reinicie/.test(instalouFunil)) falhar("instalar Funil", instalouFunil)
    passou("pnpm modulo instalar do Funil, por cima da Pesquisa e da Criação", `${/(\d+) arquivo\(s\) gravado/.exec(instalouFunil)?.[1]} arquivos`)
    for (const c of ["apps/server/src/modulos/funil/index.ts", "apps/web/src/modulos/funil/index.tsx", "modulos/funil.json", "modulos/arquivos/funil.json", ...caminhosDoInstalar("funil")]) {
      if (!existsSync(join(projeto, c))) falhar("o Funil instalou as pastas dele", `falta ${c} depois de instalar`)
    }
    passou("o Funil instalou o servidor, a tela e os três INSTALAR em docs/modulos/funil/")
    if (!/Funil \d+\.\d+\.\d+/.test(modulo("listar", ["listar"], { cwd: projeto }))) falhar("listar", "o Funil não apareceu")
    const verFunil = modulo("verificar Funil", ["verificar", "funil"], { cwd: projeto })
    if (!/Tudo certo/.test(verFunil)) falhar("pnpm modulo verificar funil", verFunil)
    passou("pnpm modulo verificar funil")
    if (impressaoDoNucleo(projeto) !== antes.nucleo) falhar("o Funil não mexe no núcleo", "algum arquivo do núcleo mudou ao instalar o Funil")
    if (impressaoDoModulo(projeto, "pesquisa") !== antes.pesquisa) falhar("o Funil não mexe na Pesquisa", "algum arquivo da Pesquisa mudou ao instalar o Funil")
    if (impressaoDoModulo(projeto, "criacao") !== antes.criacao) falhar("o Funil não mexe na Criação", "algum arquivo da Criação mudou ao instalar o Funil")
    passou("nenhum arquivo do núcleo, da Pesquisa nem da Criação mudou ao instalar o Funil")
    const funilDeNovo = modulo("instalar Funil de novo", ["instalar", zipFunil], { cwd: projeto })
    if (!/0 arquivo\(s\) gravado/.test(funilDeNovo)) falhar("instalar o Funil duas vezes é inofensivo", funilDeNovo)
    passou("instalar o Funil de novo não muda nada")

    checagens("base + Criação + Funil", projeto, !semBanco)
    if (!procurarNoBuild(projeto, chaveDoFunil)) falhar("tela com Funil", "o build não trouxe a tela do Funil")
    if (!procurarNoBuild(projeto, "Marcas e materiais")) falhar("tela com os três", "o build com o Funil perdeu a tela da Criação")
    passou("a tela agora mostra o Funil e a Criação")

    if (!semBanco) {
      servidor = await ligarServidor(projeto)
      const mods = await api<{ id: string }[]>("/modulos")
      if (mods.corpo.map((m) => m.id).join() !== "pesquisa,criacao,funil") falhar("servidor com os três", JSON.stringify(mods.corpo))
      const funis = await api<unknown[]>("/funis")
      if (funis.status !== 200 || !Array.isArray(funis.corpo)) falhar("rotas do Funil", `/api/funis respondeu ${funis.status}: ${JSON.stringify(funis.corpo)}`)
      if ((await api("/marcas")).status !== 200) falhar("rotas da Criação com o Funil", "/api/marcas não respondeu 200")
      passou("servidor religa com os três módulos, na ordem pesquisa, criacao, funil, e o Funil responde")
      const v = modulo("verificar os três", ["verificar", "--servidor", `http://127.0.0.1:${PORTA}`], { cwd: projeto })
      if (!/Tudo certo/.test(v)) falhar("verificar --servidor (os três)", v)
      for (const id of ["pesquisa", "criacao", "funil"]) if (!new RegExp(`${id} \\d+\\.\\d+\\.\\d+ carregado`).test(v)) falhar(`verificar --servidor lista ${id}`, v)
      passou("verificar --servidor confirma os três módulos")
      servidor.parar()
      servidor = null
    }

    console.log("\n5. Proteções")
    const alvo = join(projeto, "apps/web/src/modulos/criacao/components/botao-clonar.tsx")
    const original = readFileSync(alvo, "utf8")
    writeFileSync(alvo, `${original}\n// editado por mim\n`)
    const conflito = modulo("conflito", ["instalar", zipCriacao], { cwd: projeto, esperaFalhar: true })
    if (!/já existem e são diferentes/.test(conflito)) falhar("arquivo editado impede a instalação", conflito)
    passou("arquivo editado à mão não é sobrescrito sem permissão")
    modulo("sobrescrever", ["instalar", zipCriacao, "--sobrescrever"], { cwd: projeto })
    if (readFileSync(alvo, "utf8") !== original) falhar("sobrescrever restaura", "o arquivo não voltou ao original")
    if (!existsSync(join(projeto, ".clonador-backup"))) falhar("backup", "não criou .clonador-backup")
    passou("--sobrescrever restaura o arquivo e guarda a cópia em .clonador-backup")
    // Com a Criação e o Funil instalados, a Pesquisa tem dois dependentes (a mensagem sai no plural).
    const recusa = modulo("remover base", ["remover", "pesquisa"], { cwd: projeto, esperaFalhar: true })
    if (!/dependem dele/.test(recusa) || !recusa.includes('"criacao", "funil"')) falhar("não remove módulo de que outros dependem", recusa)
    passou("não deixa remover a Pesquisa enquanto a Criação e o Funil dependem dela")
    modulo("remover Criação", ["remover", "criacao"], { cwd: projeto })
    if (existsSync(join(projeto, "apps/server/src/modulos/criacao"))) falhar("remoção", "a pasta da Criação continua lá")
    if (existsSync(join(projeto, "docs/modulos/criacao"))) falhar("remoção leva os três INSTALAR", "docs/modulos/criacao continua lá")
    rodar("tipos depois de remover", "pnpm", ["typecheck"], { cwd: projeto })
    passou("remover a Criação, com o Funil ainda instalado, deixa o projeto compilando")
    // Sem a Criação, só o Funil depende da Pesquisa: a recusa continua, agora no singular.
    const recusaFunil = modulo("remover base com o Funil", ["remover", "pesquisa"], { cwd: projeto, esperaFalhar: true })
    if (!/depende dele/.test(recusaFunil) || !recusaFunil.includes('"funil"')) falhar("não remove a Pesquisa enquanto o Funil depende dela", recusaFunil)
    if (!existsSync(join(projeto, "apps/server/src/modulos/pesquisa/index.ts"))) falhar("a recusa não apaga nada", "a Pesquisa perdeu arquivos mesmo com a recusa")
    passou("não deixa remover a Pesquisa enquanto o Funil depende dela")
    modulo("remover Funil", ["remover", "funil"], { cwd: projeto })
    for (const c of lugaresDoModulo("funil")) if (existsSync(join(projeto, c))) falhar("remoção do Funil", `${c} continua lá`)
    if (existsSync(join(projeto, "docs/modulos/funil"))) falhar("remoção leva os três INSTALAR do Funil", "docs/modulos/funil continua lá")
    rodar("tipos depois de remover o Funil", "pnpm", ["typecheck"], { cwd: projeto })
    passou("remover o Funil leva a pasta e os três INSTALAR e deixa o projeto compilando")
    modulo("reinstalar Funil", ["instalar", zipFunil], { cwd: projeto })
    if (!/Tudo certo/.test(modulo("verificar Funil de novo", ["verificar", "funil"], { cwd: projeto }))) falhar("verificar o Funil reinstalado", "pnpm modulo verificar funil não deu Tudo certo")
    passou("instalar o Funil de novo depois de remover funciona")
    modulo("reinstalar", ["instalar", zipCriacao], { cwd: projeto })
    passou("instalar a Criação de novo depois de remover funciona")
    // Núcleo mais velho do que o módulo exige: a instalação é recusada, sem deixar nada pela metade.
    const pacote = join(projeto, "package.json")
    const pacoteOriginal = readFileSync(pacote, "utf8")
    modulo("remover Criação", ["remover", "criacao"], { cwd: projeto })
    modulo("remover Funil", ["remover", "funil"], { cwd: projeto })
    const trocarNucleo = (versao: string) => writeFileSync(pacote, pacoteOriginal.replace(/"version": "[^"]+"/, `"version": "${versao}"`))
    const semModulos = impressao(projeto)
    trocarNucleo("1.2.0")
    const comNucleoVelho = impressao(projeto)
    const velho = modulo("núcleo velho", ["instalar", zipCriacao], { cwd: projeto, esperaFalhar: true })
    if (!/precisa do núcleo/.test(velho)) falhar("núcleo mais velho que o exigido é recusado", velho)
    if (existsSync(join(projeto, "apps/server/src/modulos/criacao"))) falhar("recusa sem sobras", "a pasta da Criação apareceu mesmo com a recusa")
    passou("módulo que exige núcleo mais novo é recusado, sem instalar nada")
    const velhoFunil = modulo("núcleo velho (Funil)", ["instalar", zipFunil], { cwd: projeto, esperaFalhar: true })
    if (!velhoFunil.includes(`precisa do núcleo ${minimoDoFunil} ou mais novo, e este projeto tem o 1.2.0`)) falhar("núcleo velho recusa o Funil", velhoFunil)
    if (impressao(projeto) !== comNucleoVelho) falhar("recusa sem sobras (núcleo velho)", "a recusa mexeu em arquivos do projeto")
    // Na beirada: um passo abaixo do mínimo ainda é recusado.
    const quaseLa = versaoAbaixo(minimoDoFunil)
    trocarNucleo(quaseLa)
    const naBeirada = impressao(projeto)
    const velhoNaBeirada = modulo("núcleo um passo abaixo (Funil)", ["instalar", zipFunil], { cwd: projeto, esperaFalhar: true })
    if (!velhoNaBeirada.includes(`precisa do núcleo ${minimoDoFunil} ou mais novo, e este projeto tem o ${quaseLa}`)) falhar("núcleo um passo abaixo do mínimo recusa o Funil", velhoNaBeirada)
    if (impressao(projeto) !== naBeirada) falhar("recusa sem sobras (Funil)", "a recusa mexeu em arquivos do projeto")
    if (lugaresDoModulo("funil").some((c) => existsSync(join(projeto, c)))) falhar("recusa sem sobras (Funil)", "apareceu arquivo do Funil mesmo com a recusa")
    passou(`o Funil exige o núcleo ${minimoDoFunil}: o ${quaseLa} e o 1.2.0 são recusados, sem instalar nada`)
    writeFileSync(pacote, pacoteOriginal)
    if (impressao(projeto) !== semModulos) falhar("voltar ao núcleo certo", "o projeto mudou além da versão do núcleo")
    modulo("reinstalar", ["instalar", zipCriacao], { cwd: projeto })
    passou("com o núcleo certo, a mesma instalação funciona")
    modulo("reinstalar Funil", ["instalar", zipFunil], { cwd: projeto })
    passou(`com o núcleo ${minimoDoFunil}, o mínimo exato que ele pede, o Funil instala`)
    const fim = modulo("verificar no fim", ["verificar"], { cwd: projeto })
    if (!/Tudo certo/.test(fim) || ![/criacao/, /funil/, /pesquisa/].every((m) => m.test(fim))) falhar("pnpm modulo verificar no fim", fim)
    passou("pnpm modulo verificar no fim confere os três módulos")
  } finally {
    ;(servidor as { parar: () => void } | null)?.parar()
    if (!semBanco) {
      psql(`drop database if exists ${BANCO}`)
      psql(`drop database if exists ${BANCO_INTEGRACAO}`)
    }
    if (process.env.MANTER_PASTA) console.log(`\nPasta mantida: ${pasta}`)
    else rmSync(pasta, { recursive: true, force: true })
  }
}

principal()
  .then(() => {
    console.log(`\n${resultados.length} verificações, todas certas. Os zips instalam do zero.`)
    process.exit(0)
  })
  .catch((e: unknown) => {
    const falhas = resultados.filter((r) => !r.ok)
    console.log(`\nFalhou em: ${falhas.map((f) => f.passo).join(", ") || (e as Error).message}`)
    process.exit(1)
  })
