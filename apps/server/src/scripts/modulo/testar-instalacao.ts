/**
 * Prova a instalação do zero, do jeito que o cliente faz: gera os zips, descompacta o pacote base numa pasta vazia,
 * instala tudo, liga o servidor e confere cada módulo. Só serve a quem desenvolve o Clonador (não vai em pacote nenhum).
 *
 *   pnpm pacotes:testar            # confere tudo, inclusive banco (precisa do Docker com o clonador-postgres ligado)
 *   pnpm pacotes:testar --sem-banco
 *
 * Usa um banco só dele (clonador_mod_e2e) e as portas 3331 (servidor). Não toca no seu banco nem nas suas portas.
 * O comando `pnpm modulo` roda sempre com CLONADOR_IDIOMA=pt: o teste confere trechos em português da saída, e o idioma do
 * terminal de quem roda o teste não pode mudar isso. Os idiomas em inglês e em espanhol têm a própria verificação (passo 2).
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { definirIdioma, IDIOMAS } from "../../i18n"
import { caminhosDoInstalar, donoDoCaminho, listarProjeto, NOME_DO_INSTALAR, RAIZ_PADRAO, sha256 } from "./arquivos"
import { empacotarBase, empacotarModulo } from "./empacotar"
import { noIdioma, t } from "./mensagens"
import { lerZip } from "./zip"

const semBanco = process.argv.includes("--sem-banco")
const PORTA = 3331
const BANCO = "clonador_mod_e2e"
const URL_BANCO = `postgres://clonador:clonador@localhost:5433/${BANCO}`
const URL_BANCO_INTEGRACAO = "postgres://clonador:clonador@localhost:5433/clonador_teste_int"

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

/** Uma impressão digital de tudo que é do núcleo: se ela muda ao instalar um módulo, o módulo mexeu no que não devia. */
function impressaoDoNucleo(projeto: string): string {
  return sha256(
    listarProjeto(projeto)
      .filter((c) => donoDoCaminho(c) === null && c !== "pnpm-lock.yaml")
      .map((c) => `${c}:${sha256(readFileSync(join(projeto, c)))}`)
      .join("\n"),
  )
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
    psql("drop database if exists clonador_teste_int")
    psql("create database clonador_teste_int")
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
    writeFileSync(join(zips, base.nome), base.zip)
    writeFileSync(join(zips, criacao.nome), criacao.zip)
    passou("zips gerados", `${base.nome} ${(base.zip.length / 1024).toFixed(0)} KB, ${criacao.nome} ${(criacao.zip.length / 1024).toFixed(0)} KB`)
    const de = empacotarBase(raiz)
    if (!de.zip.equals(base.zip)) falhar("zip base é reproduzível", "gerar duas vezes deu zips diferentes")
    passou("o mesmo conteúdo gera o mesmo zip, byte a byte")
    const textosDoZip = (zip: Buffer) => Object.fromEntries(lerZip(zip).map((e) => [e.nome, e.dados.toString("utf8")]))
    conferirOsTresInstalar("zip da Criação", textosDoZip(criacao.zip), caminhosDoInstalar("criacao"))
    conferirOsTresInstalar("zip base (raiz)", textosDoZip(base.zip), IDIOMAS.map((i) => NOME_DO_INSTALAR[i.id]))
    conferirOsTresInstalar("zip base (Pesquisa)", textosDoZip(base.zip), caminhosDoInstalar("pesquisa"))

    console.log("\n2. Pacote base, numa pasta vazia")
    const entradas = lerZip(base.zip)
    if (entradas.some((e) => /criacao/.test(e.nome))) falhar("base sem Criação", "o zip base tem arquivos da Criação")
    if (entradas.some((e) => /^\.env$|node_modules|\.git\//.test(e.nome))) falhar("base sem lixo", "o zip base tem .env, node_modules ou .git")
    passou("o zip base não traz Criação, segredos nem lixo")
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
    if (procurarNoBuild(projeto, "Marcas e materiais")) falhar("tela da base sem Criação", "o build da base já tem a tela da Criação")
    passou("a tela da base não mostra a Criação")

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

    console.log("\n4. Proteções")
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
    const recusa = modulo("remover base", ["remover", "pesquisa"], { cwd: projeto, esperaFalhar: true })
    if (!/depende dele/.test(recusa)) falhar("não remove módulo de que outro depende", recusa)
    passou("não deixa remover a Pesquisa enquanto a Criação depende dela")
    modulo("remover Criação", ["remover", "criacao"], { cwd: projeto })
    if (existsSync(join(projeto, "apps/server/src/modulos/criacao"))) falhar("remoção", "a pasta da Criação continua lá")
    if (existsSync(join(projeto, "docs/modulos/criacao"))) falhar("remoção leva os três INSTALAR", "docs/modulos/criacao continua lá")
    rodar("tipos depois de remover", "pnpm", ["typecheck"], { cwd: projeto })
    passou("remover a Criação deixa o projeto compilando")
    modulo("reinstalar", ["instalar", zipCriacao], { cwd: projeto })
    passou("instalar de novo depois de remover funciona")
    // Núcleo mais velho do que o módulo exige: a instalação é recusada, sem deixar nada pela metade.
    const pacote = join(projeto, "package.json")
    const pacoteOriginal = readFileSync(pacote, "utf8")
    modulo("remover Criação", ["remover", "criacao"], { cwd: projeto })
    writeFileSync(pacote, pacoteOriginal.replace(/"version": "[^"]+"/, '"version": "1.2.0"'))
    const velho = modulo("núcleo velho", ["instalar", zipCriacao], { cwd: projeto, esperaFalhar: true })
    if (!/precisa do núcleo/.test(velho)) falhar("núcleo mais velho que o exigido é recusado", velho)
    if (existsSync(join(projeto, "apps/server/src/modulos/criacao"))) falhar("recusa sem sobras", "a pasta da Criação apareceu mesmo com a recusa")
    passou("módulo que exige núcleo mais novo é recusado, sem instalar nada")
    writeFileSync(pacote, pacoteOriginal)
    modulo("reinstalar", ["instalar", zipCriacao], { cwd: projeto })
    passou("com o núcleo certo, a mesma instalação funciona")
  } finally {
    ;(servidor as { parar: () => void } | null)?.parar()
    if (!semBanco) psql(`drop database if exists ${BANCO}`)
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
