import { IDIOMAS, type Idioma } from "../../i18n"

/** Aceita "pt", "en", "es" e também "pt_BR.UTF-8", "en-US", "es_MX". Qualquer outra coisa (inclusive "C" e "english") não é um idioma do comando. */
export function idiomaDoTexto(texto: string | undefined): Idioma | undefined {
  const m = /^\s*(pt|en|es)(?![a-z])/i.exec(texto ?? "")
  return m ? IDIOMAS.find((i) => i.id === m[1]!.toLowerCase())?.id : undefined
}

/** O valor que a pessoa escreveu em --idioma (ou --idioma=valor): a última ocorrência vence. `undefined` quando a opção não aparece. */
export function valorDaOpcaoIdioma(argv: readonly string[]): string | undefined {
  let valor: string | undefined
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === "--idioma") valor = argv[i + 1] !== undefined && !argv[i + 1]!.startsWith("--") ? argv[i + 1] : ""
    else if (a.startsWith("--idioma=")) valor = a.slice("--idioma=".length)
  }
  return valor
}

/**
 * Em que idioma o comando fala. A ordem é: a opção --idioma (a mais específica), a variável CLONADOR_IDIOMA, depois LC_ALL, LC_MESSAGES e LANG
 * (o primeiro que começa com pt, en ou es) e, por fim, português. Valor que não é um idioma conhecido é pulado.
 * Função pura: recebe o ambiente e os argumentos, para os testes poderem trocar os dois.
 */
export function escolherIdioma(env: Readonly<Record<string, string | undefined>>, argv: readonly string[]): Idioma {
  const candidatos = [valorDaOpcaoIdioma(argv), env.CLONADOR_IDIOMA, env.LC_ALL, env.LC_MESSAGES, env.LANG]
  for (const c of candidatos) {
    const idioma = idiomaDoTexto(c)
    if (idioma) return idioma
  }
  return "pt"
}
