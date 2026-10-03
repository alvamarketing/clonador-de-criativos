import { describe, expect, it } from "vitest"
import { formatarTaxa, redeDe, REDES } from "./redes"

describe("nome da conta em cada rede (as mesmas regras do servidor)", () => {
  const limpar = (rede: string, texto: string) => redeDe(rede).limpar(texto)

  it("Instagram e TikTok aceitam @, nome e endereço", () => {
    expect(limpar("instagram", "https://instagram.com/pedrosobral/")).toBe("pedrosobral")
    expect(limpar("instagram", "@pedro.sobral")).toBe("pedro.sobral")
    expect(limpar("tiktok", "https://www.tiktok.com/@apify.tech/video/1")).toBe("apify.tech")
    expect(limpar("tiktok", "a")).toBeNull()
  })

  it("Facebook aceita página, endereço e id numérico, e recusa grupo", () => {
    expect(limpar("facebook", "https://www.facebook.com/cern")).toBe("cern")
    expect(limpar("facebook", "https://www.facebook.com/profile.php?id=100064792144187")).toBe("100064792144187")
    expect(limpar("facebook", "https://www.facebook.com/groups/123")).toBeNull()
  })

  it("YouTube aceita @canal, endereço e id do canal", () => {
    expect(limpar("youtube", "https://www.youtube.com/@Apify")).toBe("Apify")
    expect(limpar("youtube", "UCTgwcoeGGKmZ3zzCXN2qo_A")).toBe("UCTgwcoeGGKmZ3zzCXN2qo_A")
    expect(limpar("youtube", "!!")).toBeNull()
  })

  it("rede desconhecida cai no Instagram, e as quatro redes têm exemplo e ícone", () => {
    expect(redeDe("orkut").id).toBe("instagram")
    for (const r of REDES) {
      expect(r.exemplo.length).toBeGreaterThan(3)
      expect(r.icone).toBeTruthy()
    }
  })
})

describe("taxa de engajamento na tela", () => {
  it("mostra com casas conforme o tamanho, no idioma", () => {
    expect(formatarTaxa(0.034, "pt-BR")).toBe("3,4%")
    expect(formatarTaxa(0.034, "en-US")).toBe("3.4%")
    expect(formatarTaxa(0.15, "pt-BR")).toBe("15%")
    expect(formatarTaxa(0, "pt-BR")).toBe("0,0%")
    expect(formatarTaxa(null, "pt-BR")).toBeNull()
  })
})
