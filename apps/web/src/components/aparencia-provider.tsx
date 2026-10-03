import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@/lib/api"
import { aplicarDestaque, AZUL_PADRAO, corSobre, faviconDoDestaque } from "@/lib/cor"
import { definirIdioma, ehIdioma, IDIOMA_PADRAO, idiomaDoNavegador, type Idioma } from "@/lib/i18n"
import type { Aparencia, IdiomaDoConteudo } from "@/lib/types"

export type Fundo = "animado" | "parado" | "off"
export type Intensidade = "suave" | "normal" | "forte"

export const NOME_PADRAO = "Clonador"

const CHAVE_MARCA = "clonador-marca"
const CHAVE_FUNDO = "clonador-fundo"
const CHAVE_INTENSIDADE = "clonador-intensidade"
const FUNDOS: Fundo[] = ["animado", "parado", "off"]
const INTENSIDADES: Intensidade[] = ["suave", "normal", "forte"]

/** Preferências deste navegador. O armazenamento pode estar bloqueado (janela privada): nada aqui pode quebrar a tela. */
function lerLocal<T extends string>(chave: string, validos: T[], padrao: T): T {
  try {
    const v = localStorage.getItem(chave)
    return validos.includes(v as T) ? (v as T) : padrao
  } catch {
    return padrao
  }
}

function gravarLocal(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor)
  } catch {
    // sem armazenamento: a escolha vale só até recarregar
  }
}

/** A última aparência vinda do servidor, para a primeira pintura já sair com o nome e a cor certos. */
function lerMarcaGuardada(): Aparencia | undefined {
  try {
    const bruto = localStorage.getItem(CHAVE_MARCA)
    if (!bruto) return undefined
    const m = JSON.parse(bruto) as Partial<Aparencia>
    if (typeof m.nome !== "string") return undefined
    return {
      nome: m.nome,
      cor: typeof m.cor === "string" ? m.cor : null,
      logoUrl: typeof m.logoUrl === "string" ? m.logoUrl : null,
      idioma: ehIdioma(m.idioma) ? m.idioma : null,
      idiomaConteudo: m.idiomaConteudo ?? "app",
    }
  } catch {
    return undefined
  }
}

interface Valor {
  nome: string
  cor: string | null
  logoUrl: string | null
  /** O idioma em uso no app (o escolhido, ou o do navegador enquanto não houver escolha). */
  idioma: Idioma
  idiomaConteudo: IdiomaDoConteudo
  fundo: Fundo
  setFundo: (f: Fundo) => void
  intensidade: Intensidade
  setIntensidade: (i: Intensidade) => void
}

const Contexto = React.createContext<Valor | undefined>(undefined)

function trocarIcone(href: string, tipo: string) {
  let link = document.querySelector<HTMLLinkElement>("link[rel='icon']")
  if (!link) {
    link = document.createElement("link")
    link.rel = "icon"
    document.head.appendChild(link)
  }
  link.type = tipo
  link.href = href
}

const IDIOMAS_HTML: Record<Idioma, string> = { pt: "pt-BR", en: "en", es: "es" }

export function AparenciaProvider({ children }: { children: React.ReactNode }) {
  const cliente = useQueryClient()
  const consulta = useQuery({
    queryKey: ["aparencia"],
    queryFn: () => api.aparencia(),
    retry: false,
    initialData: lerMarcaGuardada,
    // O que estava guardado vale só até o servidor responder.
    initialDataUpdatedAt: 0,
  })
  const [fundo, setFundoEstado] = React.useState<Fundo>(() => lerLocal(CHAVE_FUNDO, FUNDOS, "animado"))
  const [intensidade, setIntensidadeEstado] = React.useState<Intensidade>(() => lerLocal(CHAVE_INTENSIDADE, INTENSIDADES, "normal"))

  const nome = consulta.data?.nome ?? NOME_PADRAO
  const cor = consulta.data?.cor ?? null
  const logoUrl = consulta.data?.logoUrl ?? null
  const escolhido = consulta.data?.idioma ?? null
  const idiomaConteudo = consulta.data?.idiomaConteudo ?? "app"
  const idioma = escolhido ?? idiomaDoNavegador() ?? IDIOMA_PADRAO
  // Antes de desenhar qualquer filho: o texto sai do idioma de agora. Repetir a atribuição é inofensivo.
  definirIdioma(idioma)

  React.useEffect(() => {
    aplicarDestaque(document.documentElement, cor)
    document.title = nome
    if (logoUrl) trocarIcone(logoUrl, "image/png")
    else trocarIcone(faviconDoDestaque(cor ?? AZUL_PADRAO), "image/svg+xml")
    document.querySelector("meta[name='theme-color']")?.setAttribute("content", cor ?? AZUL_PADRAO)
  }, [nome, cor, logoUrl])

  React.useEffect(() => {
    document.documentElement.lang = IDIOMAS_HTML[idioma]
  }, [idioma])

  // Primeira abertura: ninguém escolheu idioma ainda. O app parte do idioma do navegador e guarda essa escolha no servidor,
  // para as mensagens do servidor falarem o mesmo idioma da tela.
  const jaGuardou = React.useRef(false)
  React.useEffect(() => {
    if (!consulta.isFetched || !consulta.data || escolhido !== null || jaGuardou.current) return
    jaGuardou.current = true
    api
      .salvarAparencia({ idioma })
      .then((r) => cliente.setQueryData(["aparencia"], r))
      .catch(() => undefined)
  }, [consulta.isFetched, consulta.data, escolhido, idioma, cliente])

  React.useEffect(() => {
    // Só guarda o que veio do servidor, para a próxima abertura já nascer certa.
    // O texto sobre a cor (sobre) vai junto: o index.html o usa antes de o app carregar.
    if (consulta.isFetched && consulta.data) {
      const { cor: c } = consulta.data
      gravarLocal(CHAVE_MARCA, JSON.stringify({ ...consulta.data, sobre: c ? corSobre(c) : null }))
    }
  }, [consulta.isFetched, consulta.data])

  const valor = React.useMemo<Valor>(
    () => ({
      nome,
      cor,
      logoUrl,
      idioma,
      idiomaConteudo,
      fundo,
      intensidade,
      setFundo: (f) => {
        gravarLocal(CHAVE_FUNDO, f)
        setFundoEstado(f)
      },
      setIntensidade: (i) => {
        gravarLocal(CHAVE_INTENSIDADE, i)
        setIntensidadeEstado(i)
      },
    }),
    [nome, cor, logoUrl, idioma, idiomaConteudo, fundo, intensidade]
  )

  // Trocar de idioma recomeça a árvore abaixo (key): assim todo texto, data e número é desenhado de novo no idioma novo.
  return (
    <Contexto.Provider value={valor}>
      <React.Fragment key={idioma}>{children}</React.Fragment>
    </Contexto.Provider>
  )
}

export function useAparencia(): Valor {
  const v = React.useContext(Contexto)
  if (!v) throw new Error("useAparencia precisa estar dentro de AparenciaProvider")
  return v
}
