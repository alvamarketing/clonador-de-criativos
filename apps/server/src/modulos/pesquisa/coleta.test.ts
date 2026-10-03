import { describe, expect, it } from "vitest"
import { limparUsuario, normalizarLinha, normalizarLinhas } from "./coleta"

const video = {
  shortCode: "Abc_123-x",
  type: "Video",
  url: "https://www.instagram.com/p/Abc_123-x/",
  caption: "Legenda de exemplo",
  likesCount: 100,
  commentsCount: 5,
  videoPlayCount: 5000,
  videoViewCount: 3000,
  videoDuration: 29.6,
  videoUrl: "https://scontent.cdninstagram.com/v/video.mp4",
  displayUrl: "https://scontent.cdninstagram.com/v/capa.jpg",
  timestamp: "2026-09-28T12:00:00.000Z",
  ownerFullName: "Perfil de Exemplo",
}

describe("normalizarLinha", () => {
  it("lê um vídeo e usa as reproduções como alcance", () => {
    const c = normalizarLinha(video)!
    expect(c.formato).toBe("video")
    expect(c.alcance).toBe(5000)
    expect(c.duracaoSeg).toBe(30)
    expect(c.curtidas).toBe(100)
    expect(c.videoUrl).toContain("video.mp4")
    expect(c.nomeDoDono).toBe("Perfil de Exemplo")
  })

  it("cai para visualizações quando as reproduções são zero", () => {
    expect(normalizarLinha({ ...video, videoPlayCount: 0 })!.alcance).toBe(3000)
  })

  it("trata curtida escondida (-1) como sem número, não como zero", () => {
    expect(normalizarLinha({ ...video, likesCount: -1 })!.curtidas).toBeNull()
  })

  it("junta as lâminas do carrossel na ordem, com no máximo 10 e só https", () => {
    const imagens = Array.from({ length: 12 }, (_, i) => `https://a.cdninstagram.com/${i}.jpg`)
    const c = normalizarLinha({ shortCode: "C2", type: "Sidecar", images: [...imagens, "http://x.com/inseguro.jpg"] })!
    expect(c.laminasUrls).toHaveLength(10)
    expect(c.laminasUrls[0]).toContain("/0.jpg")
    expect(c.laminasUrls.every((u) => u.startsWith("https://"))).toBe(true)
  })

  it("usa as publicações filhas quando não há lista de imagens", () => {
    const c = normalizarLinha({
      shortCode: "C3",
      type: "Sidecar",
      childPosts: [{ displayUrl: "https://a.fbcdn.net/1.jpg" }, { displayUrl: "https://a.fbcdn.net/2.jpg" }, null],
    })!
    expect(c.laminasUrls).toEqual(["https://a.fbcdn.net/1.jpg", "https://a.fbcdn.net/2.jpg"])
    expect(c.slides).toBe(2)
  })

  it("lê carrossel e imagem sem alcance", () => {
    const carrossel = normalizarLinha({ shortCode: "C1", type: "Sidecar", slidesTotal: 7, images: ["https://a.cdninstagram.com/1.jpg"] })!
    expect(carrossel.formato).toBe("carrossel")
    expect(carrossel.slides).toBe(7)
    expect(carrossel.alcance).toBeNull()
    expect(normalizarLinha({ shortCode: "I1", type: "Image", displayUrl: "https://a.fbcdn.net/i.jpg" })!.formato).toBe("imagem")
  })

  it("recusa identificador estranho, que poderia virar caminho de arquivo", () => {
    expect(normalizarLinha({ shortCode: "../etc/passwd", type: "Video" })).toBeNull()
    expect(normalizarLinha({ shortCode: "", type: "Video" })).toBeNull()
    expect(normalizarLinha("texto solto")).toBeNull()
  })

  it("ignora endereço que não é https", () => {
    const c = normalizarLinha({ ...video, videoUrl: "http://x.com/v.mp4", displayUrl: "javascript:alert(1)" })!
    expect(c.videoUrl).toBeNull()
    expect(c.capaUrl).toBeNull()
  })

  it("tira repetidos", () => {
    expect(normalizarLinhas([video, video, { ...video, shortCode: "Outro1" }])).toHaveLength(2)
  })
})

describe("limparUsuario", () => {
  it("aceita arroba, nome puro e endereço do perfil", () => {
    expect(limparUsuario("@perfil.exemplo")).toBe("perfil.exemplo")
    expect(limparUsuario("  perfil_1 ")).toBe("perfil_1")
    expect(limparUsuario("https://www.instagram.com/perfil.exemplo/")).toBe("perfil.exemplo")
  })
  it("recusa o que não é nome de perfil", () => {
    expect(limparUsuario("não é perfil")).toBeNull()
    expect(limparUsuario("a".repeat(31))).toBeNull()
    expect(limparUsuario("")).toBeNull()
  })
})
