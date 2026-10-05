import { beforeAll, describe, expect, it } from "vitest"
import { carregarModulos } from "../../modulos"
import { proximaEtapa } from "./jobs/avancar"
import { caminhoDoConcorrente, destinosDaPagina, estadoDasEtapas, montarEtapas, type ConcorrenteDoMapa, type DadosDoFunil } from "./mapa"
import type { EstadoDoFunil, OpcoesDoFunil, StatusSinteseDoFunil } from "./schema"

const TUDO: OpcoesDoFunil = { concorrentes: 5, anuncios: true, anunciosPorConcorrente: 15, lerPaginas: true, sintese: true }
const SEM_DESTINOS = { checkout: [], whatsapp: [], redes: [] }
const pagina = (extra: Record<string, unknown> = {}) => ({ aberta: true, tipo: "venda_direta" as const, leitura: null, chamadaPrincipal: null, ...extra })

describe("caminho do concorrente (por código)", () => {
  it("lista os degraus que têm prova, sempre na ordem anúncio, página, checkout, WhatsApp, formulário e redes", () => {
    const destinos = { checkout: [{ plataforma: "Hotmart", url: "https://pay.hotmart.com/A" }], whatsapp: ["https://wa.me/5511999998888"], redes: [{ rede: "instagram", url: "https://instagram.com/x" }] }
    expect(caminhoDoConcorrente({ pagina: pagina({ tipo: "captura" }), destinos, anuncios: { total: 12 } })).toEqual(["anuncio", "pagina", "checkout", "whatsapp", "formulario", "redes"])
  })

  it("sem anúncios, sem página aberta e sem links, o caminho fica vazio", () => {
    expect(caminhoDoConcorrente({ pagina: null, destinos: SEM_DESTINOS, anuncios: null })).toEqual([])
    expect(caminhoDoConcorrente({ pagina: pagina({ aberta: false }), destinos: SEM_DESTINOS, anuncios: { total: 0 } })).toEqual([])
  })

  it("só página: o anúncio vem antes dela, e o checkout depois", () => {
    const destinos = { ...SEM_DESTINOS, checkout: [{ plataforma: "Kiwify", url: "https://pay.kiwify.com.br/B" }] }
    expect(caminhoDoConcorrente({ pagina: pagina(), destinos, anuncios: null })).toEqual(["pagina", "checkout"])
    expect(caminhoDoConcorrente({ pagina: pagina(), destinos, anuncios: { total: 3 } })).toEqual(["anuncio", "pagina", "checkout"])
  })

  it("o formulário aparece quando a página é de captura, quando a chamada principal é um formulário ou quando a leitura achou uma chamada para ele", () => {
    const so = (p: Record<string, unknown>) => caminhoDoConcorrente({ pagina: pagina(p), destinos: SEM_DESTINOS, anuncios: null })
    expect(so({ tipo: "captura" })).toEqual(["pagina", "formulario"])
    expect(so({ chamadaPrincipal: "formulario" })).toEqual(["pagina", "formulario"])
    expect(so({ leitura: { promessa: "", oferta: "", preco: "", secoes: [], chamadas: [{ texto: "Quero saber mais", destino: "formulario" }] } })).toEqual(["pagina", "formulario"])
    expect(so({ tipo: "venda_direta", chamadaPrincipal: "comprar" })).toEqual(["pagina"])
  })

  it("página que não abriu não conta nem como formulário, mesmo sendo do tipo captura", () => {
    expect(caminhoDoConcorrente({ pagina: pagina({ aberta: false, tipo: "captura" }), destinos: SEM_DESTINOS, anuncios: null })).toEqual([])
  })
})

describe("destinos da página", () => {
  it("vêm dos links que a varredura leu, com lista vazia no que falta", () => {
    expect(destinosDaPagina({ whatsapp: ["https://wa.me/1"], redes: [{ rede: "instagram", url: "https://instagram.com/a" }] })).toEqual({ checkout: [], whatsapp: ["https://wa.me/1"], redes: [{ rede: "instagram", url: "https://instagram.com/a" }] })
    expect(destinosDaPagina(null)).toEqual(SEM_DESTINOS)
    expect(destinosDaPagina({})).toEqual(SEM_DESTINOS)
  })
})

describe("andamento das etapas", () => {
  const estados = (estado: EstadoDoFunil, etapa: EstadoDoFunil | null = null, opcoes = TUDO, sinteseStatus: StatusSinteseDoFunil = "nenhuma") => estadoDasEtapas({ estado, etapa, sinteseStatus }, opcoes)

  it("funil em andamento: o que veio antes está pronto, a etapa atual anda e o resto espera", () => {
    expect(estados("varrendo")).toEqual({ buscando: "pronta", varrendo: "andando", lendo: "pendente", anuncios: "pendente", sintetizando: "pendente" })
    expect(estados("anuncios")).toEqual({ buscando: "pronta", varrendo: "pronta", lendo: "pronta", anuncios: "andando", sintetizando: "pendente" })
    expect(estados("criado")).toEqual({ buscando: "pendente", varrendo: "pendente", lendo: "pendente", anuncios: "pendente", sintetizando: "pendente" })
  })

  it("etapa desligada é pulada em qualquer estado", () => {
    const opcoes = { ...TUDO, lerPaginas: false, sintese: false }
    expect(estados("anuncios", null, opcoes)).toEqual({ buscando: "pronta", varrendo: "pronta", lendo: "pulada", anuncios: "andando", sintetizando: "pulada" })
    expect(estados("pronto", null, opcoes)).toEqual({ buscando: "pronta", varrendo: "pronta", lendo: "pulada", anuncios: "pronta", sintetizando: "pulada" })
  })

  it("funil pronto: tudo pronto, e a síntese pulada por falta de concorrentes aparece como pulada", () => {
    expect(Object.values(estados("pronto"))).toEqual(["pronta", "pronta", "pronta", "pronta", "pronta"])
    expect(estados("pronto", null, TUDO, "pulada").sintetizando).toBe("pulada")
  })

  it("funil que falhou: a etapa onde parou é a que falhou", () => {
    expect(estados("falhou", "varrendo")).toEqual({ buscando: "pronta", varrendo: "falhou", lendo: "pendente", anuncios: "pendente", sintetizando: "pendente" })
    expect(estados("falhou", "criado").buscando).toBe("pendente")
  })

  it("funil cancelado: o que já foi feito fica pronto, e a etapa onde parou volta a pendente", () => {
    expect(estados("cancelado", "lendo")).toEqual({ buscando: "pronta", varrendo: "pronta", lendo: "pendente", anuncios: "pendente", sintetizando: "pendente" })
  })
})

describe("próxima etapa", () => {
  it("segue a ordem e pula o que a pessoa desligou", () => {
    expect(proximaEtapa("varrendo", TUDO)).toBe("lendo")
    expect(proximaEtapa("lendo", TUDO)).toBe("anuncios")
    expect(proximaEtapa("anuncios", TUDO)).toBe("sintetizando")
    expect(proximaEtapa("sintetizando", TUDO)).toBe("pronto")
    expect(proximaEtapa("varrendo", { ...TUDO, lerPaginas: false })).toBe("anuncios")
    expect(proximaEtapa("varrendo", { ...TUDO, lerPaginas: false, anuncios: false })).toBe("sintetizando")
    expect(proximaEtapa("varrendo", { ...TUDO, lerPaginas: false, anuncios: false, sintese: false })).toBe("pronto")
    expect(proximaEtapa("lendo", { ...TUDO, anuncios: false, sintese: false })).toBe("pronto")
  })
})

describe("etapas do andamento, com o que cada uma já fez", () => {
  beforeAll(async () => {
    await carregarModulos(["pesquisa", "funil"])
  })

  const concorrente = (indice: number, extra: Partial<ConcorrenteDoMapa> = {}): ConcorrenteDoMapa => ({ id: `c${indice}`, indice, dominio: `site${indice}.com.br`, posicao: indice, pagina: null, destinos: SEM_DESTINOS, anuncios: null, caminho: [], ...extra })
  const aberta = (statusLeitura: "varrida" | "lida" | "falhou", aberta = true) => ({ id: "p", url: "https://x.com", titulo: "", tipo: null, statusLeitura, erro: null, aberta, leitura: null, precos: [], sinalDeCompra: false, temCaptura: false, capturaUrl: null, chamadaPrincipal: null })

  it("diz quantas páginas abriram, quantas foram lidas e quantos concorrentes têm anúncios", () => {
    const dados: DadosDoFunil = {
      busca: { status: "buscado", erro: null, resultados: 30 },
      concorrentes: [
        concorrente(1, { pagina: aberta("lida"), anuncios: { pedidoId: "a", status: "coletado", erro: null, total: 4, ativos: 3, diasDoMaisAntigo: 90, formatos: { video: 1, imagem: 3, carrossel: 0 }, destinoMaisComum: "x.com/y" } }),
        concorrente(2, { pagina: aberta("varrida"), anuncios: { pedidoId: "b", status: "falhou", erro: "nenhum anúncio", total: 0, ativos: 0, diasDoMaisAntigo: null, formatos: { video: 0, imagem: 0, carrossel: 0 }, destinoMaisComum: null } }),
        concorrente(3, { pagina: aberta("falhou", false) }),
      ],
    }
    const etapas = montarEtapas(dados, { id: "f", buscaId: "b", estado: "anuncios", etapa: "anuncios", sinteseStatus: "nenhuma", opcoes: TUDO })
    expect(etapas.map((e) => [e.id, e.estado])).toEqual([["buscando", "pronta"], ["varrendo", "pronta"], ["lendo", "pronta"], ["anuncios", "andando"], ["sintetizando", "pendente"]])
    expect(etapas[0]!.detalhe).toBe("3 concorrentes escolhidos (até 5).")
    expect(etapas[1]!.detalhe).toBe("2 de 3 páginas abertas. (1 não abriram.)")
    expect(etapas[2]!.detalhe).toBe("1 de 2 páginas lidas.")
    expect(etapas[3]!.detalhe).toBe("1 de 3 concorrentes com anúncios na Meta.")
    expect(etapas.every((e) => e.rotulo.length > 0)).toBe(true)
  })

  it("uma busca que falhou mostra o erro dela na primeira etapa", () => {
    const dados: DadosDoFunil = { busca: { status: "falhou", erro: "Sem crédito no Apify.", resultados: 30 }, concorrentes: [] }
    const etapas = montarEtapas(dados, { id: "f", buscaId: "b", estado: "falhou", etapa: "buscando", sinteseStatus: "nenhuma", opcoes: TUDO })
    expect(etapas[0]).toMatchObject({ id: "buscando", estado: "falhou", detalhe: "Sem crédito no Apify." })
  })
})
