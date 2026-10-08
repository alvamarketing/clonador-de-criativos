import { beforeAll, describe, expect, it } from "vitest"
import { carregarModulos } from "../../modulos"
import { proximaEtapa } from "./jobs/avancar"
import { caminhoDoConcorrente, destinosDaPagina, estadoDasEtapas, montarEtapas, type CandidatoDoFunil, type ConcorrenteDoMapa, type DadosDoFunil } from "./mapa"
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

describe("andamento das etapas do modo anuncios", () => {
  const ANUNCIOS: OpcoesDoFunil = { ...TUDO, modo: "anuncios", anunciosNaBusca: 100, cruzarComGoogle: true }
  const estados = (estado: EstadoDoFunil, etapa: EstadoDoFunil | null = null, opcoes = ANUNCIOS, sinteseStatus: StatusSinteseDoFunil = "nenhuma") => estadoDasEtapas({ estado, etapa, sinteseStatus }, opcoes)

  it("as etapas do modo são colhendo, aguardando, varrendo, lendo, cruzando e sintetizando, e `escolhendo` é parte de colhendo", () => {
    expect(estados("colhendo")).toEqual({ colhendo: "andando", aguardando: "pendente", varrendo: "pendente", lendo: "pendente", cruzando: "pendente", sintetizando: "pendente" })
    expect(estados("escolhendo").colhendo).toBe("andando")
    expect(estados("criado")).toEqual({ colhendo: "pendente", aguardando: "pendente", varrendo: "pendente", lendo: "pendente", cruzando: "pendente", sintetizando: "pendente" })
  })

  it("na pausa, a busca de anúncios está pronta e a escolha anda", () => {
    expect(estados("aguardando")).toEqual({ colhendo: "pronta", aguardando: "andando", varrendo: "pendente", lendo: "pendente", cruzando: "pendente", sintetizando: "pendente" })
    expect(estados("cruzando")).toEqual({ colhendo: "pronta", aguardando: "pronta", varrendo: "pronta", lendo: "pronta", cruzando: "andando", sintetizando: "pendente" })
  })

  it("etapa desligada é pulada, e o funil pronto fecha tudo (a síntese pulada continua pulada)", () => {
    const opcoes = { ...ANUNCIOS, lerPaginas: false, cruzarComGoogle: false }
    expect(estados("varrendo", null, opcoes)).toEqual({ colhendo: "pronta", aguardando: "pronta", varrendo: "andando", lendo: "pulada", cruzando: "pulada", sintetizando: "pendente" })
    expect(Object.values(estados("pronto"))).toEqual(["pronta", "pronta", "pronta", "pronta", "pronta", "pronta"])
    expect(estados("pronto", null, ANUNCIOS, "pulada").sintetizando).toBe("pulada")
  })

  it("funil que falhou ou foi cancelado: a etapa onde parou falha ou volta a pendente, e `escolhendo` conta como colhendo", () => {
    expect(estados("falhou", "colhendo")).toMatchObject({ colhendo: "falhou", aguardando: "pendente" })
    expect(estados("falhou", "escolhendo")).toMatchObject({ colhendo: "falhou" })
    expect(estados("falhou", "cruzando")).toMatchObject({ lendo: "pronta", cruzando: "falhou", sintetizando: "pendente" })
    expect(estados("cancelado", "aguardando")).toEqual({ colhendo: "pronta", aguardando: "pendente", varrendo: "pendente", lendo: "pendente", cruzando: "pendente", sintetizando: "pendente" })
  })

  it("o modo google continua com as cinco etapas dele, mesmo com `modo` escrito", () => {
    expect(Object.keys(estados("varrendo", null, { ...TUDO, modo: "google" }))).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
  })
})

describe("próxima etapa do modo anuncios", () => {
  const ANUNCIOS: OpcoesDoFunil = { ...TUDO, modo: "anuncios", anunciosNaBusca: 100, cruzarComGoogle: true }

  it("depois de varrer vêm a leitura, o cruzamento e a síntese, pulando o que a pessoa desligou", () => {
    expect(proximaEtapa("varrendo", ANUNCIOS)).toBe("lendo")
    expect(proximaEtapa("lendo", ANUNCIOS)).toBe("cruzando")
    expect(proximaEtapa("cruzando", ANUNCIOS)).toBe("sintetizando")
    expect(proximaEtapa("sintetizando", ANUNCIOS)).toBe("pronto")
    expect(proximaEtapa("varrendo", { ...ANUNCIOS, lerPaginas: false })).toBe("cruzando")
    expect(proximaEtapa("varrendo", { ...ANUNCIOS, lerPaginas: false, cruzarComGoogle: false })).toBe("sintetizando")
    expect(proximaEtapa("lendo", { ...ANUNCIOS, cruzarComGoogle: false, sintese: false })).toBe("pronto")
    // sem a opção, o cruzamento está ligado
    const { cruzarComGoogle: _, ...semOpcao } = ANUNCIOS
    expect(proximaEtapa("lendo", semOpcao)).toBe("cruzando")
  })
})

describe("etapas do andamento do modo anuncios, com o que cada uma já fez", () => {
  beforeAll(async () => {
    await carregarModulos(["pesquisa", "funil"])
  })

  const ANUNCIOS: OpcoesDoFunil = { ...TUDO, modo: "anuncios", anunciosNaBusca: 100, cruzarComGoogle: true }
  const METRICAS = { criativosAtivos: 4, criativoDias: 400, sustentados90: 2, maisAntigoDias: 200, copias: 4, distribuicao: { ate30: 1, de31a90: 1, de91a180: 1, de181a365: 1, acima365: 0 }, formatos: { video: 1, imagem: 3, carrossel: 0 } }
  const candidato = (posicao: number): CandidatoDoFunil => ({ id: `k${posicao}`, posicao, anuncianteId: `${posicao}`, nome: `Anunciante ${posicao}`, pageUrl: null, escolhido: true, metricas: METRICAS, entrada: { tipo: "pagina", url: `https://site${posicao}.com.br/`, dominio: `site${posicao}.com.br` } })
  const concorrente = (indice: number, extra: Partial<ConcorrenteDoMapa> = {}): ConcorrenteDoMapa => ({ id: `c${indice}`, indice, dominio: `site${indice}.com.br`, posicao: indice, pagina: null, destinos: SEM_DESTINOS, anuncios: null, caminho: [], ...extra })
  const funil = (estado: EstadoDoFunil, extra: Partial<Parameters<typeof montarEtapas>[1]> = {}) => ({ id: "f", buscaId: "b", estado, etapa: estado, sinteseStatus: "nenhuma" as const, opcoes: ANUNCIOS, ...extra })

  it("diz quantos anúncios e anunciantes a Meta devolveu, e na pausa pede a escolha", () => {
    const dados: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "coletado", erro: null, anuncios: 87, anunciantes: 23 }, candidatos: [candidato(1), candidato(2)] }
    const etapas = montarEtapas(dados, funil("aguardando"))
    expect(etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "andando"], ["varrendo", "pendente"], ["lendo", "pendente"], ["cruzando", "pendente"], ["sintetizando", "pendente"]])
    expect(etapas[0]!.detalhe).toBe("87 anúncios no ar de 23 anunciantes.")
    expect(etapas[1]!.detalhe).toBe("Escolha quem entra no funil e confirme.")
    expect(etapas.every((e) => e.rotulo.length > 0 && !e.rotulo.startsWith("funil."))).toBe(true)
  })

  it("enquanto a Meta coleta e quando o pedido falha, a primeira etapa diz o que acontece", () => {
    const coletando: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "coletando", erro: null, anuncios: 0, anunciantes: 0 } }
    expect(montarEtapas(coletando, funil("colhendo"))[0]).toMatchObject({ id: "colhendo", estado: "andando", detalhe: "Buscando os anúncios na Meta." })
    const falhou: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "falhou", erro: "Sem crédito no Apify.", anuncios: 0, anunciantes: 0 } }
    expect(montarEtapas(falhou, funil("falhou", { etapa: "colhendo" }))[0]).toMatchObject({ estado: "falhou", detalhe: "Sem crédito no Apify." })
  })

  it("depois da confirmação, conta as páginas abertas só de quem tem página, e diz quantos entram sem página", () => {
    const pagina = (statusLeitura: "varrida" | "lida" | "falhou", aberta = true) => ({ id: "p", url: "https://x.com", titulo: "", tipo: null, statusLeitura, erro: null, aberta, leitura: null, precos: [], sinalDeCompra: false, temCaptura: false, capturaUrl: null, chamadaPrincipal: null })
    const dados: DadosDoFunil = {
      busca: null,
      candidatos: [candidato(1), candidato(2), candidato(3), candidato(4)],
      concorrentes: [concorrente(1, { pagina: pagina("lida") }), concorrente(2, { pagina: pagina("varrida") }), concorrente(3), concorrente(4)],
    }
    const etapas = montarEtapas(dados, funil("lendo"))
    expect(etapas[1]!.detalhe).toBe("4 concorrentes escolhidos de 4 anunciantes.")
    expect(etapas[2]!.detalhe).toBe("2 de 2 páginas abertas. (2 sem página: WhatsApp ou checkout.)")
    expect(etapas[3]!.detalhe).toBe("1 de 2 páginas lidas.")
  })

  it("o cruzamento conta quem aparece no Google (anúncio pago ou posição) e mostra a busca em andamento", () => {
    const buscando: DadosDoFunil = { busca: null, concorrentes: [concorrente(1), concorrente(2)], candidatos: [candidato(1), candidato(2)], cruzamento: { status: "buscando", erro: null } }
    expect(montarEtapas(buscando, funil("cruzando"))[4]).toMatchObject({ id: "cruzando", estado: "andando", detalhe: "Buscando no Google." })
    const pronto: DadosDoFunil = {
      busca: null,
      candidatos: [candidato(1), candidato(2), candidato(3)],
      concorrentes: [concorrente(1, { google: { anunciosPagos: true, posicao: null } }), concorrente(2, { google: { anunciosPagos: false, posicao: 4 } }), concorrente(3, { google: { anunciosPagos: false, posicao: null } })],
      cruzamento: { status: "buscado", erro: null },
    }
    expect(montarEtapas(pronto, funil("sintetizando"))[4]).toMatchObject({ estado: "pronta", detalhe: "2 de 3 concorrentes aparecem no Google." })
    // o cruzamento que falhou não derruba o funil: ele segue, e a etapa conta como pulada, com o motivo
    const falhou: DadosDoFunil = { busca: null, concorrentes: [concorrente(1), concorrente(2)], candidatos: [candidato(1), candidato(2)], cruzamento: { status: "falhou", erro: "Sem crédito no Apify." } }
    expect(montarEtapas(falhou, funil("sintetizando"))[4]).toMatchObject({ id: "cruzando", estado: "pulada", detalhe: "O cruzamento com o Google falhou e foi pulado." })
    expect(montarEtapas(falhou, funil("pronto"))[4]).toMatchObject({ estado: "pulada" })
    expect(montarEtapas(falhou, funil("cruzando"))[4]).toMatchObject({ estado: "andando", detalhe: "O cruzamento com o Google falhou e foi pulado." })
  })

  it("com o cruzamento desligado a etapa é pulada, e o modo google segue com as cinco etapas de sempre", () => {
    const etapas = montarEtapas({ busca: null, concorrentes: [] }, funil("varrendo", { opcoes: { ...ANUNCIOS, cruzarComGoogle: false } }))
    expect(etapas.find((e) => e.id === "cruzando")).toMatchObject({ estado: "pulada", detalhe: "" })
    expect(montarEtapas({ busca: null, concorrentes: [] }, { id: "f", buscaId: null, estado: "criado", etapa: null, sinteseStatus: "nenhuma", opcoes: TUDO }).map((e) => e.id)).toEqual(["buscando", "varrendo", "lendo", "anuncios", "sintetizando"])
  })
})

describe("modo pessoa: etapas, rótulos e o que cada uma já fez", () => {
  beforeAll(async () => {
    await carregarModulos(["pesquisa", "funil"])
  })

  const PESSOA: OpcoesDoFunil = { ...TUDO, modo: "pessoa", estudarAnuncios: false, anunciosNaBusca: 50, anunciante: { id: "738424242687707", nome: "Pedro Sobral - CST" } }
  const METRICAS = { criativosAtivos: 4, criativoDias: 400, sustentados90: 2, maisAntigoDias: 200, copias: 4, distribuicao: { ate30: 1, de31a90: 1, de91a180: 1, de181a365: 1, acima365: 0 }, formatos: { video: 1, imagem: 3, carrossel: 0 } }
  const candidato = (posicao: number): CandidatoDoFunil => ({ id: `k${posicao}`, posicao, anuncianteId: "738424242687707", nome: `go.pedrosobral.com.br/oferta-${posicao}`, pageUrl: null, escolhido: true, metricas: METRICAS, entrada: { tipo: "pagina", url: `https://go.pedrosobral.com.br/oferta-${posicao}`, dominio: "go.pedrosobral.com.br" } })
  const concorrente = (indice: number, extra: Partial<ConcorrenteDoMapa> = {}): ConcorrenteDoMapa => ({ id: `c${indice}`, indice, dominio: `go.pedrosobral.com.br/oferta-${indice}`, posicao: indice, pagina: null, destinos: SEM_DESTINOS, anuncios: null, caminho: [], ...extra })
  const funil = (estado: EstadoDoFunil, extra: Partial<Parameters<typeof montarEtapas>[1]> = {}) => ({ id: "f", buscaId: "b", estado, etapa: estado, sinteseStatus: "nenhuma" as const, opcoes: PESSOA, ...extra })

  it("as etapas são seis, e quatro mudam de nome: a colheita é da página, a escolha é de ofertas, o Google é dos anúncios e a comparação escreve o resumo", () => {
    const etapas = montarEtapas({ busca: null, concorrentes: [] }, funil("criado"))
    expect(etapas.map((e) => [e.id, e.rotulo])).toEqual([
      ["colhendo", "Anúncios ativos da página"],
      ["aguardando", "Escolha das ofertas"],
      ["varrendo", "Abertura das páginas"],
      ["lendo", "Leitura das páginas"],
      ["cruzando", "Anúncios do Google"],
      ["sintetizando", "Resumo executivo"],
    ])
    // o modo anuncios continua com os nomes e as etapas dele
    expect(montarEtapas({ busca: null, concorrentes: [] }, funil("criado", { opcoes: { ...PESSOA, modo: "anuncios" } })).map((e) => e.rotulo)).toEqual(["Anúncios da Meta pela palavra", "Escolha dos concorrentes", "Abertura das páginas", "Leitura das páginas", "Cruzamento com o Google", "Comparação dos funis"])
  })

  it("diz quantos anúncios a página tem, e na pausa pede a escolha das ofertas", () => {
    const dados: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "coletado", erro: null, anuncios: 48, anunciantes: 1 }, candidatos: [candidato(1), candidato(2)] }
    const etapas = montarEtapas(dados, funil("aguardando"))
    expect(etapas.map((e) => [e.id, e.estado])).toEqual([["colhendo", "pronta"], ["aguardando", "andando"], ["varrendo", "pendente"], ["lendo", "pendente"], ["cruzando", "pulada"], ["sintetizando", "pendente"]])
    expect(etapas[0]!.detalhe).toBe("48 anúncios ativos da página.")
    expect(etapas[1]!.detalhe).toBe("Escolha as ofertas que entram no mapa e confirme.")
    const coletando: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "coletando", erro: null, anuncios: 0, anunciantes: 0 } }
    expect(montarEtapas(coletando, funil("colhendo"))[0]).toMatchObject({ estado: "andando", detalhe: "Buscando os anúncios da página na Meta." })
    const falhou: DadosDoFunil = { busca: null, concorrentes: [], colheita: { pedidoId: "p", status: "falhou", erro: "Essa página não tem anúncios ativos agora", anuncios: 0, anunciantes: 0 } }
    expect(montarEtapas(falhou, funil("falhou", { etapa: "colhendo" }))[0]).toMatchObject({ estado: "falhou", detalhe: "Essa página não tem anúncios ativos agora" })
  })

  it("depois da confirmação conta as ofertas escolhidas de todas, as páginas abertas só de quem tem página, e as sem página", () => {
    const aberta = { id: "p", url: "https://x.com", titulo: "", tipo: null, statusLeitura: "lida" as const, erro: null, aberta: true, leitura: null, precos: [], sinalDeCompra: false, temCaptura: false, capturaUrl: null, chamadaPrincipal: null }
    const dados: DadosDoFunil = { busca: null, candidatos: [1, 2, 3, 4, 5].map(candidato), concorrentes: [concorrente(1, { pagina: aberta }), concorrente(2, { pagina: { ...aberta, statusLeitura: "varrida" } }), concorrente(3)] }
    const etapas = montarEtapas(dados, funil("lendo"))
    expect(etapas[1]!.detalhe).toBe("3 ofertas escolhidas de 5.")
    expect(etapas[2]!.detalhe).toBe("2 de 2 páginas abertas. (1 sem página: WhatsApp ou checkout.)")
    expect(etapas[3]!.detalhe).toBe("1 de 2 páginas lidas.")
  })

  it("depois de ler vem o Google, se foi pedido, e depois o resumo; sem ele a etapa é pulada, e o funil pronto fecha todas", () => {
    expect(proximaEtapa("lendo", PESSOA)).toBe("sintetizando")
    const comGoogle = { ...PESSOA, cruzarComGoogle: true }
    expect(proximaEtapa("lendo", comGoogle)).toBe("cruzando")
    expect(proximaEtapa("varrendo", { ...comGoogle, lerPaginas: false, estudarAnuncios: false })).toBe("cruzando")
    expect(proximaEtapa("cruzando", comGoogle)).toBe("sintetizando")
    expect(proximaEtapa("cruzando", { ...comGoogle, sintese: false })).toBe("pronto")
    expect(Object.values(estadoDasEtapas({ estado: "pronto", etapa: null, sinteseStatus: "pronta" }, comGoogle))).toEqual(["pronta", "pronta", "pronta", "pronta", "pronta", "pronta"])
    expect(proximaEtapa("varrendo", { ...PESSOA, lerPaginas: false })).toBe("sintetizando")
    expect(proximaEtapa("sintetizando", PESSOA)).toBe("pronto")
    expect(proximaEtapa("lendo", { ...PESSOA, sintese: false })).toBe("pronto")
    expect(Object.values(estadoDasEtapas({ estado: "pronto", etapa: null, sinteseStatus: "pronta" }, PESSOA))).toEqual(["pronta", "pronta", "pronta", "pronta", "pulada", "pronta"])
    expect(estadoDasEtapas({ estado: "falhou", etapa: "escolhendo", sinteseStatus: "nenhuma" }, PESSOA)).toMatchObject({ colhendo: "falhou", aguardando: "pendente" })
  })

  it("o Google diz quantas ofertas têm anúncios lá; se nenhum domínio respondeu, a etapa conta como pulada e o detalhe avisa", () => {
    const comGoogle = { ...PESSOA, cruzarComGoogle: true }
    const transparencia = (status: "ok" | "sem_anuncios" | "falhou", anuncios = 0) => ({ anunciosPagos: false, posicao: null, transparencia: { status, dominio: "marca.com.br", anuncios, maisAntigoDias: null, formatos: { texto: 0, imagem: 0, video: 0, outros: 0 }, anunciantes: [], url: "https://adstransparency.google.com/?region=BR&domain=marca.com.br" } })
    const buscando = montarEtapas({ busca: null, candidatos: [candidato(1)], concorrentes: [concorrente(1)] }, funil("cruzando", { opcoes: comGoogle })).find((e) => e.id === "cruzando")!
    expect(buscando).toMatchObject({ estado: "andando", detalhe: "Consultando o Google." })
    const mistas: DadosDoFunil = { busca: null, candidatos: [1, 2, 3].map(candidato), concorrentes: [concorrente(1, { google: transparencia("ok", 12) }), concorrente(2, { google: transparencia("sem_anuncios") }), concorrente(3, { google: transparencia("falhou") })] }
    expect(montarEtapas(mistas, funil("sintetizando", { opcoes: comGoogle })).find((e) => e.id === "cruzando")).toMatchObject({ estado: "pronta", detalhe: "1 de 3 ofertas com anúncios no Google." })
    const semResposta: DadosDoFunil = { busca: null, candidatos: [candidato(1)], concorrentes: [concorrente(1, { google: transparencia("falhou") })] }
    expect(montarEtapas(semResposta, funil("sintetizando", { opcoes: comGoogle })).find((e) => e.id === "cruzando")).toMatchObject({ estado: "pulada", detalhe: "O Google não respondeu: o funil seguiu sem os anúncios dele." })
  })

  it("o formulário que a leitura viu é um degrau do caminho, mesmo quando a chamada principal é outra", () => {
    const leitura = { promessa: "", oferta: "", preco: "", secoes: [], chamadas: [{ texto: "Ver o curso", destino: "compra" }], formulario: { campos: ["Nome", "E-mail"], botao: "Quero entrar" } }
    expect(caminhoDoConcorrente({ pagina: pagina({ leitura }), destinos: SEM_DESTINOS, anuncios: { total: 3 } })).toEqual(["anuncio", "pagina", "formulario"])
    const { formulario: _, ...semFormulario } = leitura
    expect(caminhoDoConcorrente({ pagina: pagina({ leitura: semFormulario }), destinos: SEM_DESTINOS, anuncios: { total: 3 } })).toEqual(["anuncio", "pagina"])
  })
})
