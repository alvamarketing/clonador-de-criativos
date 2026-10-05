import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react"
import { useNavigate } from "react-router"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { assinarProjeto, definirProjeto, informarQuantosProjetos, projetoAtualId, quandoProjetoRecusado } from "@/lib/projeto"
import type { Projeto } from "@/lib/types"

/** Consultas que valem para o app inteiro e sobrevivem à troca de projeto. Todas as outras são do projeto e somem ao trocar. */
const CHAVES_GLOBAIS = new Set(["projetos", "aparencia", "chaves", "izi-saldo", "ajustes", "geradores", "modulos"])

/** Páginas de lista: ficam onde estão ao trocar de projeto. Qualquer outra (um detalhe, por exemplo) volta para o início. */
const PAGINAS_DE_LISTA = new Set(["/", "/anuncios", "/concorrentes", "/concorrentes/google", "/organico", "/etiquetas", "/criativos", "/marcas", "/custos", "/config"])

interface ValorDoProjeto {
  /** Todos, ativos e arquivados. */
  projetos: Projeto[]
  ativos: Projeto[]
  /** O projeto em que se trabalha agora. Nulo só enquanto a lista não chegou (ou se o servidor está desligado). */
  atual: Projeto | null
  trocar: (id: string) => void
  carregando: boolean
}

const Contexto = createContext<ValorDoProjeto>({ projetos: [], ativos: [], atual: null, trocar: () => undefined, carregando: true })

export const useProjetos = () => useContext(Contexto)

/**
 * Guarda a lista de projetos e qual é o atual. Só mostra o app depois de saber o projeto, para nenhuma chamada sair sem ele, e
 * recria a árvore a cada troca: assim cada tela começa do zero (sem filtro ou rascunho do projeto anterior).
 * Tem de ficar dentro do roteador (navega para o início quando a página aberta é de um detalhe).
 */
export function ProjetoProvider({ children }: { children: ReactNode }) {
  const cliente = useQueryClient()
  const navegar = useNavigate()
  const idGuardado = useSyncExternalStore(assinarProjeto, projetoAtualId, () => null)

  const limparDoProjeto = useCallback(() => cliente.removeQueries({ predicate: (q) => !CHAVES_GLOBAIS.has(String(q.queryKey[0])) }), [cliente])

  const consulta = useQuery({
    queryKey: ["projetos"],
    queryFn: async () => {
      const lista = await api.listarProjetos()
      // Antes de os filhos montarem: o modo demonstração depende de haver um projeto só.
      informarQuantosProjetos(lista.length)
      // O projeto guardado pode estar arquivado ou ter sumido (outra aba, outro dia). A correção sai aqui, e não num efeito, porque os
      // filhos disparam as primeiras chamadas antes dos efeitos deste componente e sairiam com o projeto errado.
      const primeiroAtivo = lista.find((p) => !p.arquivado)
      if (primeiroAtivo && !lista.some((p) => !p.arquivado && p.id === projetoAtualId())) {
        definirProjeto(primeiroAtivo.id)
        limparDoProjeto()
      }
      return lista
    },
    staleTime: 30_000,
    retry: false,
  })
  const projetos = useMemo(() => consulta.data ?? [], [consulta.data])
  const ativos = useMemo(() => projetos.filter((p) => !p.arquivado), [projetos])
  const atual = ativos.find((p) => p.id === idGuardado) ?? ativos[0] ?? null

  // O id guardado pode ser de um projeto arquivado ou que não existe mais: o guardado passa a ser o que de fato vale.
  useEffect(() => {
    if (atual && atual.id !== idGuardado) definirProjeto(atual.id)
  }, [atual, idGuardado])

  // O servidor recusou o projeto (arquivado em outra aba): atualiza a lista, e a consulta da lista leva ao primeiro ativo.
  useEffect(() => {
    quandoProjetoRecusado(() => void cliente.invalidateQueries({ queryKey: ["projetos"] }))
    return () => quandoProjetoRecusado(null)
  }, [cliente])

  const trocar = useCallback(
    (id: string) => {
      if (id === projetoAtualId()) return
      void cliente.cancelQueries()
      definirProjeto(id)
      limparDoProjeto()
      if (!PAGINAS_DE_LISTA.has(window.location.pathname)) navegar("/")
      else {
        // A etiqueta escolhida na URL é do projeto que ficou para trás: a lista do novo projeto começa sem filtro.
        const busca = new URLSearchParams(window.location.search)
        if (busca.has("etiqueta")) {
          busca.delete("etiqueta")
          navegar({ pathname: window.location.pathname, search: busca.toString() }, { replace: true })
        }
      }
    },
    [cliente, limparDoProjeto, navegar]
  )

  const valor = useMemo<ValorDoProjeto>(() => ({ projetos, ativos, atual, trocar, carregando: consulta.isLoading }), [projetos, ativos, atual, trocar, consulta.isLoading])

  if (consulta.isLoading) return null
  return (
    <Contexto.Provider value={valor}>
      <Fragment key={atual?.id ?? "sem-projeto"}>{children}</Fragment>
    </Contexto.Provider>
  )
}
