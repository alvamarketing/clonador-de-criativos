/**
 * O projeto em que a pessoa está trabalhando (Projeto A, B, C). Vive fora do React porque `servidor()` (lib/api.ts) o lê a cada
 * chamada à API, e porque duas abas do navegador precisam ficar no mesmo projeto: a escolha é guardada em localStorage e o
 * evento `storage` avisa as outras abas.
 */
const CHAVE = "clonador-projeto"

function lerLocal(): string | null {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

function gravarLocal(id: string | null) {
  try {
    if (id) localStorage.setItem(CHAVE, id)
    else localStorage.removeItem(CHAVE)
  } catch {
    // navegador com armazenamento bloqueado: o projeto vale só nesta aba
  }
}

let atual: string | null = lerLocal()
let totalDeProjetos = 0
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

export const projetoAtualId = (): string | null => atual

export function assinarProjeto(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

export function definirProjeto(id: string | null) {
  if (id === atual) return
  atual = id
  gravarLocal(id)
  avisar()
}

/** Quantos projetos existem (ativos e arquivados). O modo demonstração só vale com um projeto. */
export const quantosProjetos = (): number => totalDeProjetos
export const informarQuantosProjetos = (n: number) => {
  totalDeProjetos = n
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === CHAVE && e.newValue !== atual) {
      atual = e.newValue
      avisar()
    }
  })
}

/** Rotas que valem para o app inteiro e por isso não levam o cabeçalho de projeto. As mesmas do servidor (routes/escopo-de-projeto.ts). */
const GLOBAIS = /^\/(config|ajustes|aparencia|modulos|saude|projetos)(?=[/?]|$)/
export const caminhoGlobal = (caminho: string): boolean => GLOBAIS.test(caminho)

/** Códigos que o servidor devolve quando recusa o projeto da chamada (arquivado em outra aba, ou que não existe mais). */
export const CODIGOS_DE_PROJETO_RECUSADO = ["projeto_arquivado", "projeto_nao_encontrado", "projeto_invalido"]

let aoRecusar: (() => void) | null = null
export const quandoProjetoRecusado = (funcao: (() => void) | null) => {
  aoRecusar = funcao
}
export const projetoRecusado = () => aoRecusar?.()
