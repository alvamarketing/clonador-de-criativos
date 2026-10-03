import { describe, expect, it } from "vitest"
import { redeDe } from "./index"
import { limparUsuarioFacebook, normalizarFacebook } from "./facebook"
import { limparUsuarioTiktok, normalizarTiktok } from "./tiktok"
import { contagemTexto, dataRelativa, duracaoEmSegundos } from "./util"
import { limparUsuarioYoutube, normalizarYoutube } from "./youtube"

// Linhas no formato que cada ator publica no próprio README (conferido em 3 de outubro de 2026).
const AGORA = new Date("2026-10-03T12:00:00Z")

describe("util", () => {
  it("lê datas relativas, durações e contagens em texto", () => {
    expect(dataRelativa("6 days ago", AGORA)?.toISOString()).toBe("2026-09-27T12:00:00.000Z")
    expect(dataRelativa("Streamed 2 weeks ago", AGORA)?.toISOString()).toBe("2026-09-19T12:00:00.000Z")
    expect(dataRelativa("ontem", AGORA)).toBeNull()
    expect(duracaoEmSegundos("5:13")).toBe(313)
    expect(duracaoEmSegundos("1:02:03")).toBe(3723)
    expect(duracaoEmSegundos("ao vivo")).toBeNull()
    expect(contagemTexto("1.2K subscribers")).toBe(1200)
    expect(contagemTexto("3,4 mi")).toBe(3_400_000)
    expect(contagemTexto("1,234")).toBe(1234)
    expect(contagemTexto("852")).toBe(852)
    expect(contagemTexto(852)).toBe(852)
    expect(contagemTexto("sem número")).toBeNull()
  })
})

describe("nome da conta em cada rede", () => {
  it("TikTok", () => {
    expect(limparUsuarioTiktok("@apifytech")).toBe("apifytech")
    expect(limparUsuarioTiktok("https://www.tiktok.com/@apify.tech/video/123")).toBe("apify.tech")
    expect(limparUsuarioTiktok("a")).toBeNull()
    expect(limparUsuarioTiktok("nome com espaço")).toBeNull()
  })
  it("Facebook", () => {
    expect(limparUsuarioFacebook("https://www.facebook.com/cern")).toBe("cern")
    expect(limparUsuarioFacebook("facebook.com/pg/cern/posts")).toBe("cern")
    expect(limparUsuarioFacebook("https://www.facebook.com/profile.php?id=100064792144187")).toBe("100064792144187")
    expect(limparUsuarioFacebook("cern")).toBe("cern")
    expect(limparUsuarioFacebook("https://www.facebook.com/groups/123")).toBeNull()
  })
  it("YouTube", () => {
    expect(limparUsuarioYoutube("https://www.youtube.com/@Apify")).toBe("Apify")
    expect(limparUsuarioYoutube("@Apify")).toBe("Apify")
    expect(limparUsuarioYoutube("https://www.youtube.com/channel/UCTgwcoeGGKmZ3zzCXN2qo_A")).toBe("UCTgwcoeGGKmZ3zzCXN2qo_A")
    expect(limparUsuarioYoutube("https://www.youtube.com/c/Apify")).toBe("Apify")
    expect(limparUsuarioYoutube("!!")).toBeNull()
  })
  it("o Instagram segue como era", () => {
    expect(redeDe("instagram").limparUsuario("https://instagram.com/pedrosobral/")).toBe("pedrosobral")
  })
  it("o endereço do perfil de cada rede", () => {
    expect(redeDe("tiktok").urlDoPerfil("apifytech")).toBe("https://www.tiktok.com/@apifytech")
    expect(redeDe("facebook").urlDoPerfil("cern")).toBe("https://www.facebook.com/cern")
    expect(redeDe("facebook").urlDoPerfil("100064792144187")).toBe("https://www.facebook.com/profile.php?id=100064792144187")
    expect(redeDe("youtube").urlDoPerfil("Apify")).toBe("https://www.youtube.com/@Apify")
    expect(redeDe("youtube").urlDoPerfil("UCTgwcoeGGKmZ3zzCXN2qo_A")).toBe("https://www.youtube.com/channel/UCTgwcoeGGKmZ3zzCXN2qo_A")
  })
})

describe("TikTok", () => {
  const linha = {
    id: "7353646097262202145",
    text: "Hi, we are Apify #fyp",
    createTimeISO: "2024-04-03T14:22:40.000Z",
    authorMeta: { name: "apifytech", nickName: "Apify", avatar: "https://p16-sign-useast2a.tiktokcdn.com/a.jpeg", fans: 852 },
    diggCount: 120,
    commentCount: 8,
    playCount: 5400,
    shareCount: 3,
    videoMeta: { duration: 31, coverUrl: "https://p16-sign.tiktokcdn.com/cover.jpeg" },
    webVideoUrl: "https://www.tiktok.com/@apifytech/video/7353646097262202145",
    mediaUrls: ["https://api.apify.com/v2/key-value-stores/x/records/video-1.mp4"],
  }

  it("lê vídeo, números, foto e seguidores, e marca que dá para ler o arquivo", () => {
    const r = normalizarTiktok([linha])
    expect(r.erros).toEqual([])
    expect(r.conta).toEqual({ nome: "Apify", fotoUrl: "https://p16-sign-useast2a.tiktokcdn.com/a.jpeg", seguidores: 852 })
    const [p] = r.publicacoes
    expect(p).toMatchObject({
      externoId: "7353646097262202145",
      formato: "video",
      curtidas: 120,
      comentarios: 8,
      alcance: 5400,
      duracaoSeg: 31,
      capaUrl: "https://p16-sign.tiktokcdn.com/cover.jpeg",
      videoUrl: "https://api.apify.com/v2/key-value-stores/x/records/video-1.mp4",
      lerPossivel: true,
    })
    expect(p!.publicadoEm?.toISOString()).toBe("2024-04-03T14:22:40.000Z")
  })

  it("sem arquivo de vídeo a publicação fica sem leitura, e erro do ator vira mensagem", () => {
    const sem = normalizarTiktok([{ ...linha, mediaUrls: [] }])
    expect(sem.publicacoes[0]).toMatchObject({ videoUrl: null, lerPossivel: false })
    const erro = normalizarTiktok([{ url: "https://www.tiktok.com/@x", input: "x", error: "Profile is private", errorCode: "PROFILE_PRIVATE" }])
    expect(erro.publicacoes).toEqual([])
    expect(erro.erros).toEqual(["Profile is private"])
  })

  it("ignora linha repetida, sem id ou que não é objeto", () => {
    expect(normalizarTiktok([linha, linha, { text: "sem id" }, null, "x", 3]).publicacoes).toHaveLength(1)
  })
})

describe("Facebook", () => {
  const post = {
    postId: "1315686150601111",
    pageName: "cern",
    url: "https://www.facebook.com/cern/posts/pfbid02tCuZ",
    time: "2026-01-20T13:00:05.000Z",
    user: { name: "CERN", profilePic: "https://scontent-lga3-3.xx.fbcdn.net/foto.jpg" },
    text: "What can you do with 380 million Higgs bosons?",
    likes: 146,
    comments: 3,
    shares: 27,
    media: [{ __typename: "Photo", photo_image: { uri: "https://scontent.xx.fbcdn.net/a.jpg" }, thumbnail: "https://scontent.xx.fbcdn.net/t.jpg" }],
  }

  it("lê imagem, números, foto da página e nome", () => {
    const r = normalizarFacebook([post])
    expect(r.conta).toMatchObject({ nome: "CERN", fotoUrl: "https://scontent-lga3-3.xx.fbcdn.net/foto.jpg", seguidores: null })
    expect(r.publicacoes[0]).toMatchObject({ formato: "imagem", curtidas: 146, comentarios: 3, capaUrl: "https://scontent.xx.fbcdn.net/a.jpg", lerPossivel: true })
  })

  it("várias fotos viram carrossel, e vídeo sem arquivo fica sem leitura", () => {
    const duas = normalizarFacebook([{ ...post, media: [post.media[0], { photo_image: { uri: "https://scontent.xx.fbcdn.net/b.jpg" } }] }]).publicacoes[0]!
    expect(duas).toMatchObject({ formato: "carrossel", slides: 2 })
    expect(duas.laminasUrls).toHaveLength(2)
    const video = normalizarFacebook([{ ...post, media: [{ __typename: "Video", thumbnail: "https://scontent.xx.fbcdn.net/t.jpg" }] }]).publicacoes[0]!
    expect(video).toMatchObject({ formato: "video", videoUrl: null, lerPossivel: false, capaUrl: "https://scontent.xx.fbcdn.net/t.jpg" })
    const comArquivo = normalizarFacebook([{ ...post, media: [{ __typename: "Video", playable_url: "https://video.xx.fbcdn.net/v.mp4", thumbnail: "https://scontent.xx.fbcdn.net/t.jpg" }] }]).publicacoes[0]!
    expect(comArquivo).toMatchObject({ formato: "video", videoUrl: "https://video.xx.fbcdn.net/v.mp4", lerPossivel: true })
  })
})

describe("YouTube", () => {
  const video = {
    id: "kwWeUpLAG0I",
    title: "How to Scrape Facebook Reels",
    duration: "5:13",
    channelName: "Apify",
    date: "6 days ago",
    url: "https://www.youtube.com/watch?v=kwWeUpLAG0I",
    viewCount: 402,
    likes: 20,
    commentsCount: 2,
    numberOfSubscribers: "1.2K subscribers",
    type: "video",
    thumbnailUrl: "https://i9.ytimg.com/vi/kwWeUpLAG0I/hqdefault.jpg",
  }

  it("lê título, visualizações, duração, data aproximada, canal e inscritos; vídeo do YouTube não é lido por IA", () => {
    const r = normalizarYoutube([video], AGORA)
    expect(r.conta).toMatchObject({ nome: "Apify", seguidores: 1200 })
    expect(r.publicacoes[0]).toMatchObject({
      externoId: "kwWeUpLAG0I",
      formato: "video",
      legenda: "How to Scrape Facebook Reels",
      alcance: 402,
      curtidas: 20,
      comentarios: 2,
      duracaoSeg: 313,
      capaUrl: "https://i9.ytimg.com/vi/kwWeUpLAG0I/hqdefault.jpg",
      lerPossivel: false,
    })
    expect(r.publicacoes[0]!.publicadoEm?.toISOString()).toBe("2026-09-27T12:00:00.000Z")
  })

  it("aceita data ISO e devolve o erro do canal que não existe", () => {
    expect(normalizarYoutube([{ ...video, date: "2026-05-01T00:00:00.000Z" }], AGORA).publicacoes[0]!.publicadoEm?.toISOString()).toBe("2026-05-01T00:00:00.000Z")
    expect(normalizarYoutube([{ url: "x", input: "x", error: "CHANNEL_DOES_NOT_EXIST", note: "Channel does not exist" }]).erros).toEqual(["CHANNEL_DOES_NOT_EXIST: Channel does not exist"])
  })
})

describe("estimativa de custo", () => {
  it("cada rede cobra do seu jeito, e atualização com filtro de data custa um pouco mais onde o ator cobra por isso", () => {
    expect(redeDe("youtube").estimar(10, false)).toEqual({ coletaUsd: 0.013, leituraUsd: 0, totalUsd: 0.013 })
    expect(redeDe("tiktok").estimar(10, false).coletaUsd).toBeCloseTo(0.043, 4)
    expect(redeDe("tiktok").estimar(10, true).coletaUsd).toBeCloseTo(0.056, 4)
    expect(redeDe("facebook").estimar(10, false).coletaUsd).toBeCloseTo(0.051, 4)
    expect(redeDe("facebook").estimar(10, true).coletaUsd).toBeCloseTo(0.071, 4)
    // Instagram: posts + início + a coleta de seguidores e foto
    expect(redeDe("instagram").estimar(10, false).coletaUsd).toBeCloseTo(10 * 0.0027 + 0.001 + 0.0026, 4)
    for (const id of ["instagram", "tiktok", "facebook", "youtube"] as const) {
      const e = redeDe(id).estimar(20, false)
      expect(e.totalUsd).toBeCloseTo(e.coletaUsd + e.leituraUsd, 4)
    }
  })
})
