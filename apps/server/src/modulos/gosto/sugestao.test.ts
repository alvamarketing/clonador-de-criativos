import { describe, expect, it } from "vitest"
import { calcularPontos, PESOS, totalDeInteracoes } from "./pontos"
import { classeEfetiva, sinaisDaConta, sugerirClasse, type EntradaDaSugestao } from "./sugestao"

const base: EntradaDaSugestao = { seguidores: null, verificada: null, empresa: null, contagens: {}, classificados: 0, pessoais: 0 }
const com = (parte: Partial<EntradaDaSugestao>): EntradaDaSugestao => ({ ...base, ...parte })
const motivosDe = (e: EntradaDaSugestao) => sinaisDaConta(e).map((s) => `${s.motivo}:${s.pontos}`)

describe("pontos por interação", () => {
  it("os pesos do desenho", () => {
    expect(PESOS).toEqual({ salvo: 3, comentario: 2.5, curtida: 2, story_curtido: 1.5, visto: 1, post_visto: 0.5, video_assistido: 0.5 })
  })

  it("os pontos da conta são a soma dos pesos, em duas casas", () => {
    expect(calcularPontos({})).toBe(0)
    expect(calcularPontos({ salvo: 1, curtida: 1 })).toBe(5)
    expect(calcularPontos({ curtida: 18, salvo: 1, story_curtido: 79, comentario: 3 })).toBe(18 * 2 + 3 + 79 * 1.5 + 3 * 2.5)
    expect(calcularPontos({ visto: 3, post_visto: 1, video_assistido: 1 })).toBe(4)
    expect(calcularPontos({ story_curtido: 1 })).toBe(1.5)
  })

  it("o total de interações soma todos os tipos", () => {
    expect(totalDeInteracoes({ curtida: 2, salvo: 1, comentario: 4 })).toBe(7)
    expect(totalDeInteracoes({})).toBe(0)
  })
})

describe("sinais da sugestão", () => {
  it("poucos seguidores: abaixo de 1.000, 5.000 e 20.000 vale +3, +2 e +1, e cada limite é exclusivo", () => {
    expect(motivosDe(com({ seguidores: 0 }))).toEqual(["poucos_seguidores:3"])
    expect(motivosDe(com({ seguidores: 999 }))).toEqual(["poucos_seguidores:3"])
    expect(motivosDe(com({ seguidores: 1000 }))).toEqual(["poucos_seguidores:2"])
    expect(motivosDe(com({ seguidores: 4999 }))).toEqual(["poucos_seguidores:2"])
    expect(motivosDe(com({ seguidores: 5000 }))).toEqual(["poucos_seguidores:1"])
    expect(motivosDe(com({ seguidores: 19_999 }))).toEqual(["poucos_seguidores:1"])
    expect(motivosDe(com({ seguidores: 20_000 }))).toEqual([])
    expect(motivosDe(com({ seguidores: 99_999 }))).toEqual([])
  })

  it("muitos seguidores: 100.000 vale -2 e 1.000.000 vale -3 (não se somam)", () => {
    expect(motivosDe(com({ seguidores: 100_000 }))).toEqual(["muitos_seguidores:-2"])
    expect(motivosDe(com({ seguidores: 999_999 }))).toEqual(["muitos_seguidores:-2"])
    expect(motivosDe(com({ seguidores: 1_000_000 }))).toEqual(["muitos_seguidores:-3"])
  })

  it("seguidor desconhecido não dá sinal de seguidores", () => {
    expect(motivosDe(com({ seguidores: null }))).toEqual([])
  })

  it("verificada vale -2 e conta de negócio vale -1; falso e desconhecido não valem nada", () => {
    expect(motivosDe(com({ verificada: true }))).toEqual(["verificada:-2"])
    expect(motivosDe(com({ empresa: true }))).toEqual(["conta_de_negocio:-1"])
    expect(motivosDe(com({ verificada: false, empresa: false }))).toEqual([])
    expect(motivosDe(com({ verificada: null, empresa: null }))).toEqual([])
  })

  it("curte os stories: ao menos 5 stories e ao menos 3 vezes as curtidas mais os salvos", () => {
    expect(motivosDe(com({ contagens: { story_curtido: 5 } }))).toEqual(["curte_os_stories:2"])
    expect(motivosDe(com({ contagens: { story_curtido: 4 } }))).toEqual([])
    expect(motivosDe(com({ contagens: { story_curtido: 6, curtida: 2 } }))).toEqual(["curte_os_stories:2"])
    expect(motivosDe(com({ contagens: { story_curtido: 6, curtida: 1, salvo: 1 } }))).toEqual(["curte_os_stories:2"])
    expect(motivosDe(com({ contagens: { story_curtido: 5, curtida: 2 } }))).toEqual([])
    expect(motivosDe(com({ contagens: { story_curtido: 9, curtida: 2, salvo: 2 } }))).toEqual(["salvou_conteudo:-2"])
  })

  it("você comentou: ao menos um comentário e seguidores abaixo de 20.000 (ou desconhecidos)", () => {
    expect(motivosDe(com({ contagens: { comentario: 1 } }))).toEqual(["voce_comentou:1"])
    expect(motivosDe(com({ contagens: { comentario: 1 }, seguidores: 19_999 }))).toEqual(["poucos_seguidores:1", "voce_comentou:1"])
    expect(motivosDe(com({ contagens: { comentario: 1 }, seguidores: 20_000 }))).toEqual([])
    expect(motivosDe(com({ contagens: { comentario: 0 } }))).toEqual([])
  })

  it("conteúdo pessoal: 2 classificados ou mais e 50% ou mais de relato pessoal", () => {
    expect(motivosDe(com({ classificados: 2, pessoais: 1 }))).toEqual(["conteudo_pessoal:3"])
    expect(motivosDe(com({ classificados: 2, pessoais: 2 }))).toEqual(["conteudo_pessoal:3"])
    expect(motivosDe(com({ classificados: 3, pessoais: 1 }))).toEqual([])
    expect(motivosDe(com({ classificados: 1, pessoais: 1 }))).toEqual([])
  })

  it("conteúdo profissional: 3 classificados ou mais e até 10% de relato pessoal", () => {
    expect(motivosDe(com({ classificados: 3, pessoais: 0 }))).toEqual(["conteudo_profissional:-1"])
    expect(motivosDe(com({ classificados: 10, pessoais: 1 }))).toEqual(["conteudo_profissional:-1"])
    expect(motivosDe(com({ classificados: 10, pessoais: 2 }))).toEqual([])
    expect(motivosDe(com({ classificados: 2, pessoais: 0 }))).toEqual([])
  })

  it("salvou conteúdo: dois salvos ou mais valem -2", () => {
    expect(motivosDe(com({ contagens: { salvo: 1 } }))).toEqual([])
    expect(motivosDe(com({ contagens: { salvo: 2 } }))).toEqual(["salvou_conteudo:-2"])
  })
})

describe("sugerirClasse", () => {
  it("soma 3 ou mais sugere relação; soma -1 ou menos sugere interesse; no meio não sugere", () => {
    expect(sugerirClasse(com({ seguidores: 500 })).sugestao).toBe("relacao") // +3
    expect(sugerirClasse(com({ seguidores: 3000 })).sugestao).toBeNull() // +2
    expect(sugerirClasse(com({ seguidores: 10_000 })).sugestao).toBeNull() // +1
    expect(sugerirClasse(com({})).sugestao).toBeNull() // 0, sem nenhum sinal
    expect(sugerirClasse(com({ empresa: true })).sugestao).toBe("interesse") // -1
    expect(sugerirClasse(com({ seguidores: 3000, contagens: { comentario: 1 } })).sugestao).toBe("relacao") // +2 +1
  })

  it("sem nenhum sinal, nada: sem sugestão, sem motivos e pontuação zero", () => {
    expect(sugerirClasse(base)).toEqual({ sugestao: null, motivos: [], pontuacao: 0 })
  })

  it("os motivos são só os que apontam para a sugestão, na ordem do desenho", () => {
    const r = sugerirClasse(com({ seguidores: 800, contagens: { story_curtido: 12, comentario: 1 }, empresa: true }))
    // +3 poucos_seguidores, -1 conta_de_negocio, +2 curte_os_stories, +1 voce_comentou = 5
    expect(r).toEqual({ sugestao: "relacao", motivos: ["poucos_seguidores", "curte_os_stories", "voce_comentou"], pontuacao: 5 })
    const interesse = sugerirClasse(com({ seguidores: 2_300_000, verificada: true, empresa: true, contagens: { salvo: 3 }, classificados: 4, pessoais: 0 }))
    // -3 -2 -1 -1 -2 = -9
    expect(interesse).toEqual({ sugestao: "interesse", motivos: ["muitos_seguidores", "verificada", "conta_de_negocio", "conteudo_profissional", "salvou_conteudo"], pontuacao: -9 })
  })

  it("um sinal contrário pode empatar a conta no meio, e aí não há sugestão", () => {
    // +3 (poucos seguidores) -1 (negócio) = +2: nem relação, nem interesse
    expect(sugerirClasse(com({ seguidores: 500, empresa: true }))).toEqual({ sugestao: null, motivos: [], pontuacao: 2 })
  })

  it("conta de pessoa conhecida: poucos seguidores, curte os stories e o conteúdo é pessoal", () => {
    const r = sugerirClasse(com({ seguidores: 320, contagens: { story_curtido: 30, curtida: 4 }, classificados: 4, pessoais: 3 }))
    expect(r.sugestao).toBe("relacao")
    expect(r.motivos).toEqual(["poucos_seguidores", "curte_os_stories", "conteudo_pessoal"])
  })
})

describe("classe efetiva", () => {
  it("a decisão da pessoa vence a sugestão, e sem nenhuma das duas não há classe", () => {
    expect(classeEfetiva("ignorar", "interesse")).toBe("ignorar")
    expect(classeEfetiva("relacao", "interesse")).toBe("relacao")
    expect(classeEfetiva(null, "interesse")).toBe("interesse")
    expect(classeEfetiva(null, "relacao")).toBe("relacao")
    expect(classeEfetiva(null, null)).toBeNull()
  })
})
