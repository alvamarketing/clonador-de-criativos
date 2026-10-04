import { AsyncLocalStorage } from "node:async_hooks"
import { eq, type AnyColumn } from "drizzle-orm"
import { t } from "./i18n"

/**
 * O projeto em que o código está rodando agora. Quem usa o app trabalha dentro de um projeto (Projeto A, B, C): pedidos, anúncios,
 * perfis, buscas, marcas, criativos, custos e tarefas pertencem a ele. A configuração (chaves, limite diário, idioma, aparência)
 * é do app inteiro e não passa por aqui.
 *
 * O projeto viaja pelo contexto assíncrono, e não por parâmetro, para nenhuma função ter de lembrar de repassá-lo. O contexto é
 * aberto em quatro lugares: no começo de cada requisição da API (`routes/escopo-de-projeto.ts`), em cada tarefa da fila
 * (`queue.ts`), na agenda e nos scripts. Fora deles, `projetoAtual()` dá erro: nunca adivinha um projeto.
 */
interface Contexto {
  projetoId: string
}

const armazenamento = new AsyncLocalStorage<Contexto>()

/** O código pediu o projeto atual fora de qualquer requisição, tarefa ou script que tenha aberto um. */
export class SemProjetoNoContexto extends Error {
  constructor() {
    super(t("nucleo.projeto.semContexto"))
  }
}

/** O id do projeto em que este código está rodando. Dá erro se nenhum foi aberto. */
export function projetoAtual(): string {
  const contexto = armazenamento.getStore()
  if (!contexto) throw new SemProjetoNoContexto()
  return contexto.projetoId
}

/** Há um projeto aberto aqui? Para o código que funciona com ou sem projeto (a configuração global, por exemplo). */
export const temProjetoAtual = (): boolean => armazenamento.getStore() !== undefined

/** Roda `funcao` (e tudo o que ela chamar, mesmo depois de `await`) dentro do projeto. */
export function rodarNoProjeto<T>(projetoId: string, funcao: () => T): T {
  return armazenamento.run({ projetoId }, funcao)
}

/** Filtro "esta coluna é do projeto atual", para usar em `where`. */
export const doProjeto = (coluna: AnyColumn) => eq(coluna, projetoAtual())
