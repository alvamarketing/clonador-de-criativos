import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { isAbsolute, join, resolve } from "node:path"
import { definirIdioma } from "../../i18n"
import { lerManifesto, modulosInstalados, RAIZ_PADRAO } from "./arquivos"
import { empacotarBase, empacotarModulo } from "./empacotar"
import { escolherIdioma, idiomaDoTexto } from "./escolher-idioma"
import { conferirModulo, ErroDeInstalacao, instalarZip, removerModulo } from "./instalar"
import { t } from "./mensagens"
import { criarModuloNovo } from "./novo"
import { ErroDeZip } from "./zip"

/** Coluna onde começa a descrição de cada comando na ajuda. Comando mais comprido deixa a descrição para a linha de baixo. */
const COLUNA_DA_AJUDA = 46

const COMANDOS_DA_AJUDA: [comando: string, descricao: string][] = [
  ["pnpm modulo listar", "cli.ajuda.listar"],
  ["pnpm modulo verificar [id] [--servidor URL]", "cli.ajuda.verificar"],
  ["pnpm modulo instalar <zip> [--sobrescrever]", "cli.ajuda.instalar"],
  ["pnpm modulo remover <id>", "cli.ajuda.remover"],
  ["pnpm modulo empacotar <id|base> [--saida pasta] [--com id,id]", "cli.ajuda.empacotar"],
  ['pnpm modulo novo <id> "<Nome>" [--depende id,id]', "cli.ajuda.novo"],
]

/** O texto da ajuda, no idioma atual. Os comandos e as opções ficam como estão: só as descrições mudam de idioma. */
function ajuda(): string {
  const linhas = COMANDOS_DA_AJUDA.map(([comando, descricao]) => {
    const inicio = `  ${comando}`
    return inicio.length < COLUNA_DA_AJUDA ? `${inicio.padEnd(COLUNA_DA_AJUDA)}${t(descricao)}` : `${inicio}\n${" ".repeat(COLUNA_DA_AJUDA)}${t(descricao)}`
  })
  return `${t("cli.ajuda.titulo")}\n\n${linhas.join("\n")}\n\n${t("cli.ajuda.opcaoRaiz")}\n${t("cli.ajuda.opcaoIdioma")}\n`
}

interface Argumentos {
  posicionais: string[]
  opcoes: Map<string, string | true>
}

function ler(argv: string[]): Argumentos {
  const posicionais: string[] = []
  const opcoes = new Map<string, string | true>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (!a.startsWith("--")) {
      posicionais.push(a)
      continue
    }
    if (a.includes("=")) {
      opcoes.set(a.slice(2, a.indexOf("=")), a.slice(a.indexOf("=") + 1))
      continue
    }
    const proximo = argv[i + 1]
    if (proximo !== undefined && !proximo.startsWith("--") && ["servidor", "saida", "com", "depende", "raiz", "idioma"].includes(a.slice(2))) {
      opcoes.set(a.slice(2), proximo)
      i++
    } else opcoes.set(a.slice(2), true)
  }
  return { posicionais, opcoes }
}

/** pnpm roda o comando dentro de apps/server: caminhos que a pessoa digita valem a partir de onde ela estava. */
const aPartirDeOndeEstava = (caminho: string) => (isAbsolute(caminho) ? caminho : resolve(process.env.INIT_CWD ?? process.cwd(), caminho.replace(/^~(?=\/|$)/, process.env.HOME ?? "~")))

function textoOpcao(a: Argumentos, nome: string): string | undefined {
  const v = a.opcoes.get(nome)
  return typeof v === "string" ? v : undefined
}

async function servidorTemModulos(url: string): Promise<{ id: string; versao: string }[] | null> {
  try {
    const r = await fetch(`${url.replace(/\/+$/, "")}/api/modulos`)
    return r.ok ? ((await r.json()) as { id: string; versao: string }[]) : null
  } catch {
    return null
  }
}

async function principal(): Promise<number> {
  const argv = process.argv.slice(2)
  definirIdioma(escolherIdioma(process.env, argv))
  const a = ler(argv)
  // --idioma sem valor, ou com um idioma que não existe, é erro: a escolha do idioma acima já pulou o valor ruim e seguiu para a próxima pista.
  if (a.opcoes.has("idioma") && !idiomaDoTexto(textoOpcao(a, "idioma"))) throw new ErroDeInstalacao(t("cli.idioma.invalido", { valor: textoOpcao(a, "idioma") ?? "" }))
  const [comando, ...resto] = a.posicionais
  const raiz = textoOpcao(a, "raiz") ? aPartirDeOndeEstava(textoOpcao(a, "raiz")!) : RAIZ_PADRAO

  switch (comando) {
    case undefined:
    case "ajuda":
      console.log(ajuda())
      return 0

    case "listar": {
      const ids = modulosInstalados(raiz)
      if (ids.length === 0) console.log(t("cli.nenhumModulo"))
      for (const id of ids) {
        const m = lerManifesto(raiz, id)
        const c = conferirModulo(raiz, id)
        const precisa = m.depende.length > 0
        const editados = c.alterados.length > 0
        const dados = { nome: m.nome, versao: m.versao, id, lista: m.depende.join(", "), n: String(c.alterados.length) }
        const linha = precisa
          ? editados
            ? t("cli.listar.linhaPrecisaEditados", dados)
            : t("cli.listar.linhaPrecisa", dados)
          : editados
            ? t("cli.listar.linhaEditados", dados)
            : t("cli.listar.linha", dados)
        console.log(`${c.ok ? "✓" : "✗"} ${linha}`)
      }
      return 0
    }

    case "verificar": {
      const ids = resto[0] ? [resto[0]] : modulosInstalados(raiz)
      if (ids.length === 0) {
        console.log(t("cli.nenhumModulo"))
        return 1
      }
      let tudoCerto = true
      for (const id of ids) {
        console.log(t("cli.modulo.titulo", { id }))
        const c = conferirModulo(raiz, id)
        for (const l of c.linhas) console.log(l)
        if (!c.ok) tudoCerto = false
      }
      const url = textoOpcao(a, "servidor")
      if (url) {
        const noar = await servidorTemModulos(url)
        console.log(t("cli.verificar.servidor", { url }))
        if (!noar) {
          console.log(`  ✗ ${t("cli.verificar.servidorMudo")}`)
          tudoCerto = false
        } else {
          for (const id of ids) {
            const m = lerManifesto(raiz, id)
            const achado = noar.find((x) => x.id === id)
            if (achado?.versao === m.versao) console.log(`  ✓ ${t("cli.verificar.carregado", { id, versao: m.versao })}`)
            else {
              tudoCerto = false
              console.log(`  ✗ ${achado ? t("cli.verificar.versaoDiferente", { id, servidor: achado.versao, disco: m.versao }) : t("cli.verificar.naoCarregou", { id })}`)
            }
          }
        }
      }
      console.log(`\n${tudoCerto ? t("cli.verificar.tudoCerto") : t("cli.verificar.haProblemas")}`)
      return tudoCerto ? 0 : 1
    }

    case "instalar": {
      if (!resto[0]) throw new ErroDeInstalacao(t("cli.instalar.diga"))
      const r = instalarZip(raiz, readFileSync(aPartirDeOndeEstava(resto[0])), { sobrescrever: a.opcoes.has("sobrescrever") })
      for (const id of r.plano.ids) {
        console.log(t("cli.modulo.titulo", { id }))
        for (const l of r.conferencias[id]!.linhas) console.log(l)
      }
      const contagens = { gravados: String(r.plano.gravar.length), iguais: String(r.plano.iguais.length), apagados: String(r.plano.apagar.length) }
      console.log(`\n${r.plano.apagar.length ? t("cli.instalar.resumoComApagados", contagens) : t("cli.instalar.resumo", contagens)}`)
      if (r.backup) console.log(t("cli.instalar.backup", { pasta: r.backup }))
      if (r.plano.manter.length) console.log(t("cli.instalar.mantidos", { lista: r.plano.manter.join(", ") }))
      const ok = Object.values(r.conferencias).every((c) => c.ok)
      console.log(`\n${ok ? t("cli.instalar.proximoPasso") : t("cli.instalar.terminouComErro")}`)
      return ok ? 0 : 1
    }

    case "remover": {
      if (!resto[0]) throw new ErroDeInstalacao(t("cli.remover.diga"))
      const r = removerModulo(raiz, resto[0])
      console.log(t("cli.remover.apagados", { n: String(r.apagados.length) }))
      if (r.mantidos.length) console.log(t("cli.remover.mantidos", { lista: r.mantidos.join(", ") }))
      console.log(t("cli.remover.dadosNoBanco"))
      return 0
    }

    case "empacotar": {
      const alvo = resto[0]
      if (!alvo) throw new ErroDeInstalacao(t("cli.empacotar.diga"))
      const saida = aPartirDeOndeEstava(textoOpcao(a, "saida") ?? join(raiz, "pacotes"))
      mkdirSync(saida, { recursive: true })
      const pacote = alvo === "base" ? empacotarBase(raiz, textoOpcao(a, "com")?.split(",").filter(Boolean)) : empacotarModulo(raiz, alvo)
      const caminho = join(saida, pacote.nome)
      writeFileSync(caminho, pacote.zip)
      const contagens = { n: String(pacote.arquivos), kb: (pacote.zip.length / 1024).toFixed(0), modulos: pacote.modulos.join(", ") }
      console.log(`${caminho}\n${alvo === "base" ? t("cli.empacotar.resumoBase", contagens) : t("cli.empacotar.resumo", contagens)}`)
      return 0
    }

    case "novo": {
      const [id, nome] = resto
      if (!id || !nome) throw new Error(t("cli.novo.uso"))
      const depende = textoOpcao(a, "depende")?.split(",").filter(Boolean) ?? (modulosInstalados(raiz).includes("pesquisa") ? ["pesquisa"] : [])
      const criados = criarModuloNovo(raiz, id, nome, depende)
      console.log(t("cli.novo.criado", { id, nome, lista: criados.map((c) => `  ${c}`).join("\n") }))
      return 0
    }

    default:
      console.error(`${t("cli.comandoDesconhecido", { comando })}\n\n${ajuda()}`)
      return 2
  }
}

principal().then(
  (codigo) => process.exit(codigo),
  (e: unknown) => {
    if (e instanceof ErroDeInstalacao || e instanceof ErroDeZip || (e instanceof Error && !(e as NodeJS.ErrnoException).code)) {
      console.error(`\n${e.message}`)
    } else if (e instanceof Error && (e as NodeJS.ErrnoException).code === "ENOENT") {
      console.error(`\n${t("cli.arquivoNaoEncontrado", { caminho: (e as NodeJS.ErrnoException).path ?? "" })}`)
    } else console.error(e)
    process.exit(1)
  },
)
