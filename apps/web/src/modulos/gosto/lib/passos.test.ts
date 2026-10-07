import { describe, expect, it } from "vitest"
import {
  algoRodando,
  chaveDoLoteGuardado,
  escopoInicial,
  escoposDeSeguidores,
  faltaClassificar,
  lerLoteGuardado,
  loteDoPedido,
  passoPrincipal,
  passosPendentes,
  porcentagemDoProgresso,
  progressoDaClassificacao,
  progressoDeSeguidores,
  proximoLote,
  situacaoDoConvite,
  textoDoLoteGuardado,
  trabalhosEmAndamento,
} from "./passos"
import type { EstadoGosto } from "./types"

function estado(extra: {
  resumo?: Partial<EstadoGosto["resumo"]>
  classificacao?: Partial<EstadoGosto["classificacao"]>
  trabalhando?: Partial<EstadoGosto["trabalhando"]>
}): Pick<EstadoGosto, "resumo" | "classificacao" | "trabalhando"> {
  return {
    resumo: {
      contas: 453,
      interesse: 0,
      relacao: 0,
      ignorar: 0,
      semDecisao: 453,
      comSugestao: 0,
      comSeguidores: 0,
      semSeguidoresLidos: 453,
      recorrentesSemSeguidores: 139,
      acompanhadas: 0,
      interesseSemAcompanhar: 0,
      ...extra.resumo,
    },
    classificacao: { elegiveis: 800, feitos: 0, ...extra.classificacao },
    trabalhando: {
      seguidores: false,
      classificacao: false,
      ...extra.trabalhando,
    },
  }
}

describe("o próximo passo", () => {
  it("primeiro ler os seguidores, depois classificar o conteúdo", () => {
    const e = estado({})
    expect(passosPendentes(e)).toEqual(["seguidores", "classificacao"])
    expect(passoPrincipal(e)).toBe("seguidores")
  })

  it("com os seguidores lidos, o próximo é classificar", () => {
    const e = estado({
      resumo: { semSeguidoresLidos: 0, recorrentesSemSeguidores: 0 },
    })
    expect(passosPendentes(e)).toEqual(["classificacao"])
    expect(passoPrincipal(e)).toBe("classificacao")
  })

  it("com tudo feito, não há passo pendente nem destaque", () => {
    const e = estado({
      resumo: { semSeguidoresLidos: 0, recorrentesSemSeguidores: 0 },
      classificacao: { elegiveis: 800, feitos: 800 },
    })
    expect(passosPendentes(e)).toEqual([])
    expect(passoPrincipal(e)).toBeNull()
  })

  it("sobrando só contas que aparecem uma vez, o destaque vai para a classificação, e depois dela, para ninguém", () => {
    const soAvulsas = {
      resumo: { semSeguidoresLidos: 2, recorrentesSemSeguidores: 0 },
    }
    const e = estado(soAvulsas)
    expect(passosPendentes(e)).toEqual(["seguidores", "classificacao"])
    expect(passoPrincipal(e)).toBe("classificacao")
    const feita = estado({
      ...soAvulsas,
      classificacao: { elegiveis: 800, feitos: 800 },
    })
    expect(passosPendentes(feita)).toEqual(["seguidores"])
    expect(passoPrincipal(feita)).toBeNull()
  })

  it("enquanto algo roda, nenhum passo ganha destaque", () => {
    const e = estado({ trabalhando: { seguidores: true } })
    expect(algoRodando(e)).toBe(true)
    expect(passoPrincipal(e)).toBeNull()
    expect(trabalhosEmAndamento(e)).toEqual(["seguidores"])
    expect(
      trabalhosEmAndamento(
        estado({ trabalhando: { seguidores: true, classificacao: true } })
      )
    ).toEqual(["seguidores", "classificacao"])
  })

  it("quanto falta classificar nunca fica negativo", () => {
    expect(
      faltaClassificar(estado({ classificacao: { elegiveis: 10, feitos: 4 } }))
    ).toBe(6)
    expect(
      faltaClassificar(estado({ classificacao: { elegiveis: 10, feitos: 12 } }))
    ).toBe(0)
  })
})

describe("o escopo da leitura de seguidores", () => {
  it("com recorrentes e outras contas, oferece as duas, as recorrentes primeiro", () => {
    const r = { semSeguidoresLidos: 453, recorrentesSemSeguidores: 139 }
    expect(escoposDeSeguidores(r)).toEqual(["recorrentes", "todas"])
    expect(escopoInicial(r)).toBe("recorrentes")
  })

  it("quando as recorrentes são todas as que faltam, só há uma escolha", () => {
    expect(
      escoposDeSeguidores({
        semSeguidoresLidos: 20,
        recorrentesSemSeguidores: 20,
      })
    ).toEqual(["todas"])
  })

  it("sem recorrentes, a escolha é todas", () => {
    const r = { semSeguidoresLidos: 40, recorrentesSemSeguidores: 0 }
    expect(escoposDeSeguidores(r)).toEqual(["todas"])
    expect(escopoInicial(r)).toBe("todas")
  })

  it("sem nada por ler, não há escolha", () => {
    expect(
      escoposDeSeguidores({
        semSeguidoresLidos: 0,
        recorrentesSemSeguidores: 0,
      })
    ).toEqual([])
  })
})

describe("o andamento", () => {
  it("o total é a quantidade da estimativa, não o `tarefas` da resposta (que conta lotes de até 50 contas)", () => {
    // A pessoa viu "139 contas" na estimativa; o POST respondeu 3 tarefas (3 lotes). A tela mostra "0 de 139", e não "0 de 3".
    const lote = loteDoPedido(
      { quantidade: 139, semAntes: 453 },
      { tarefas: 3 }
    )
    expect(lote).toEqual({ total: 139, semAntes: 453 })
    expect(progressoDeSeguidores(lote, 453)).toEqual({ feitos: 0, total: 139 })
    // O primeiro lote de 50 contas termina: 50 de 139. Depois sobe pela queda de `semSeguidoresLidos`, até o total.
    expect(progressoDeSeguidores(lote, 403)).toEqual({ feitos: 50, total: 139 })
    expect(progressoDeSeguidores(lote, 353)).toEqual({
      feitos: 100,
      total: 139,
    })
    expect(progressoDeSeguidores(lote, 314)).toEqual({
      feitos: 139,
      total: 139,
    })
  })

  it("sem nada enfileirado (tarefas zero: as contas já estavam num lote ativo) ou sem contas, não abre lote novo", () => {
    expect(
      loteDoPedido({ quantidade: 139, semAntes: 453 }, { tarefas: 0 })
    ).toBeNull()
    expect(
      loteDoPedido({ quantidade: 0, semAntes: 453 }, { tarefas: 3 })
    ).toBeNull()
  })

  it("nunca passa do total nem fica negativo", () => {
    const lote = { total: 50, semAntes: 100 }
    expect(progressoDeSeguidores(lote, 10)).toEqual({ feitos: 50, total: 50 })
    expect(progressoDeSeguidores(lote, 120)).toEqual({ feitos: 0, total: 50 })
  })

  it("sem o lote (a página abriu com a leitura rodando) ou com lote vazio, não há contagem verdadeira", () => {
    expect(progressoDeSeguidores(null, 300)).toBeNull()
    expect(progressoDeSeguidores({ total: 0, semAntes: 300 }, 300)).toBeNull()
  })

  it("a classificação é feitos de elegíveis", () => {
    expect(progressoDaClassificacao({ elegiveis: 800, feitos: 120 })).toEqual({
      feitos: 120,
      total: 800,
    })
    expect(progressoDaClassificacao({ elegiveis: 10, feitos: 12 })).toEqual({
      feitos: 10,
      total: 10,
    })
  })

  it("a porcentagem é inteira, de 0 a 100, e total zero dá zero", () => {
    expect(porcentagemDoProgresso({ feitos: 42, total: 139 })).toBe(30)
    expect(porcentagemDoProgresso({ feitos: 139, total: 139 })).toBe(100)
    expect(porcentagemDoProgresso({ feitos: 5, total: 0 })).toBe(0)
  })
})

describe("o lote guardado", () => {
  const lote = { total: 139, semAntes: 453 }

  it("some quando a leitura para, e continua quando começa ou não muda", () => {
    expect(proximoLote(lote, { rodandoAntes: true, rodando: false })).toBeNull()
    expect(proximoLote(lote, { rodandoAntes: false, rodando: true })).toBe(lote)
    expect(proximoLote(lote, { rodandoAntes: true, rodando: true })).toBe(lote)
    expect(proximoLote(lote, { rodandoAntes: false, rodando: false })).toBe(
      lote
    )
    expect(proximoLote(null, { rodandoAntes: false, rodando: true })).toBeNull()
  })

  it("é guardado por projeto e volta igual depois de recarregar a página", () => {
    expect(chaveDoLoteGuardado("p1")).not.toBe(chaveDoLoteGuardado("p2"))
    expect(chaveDoLoteGuardado("p1")).toContain("p1")
    expect(chaveDoLoteGuardado(null)).toBeTruthy()
    expect(lerLoteGuardado(textoDoLoteGuardado(lote))).toEqual(lote)
  })

  it("texto estragado, vazio ou com números sem sentido não vira lote", () => {
    for (const ruim of [
      null,
      "",
      "não é json",
      "null",
      "[]",
      '{"total":"139","semAntes":453}',
      '{"total":0,"semAntes":453}',
      '{"total":139,"semAntes":-1}',
      '{"total":139}',
      '{"total":1e999,"semAntes":3}',
    ])
      expect(lerLoteGuardado(ruim), String(ruim)).toBeNull()
  })

  it("o andamento sai do que foi guardado: recarregar a página com a leitura rodando continua em 'N de M'", () => {
    const guardado = lerLoteGuardado(textoDoLoteGuardado(lote))
    expect(progressoDeSeguidores(guardado, 403)).toEqual({
      feitos: 50,
      total: 139,
    })
  })
})

describe("o convite da aba Meu gosto", () => {
  it("base sem item com legenda: diz que não há o que classificar, esteja ou não rodando", () => {
    expect(
      situacaoDoConvite({ elegiveis: 0, rodando: false, botaoNaFaixa: true })
    ).toBe("sem_legenda")
    expect(
      situacaoDoConvite({ elegiveis: 0, rodando: true, botaoNaFaixa: true })
    ).toBe("sem_legenda")
  })

  it("com legenda e a classificação rodando, mostra o andamento", () => {
    expect(
      situacaoDoConvite({ elegiveis: 40, rodando: true, botaoNaFaixa: false })
    ).toBe("rodando")
  })

  it("com legenda e o botão na faixa, convida a classificar", () => {
    expect(
      situacaoDoConvite({ elegiveis: 40, rodando: false, botaoNaFaixa: true })
    ).toBe("classificar")
  })

  it("com legenda mas sem botão na faixa, não aponta para um botão que não existe", () => {
    expect(
      situacaoDoConvite({ elegiveis: 40, rodando: false, botaoNaFaixa: false })
    ).toBe("sem_botao")
  })
})
