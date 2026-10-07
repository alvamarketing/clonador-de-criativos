import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
  definirIdioma,
  limparMensagens,
  registrarMensagens,
  temChave,
  type Idioma,
} from "@/lib/i18n"
import enPesquisa from "@/modulos/pesquisa/i18n/en"
import esPesquisa from "@/modulos/pesquisa/i18n/es"
import ptPesquisa from "@/modulos/pesquisa/i18n/pt"
import en from "../i18n/en"
import es from "../i18n/es"
import pt from "../i18n/pt"
import { DIMENSOES } from "./barras"
import {
  motivoEmPalavras,
  motivosEmPalavras,
  nomeDaClasse,
  nomeDaDimensao,
  nomeDaNatureza,
  nomeDoFormato,
  nomeDoTipo,
  nomeDoValor,
  textoDaContagem,
} from "./rotulos"
import { TIPOS_DE_INTERACAO, type MotivoSugestao } from "./types"

beforeEach(() =>
  registrarMensagens({
    pt: { ...ptPesquisa, ...pt },
    en: { ...enPesquisa, ...en },
    es: { ...esPesquisa, ...es },
  })
)
afterEach(() => limparMensagens())

const IDIOMAS: readonly Idioma[] = ["pt", "en", "es"]

const MOTIVOS: MotivoSugestao[] = [
  "poucos_seguidores",
  "muitos_seguidores",
  "verificada",
  "conta_de_negocio",
  "curte_os_stories",
  "voce_comentou",
  "conteudo_pessoal",
  "conteudo_profissional",
  "salvou_conteudo",
]
const NATUREZAS = [
  "relato_pessoal",
  "ensina",
  "opiniao_ou_noticia",
  "entretenimento",
  "divulgacao_ou_venda",
  "outro",
]

describe("os motivos da sugestão em palavras", () => {
  it("junta os motivos com vírgula, do jeito que se lê na linha da conta", () => {
    expect(motivosEmPalavras(["poucos_seguidores", "curte_os_stories"])).toBe(
      "poucos seguidores, curte os stories"
    )
    expect(motivosEmPalavras([])).toBe("")
  })

  it("motivo que o dicionário não conhece aparece como veio, sem sublinhado", () => {
    expect(motivoEmPalavras("motivo_novo_do_servidor")).toBe(
      "motivo novo do servidor"
    )
  })

  it("os nove motivos do desenho têm texto no dicionário de cada idioma (sem cair no português)", () => {
    for (const idioma of IDIOMAS)
      for (const m of MOTIVOS)
        expect(
          temChave(idioma, `gosto.motivo.${m}`),
          `${idioma}: gosto.motivo.${m}`
        ).toBe(true)
  })

  it("o motivo sai traduzido de verdade quando o idioma muda", () => {
    expect(motivoEmPalavras("curte_os_stories")).toBe("curte os stories")
    definirIdioma("en")
    expect(motivoEmPalavras("curte_os_stories")).toBe("likes their stories")
    definirIdioma("es")
    expect(motivoEmPalavras("curte_os_stories")).toBe(
      "le das me gusta a sus stories"
    )
  })
})

describe("as contagens", () => {
  it("usam singular e plural: 1 salvo, 18 curtidas, 79 stories", () => {
    expect(textoDaContagem("salvo", 1)).toBe("1 salvo")
    expect(textoDaContagem("curtida", 18)).toBe("18 curtidas")
    expect(textoDaContagem("story_curtido", 79)).toBe("79 stories")
    expect(textoDaContagem("comentario", 3)).toBe("3 comentários")
    expect(textoDaContagem("curtida", 0)).toBe("0 curtidas")
  })

  it("os sete tipos têm singular, plural e nome no dicionário de cada idioma (sem cair no português)", () => {
    for (const idioma of IDIOMAS)
      for (const tipo of TIPOS_DE_INTERACAO)
        for (const chave of [
          `gosto.contagem.${tipo}_one`,
          `gosto.contagem.${tipo}_other`,
          `gosto.tipo.${tipo}`,
        ])
          expect(temChave(idioma, chave), `${idioma}: ${chave}`).toBe(true)
  })

  it("o nome do tipo, no singular, serve às aberturas de exemplo", () => {
    expect(nomeDoTipo("story_curtido")).toBe("story curtido")
    expect(nomeDoTipo("tipo_novo")).toBe("tipo novo")
    definirIdioma("en")
    expect(nomeDoTipo("salvo")).toBe("save")
  })

  it("a contagem muda de forma com o idioma e com o número", () => {
    definirIdioma("en")
    expect(textoDaContagem("salvo", 1)).toBe("1 save")
    expect(textoDaContagem("salvo", 2)).toBe("2 saves")
    definirIdioma("es")
    expect(textoDaContagem("comentario", 1)).toBe("1 comentario")
    expect(textoDaContagem("comentario", 3)).toBe("3 comentarios")
  })
})

describe("os nomes do retrato", () => {
  it("a classe, o formato e a natureza saem traduzidos", () => {
    expect(nomeDaClasse("relacao")).toBe("Relação")
    expect(nomeDoFormato("reel")).toBe("Reels")
    expect(nomeDaNatureza("relato_pessoal")).toBe("Relato pessoal")
    definirIdioma("en")
    expect(nomeDaClasse("relacao")).toBe("Relationship")
    expect(nomeDaNatureza("ensina")).toBe("Teaches")
  })

  it("as seis naturezas, as três classes e os quatro formatos têm texto no dicionário de cada idioma (sem cair no português)", () => {
    for (const idioma of IDIOMAS) {
      for (const v of NATUREZAS)
        expect(temChave(idioma, `gosto.natureza.${v}`), `${idioma}: ${v}`).toBe(
          true
        )
      for (const c of ["interesse", "relacao", "ignorar"])
        expect(temChave(idioma, `gosto.classe.${c}`), `${idioma}: ${c}`).toBe(
          true
        )
      for (const f of ["reel", "post", "story", "outro"])
        expect(temChave(idioma, `gosto.formato.${f}`), `${idioma}: ${f}`).toBe(
          true
        )
    }
  })

  it("valor novo de natureza ou de formato aparece como veio, sem quebrar", () => {
    expect(nomeDaNatureza("meme_ou_trend")).toBe("meme ou trend")
    expect(nomeDoFormato("carrossel")).toBe("carrossel")
  })

  it("as dimensões e os valores usam o que a Pesquisa já traduz", () => {
    expect(nomeDaDimensao("mecanismo")).toBe("Por que prende")
    expect(nomeDaDimensao("cta")).toBe("Chamada final")
    expect(nomeDoValor("dica_pratica")).toBe("dica prática")
    for (const idioma of IDIOMAS)
      for (const d of DIMENSOES)
        expect(
          temChave(idioma, `pesquisa.rotulo.dimensao.${d}`),
          `${idioma}: ${d}`
        ).toBe(true)
  })

  it("dimensão ou valor que a Pesquisa não conhece aparece como veio", () => {
    expect(nomeDaDimensao("tom_de_voz")).toBe("tom de voz")
    expect(nomeDoValor("valor_inedito")).toBe("valor inedito")
  })
})
