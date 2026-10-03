import type {
  Formato,
  Perfil,
  PerfilResumo,
  Publicacao,
  TrechoAnatomia,
} from "@/lib/types"
import { mixPorFormato } from "@/lib/analise"

/**
 * Dados de exemplo, 100% fictícios. É o que o app mostra no modo demonstração,
 * sem nenhuma chave configurada. A geração é determinística: o mesmo número
 * sempre produz as mesmas publicações.
 */

function semente(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const GANCHOS: Record<string, string[]> = {
  "gancho: pergunta": [
    "Você ainda coa café desse jeito?",
    "Quanto custa de verdade um café especial?",
    "Por que o seu café sempre sai amargo?",
  ],
  "gancho: antes e depois": [
    "Esse era o balcão há um ano. Olha agora.",
    "O mesmo grão, dois preparos, dois mundos.",
  ],
  "gancho: dado surpreendente": [
    "90% do café vendido no Brasil é torrado escuro demais.",
    "A diferença de 4 graus que muda todo o sabor.",
  ],
  "gancho: bastidor": [
    "Hoje a torra começou às 5 da manhã.",
    "O que acontece depois que o grão chega aqui.",
  ],
}

const EXTRAS_FALA = [
  "fala: rosto na câmera",
  "fala: texto na tela",
  "fala: voz em off",
]
const CTAS = ["cta: comentar", "cta: salvar", "cta: link na bio"]
const EFEITO: Record<string, number> = {
  "gancho: pergunta": 9,
  "gancho: antes e depois": 11,
  "gancho: dado surpreendente": 5,
  "gancho: bastidor": -4,
  "fala: rosto na câmera": 7,
  "fala: texto na tela": 1,
  "fala: voz em off": -3,
  "cta: comentar": 6,
  "cta: salvar": 3,
  "cta: link na bio": -8,
}

function anatomia(
  formato: Formato,
  gancho: string,
  cta: string,
  dur: number,
  slides: number
): TrechoAnatomia[] {
  const textoCta =
    cta === "cta: comentar"
      ? "Convida a comentar o preparo preferido."
      : cta === "cta: salvar"
        ? "Pede para salvar o passo a passo."
        : "Manda procurar o link na bio."
  if (formato === "video") {
    const m = (s: number) => `0:${String(Math.round(s)).padStart(2, "0")}`
    return [
      { t: `${m(0)} a ${m(2)}`, tipo: "gancho", texto: gancho },
      {
        t: `${m(2)} a ${m(dur * 0.6)}`,
        tipo: "desenvolvimento",
        texto: "Mostra o preparo em planos curtos, com legenda na tela.",
      },
      {
        t: `${m(dur * 0.6)} a ${m(dur * 0.85)}`,
        tipo: "prova",
        texto: "Prova o resultado: o primeiro gole e a reação.",
      },
      { t: `${m(dur * 0.85)} a ${m(dur)}`, tipo: "cta", texto: textoCta },
    ]
  }
  if (formato === "carrossel") {
    return [
      { t: "Slide 1", tipo: "gancho", texto: gancho },
      {
        t: `Slides 2 a ${Math.max(2, slides - 2)}`,
        tipo: "desenvolvimento",
        texto: "Um passo por slide, com uma frase e uma imagem.",
      },
      {
        t: `Slide ${slides - 1}`,
        tipo: "prova",
        texto: "Resultado final lado a lado com o ponto de partida.",
      },
      { t: `Slide ${slides}`, tipo: "cta", texto: textoCta },
    ]
  }
  return [
    { t: "Imagem", tipo: "gancho", texto: gancho },
    { t: "Legenda", tipo: "cta", texto: textoCta },
  ]
}

function gerarPublicacoes(seed: number, total: number): Publicacao[] {
  const rnd = semente(seed)
  const pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
  const base = new Date("2026-09-28T12:00:00Z").getTime()
  const grupos = Object.keys(GANCHOS)
  const lista: Publicacao[] = []

  for (let i = 0; i < total; i++) {
    const r = rnd()
    const formato: Formato =
      r < 0.5 ? "video" : r < 0.75 ? "carrossel" : "imagem"
    const grupo = pick(grupos)
    const gancho = pick(GANCHOS[grupo])
    const cta = pick(CTAS)
    const rotulos = [grupo, cta]
    if (formato === "video") rotulos.push(pick(EXTRAS_FALA))

    const efeito = rotulos.reduce((s, r2) => s + (EFEITO[r2] ?? 0), 0)
    const bonusFormato =
      formato === "video" ? 5 : formato === "carrossel" ? 2 : -6
    const nota = Math.max(
      12,
      Math.min(97, Math.round(52 + efeito + bonusFormato + (rnd() - 0.5) * 16))
    )
    const escala = 0.6 + (nota / 100) * 1.4
    const curtidas = Math.round((180 + rnd() * 520) * escala)
    const comentarios = Math.round((6 + rnd() * 40) * escala)
    const dur = formato === "video" ? 14 + Math.round(rnd() * 34) : undefined
    const slides =
      formato === "carrossel" ? 5 + Math.round(rnd() * 5) : undefined

    lista.push({
      id: `p${seed}-${i + 1}`,
      formato,
      publicadoEm: new Date(
        base - i * 86_400_000 * (1 + rnd() * 1.6)
      ).toISOString(),
      legenda: `${gancho} Conta nos comentários como você prepara o seu.`,
      resumo:
        formato === "video"
          ? "Vídeo curto que abre com a promessa e mostra o preparo até o primeiro gole."
          : formato === "carrossel"
            ? "Sequência de slides que ensina um passo por vez e fecha com o resultado."
            : "Imagem única com uma frase forte e a legenda que continua a ideia.",
      gancho,
      rotulos,
      nota,
      curtidas,
      comentarios,
      alcance:
        formato === "video"
          ? Math.round((6000 + rnd() * 30000) * escala)
          : null,
      duracaoSeg: dur ?? null,
      slides: slides ?? null,
      matiz: 205 + Math.round(rnd() * 70),
      anatomia: anatomia(formato, gancho, cta, dur ?? 0, slides ?? 0),
    })
  }
  return lista
}

const perfis: Perfil[] = [
  {
    id: "demo-cafe-brasa",
    usuario: "cafe.brasa.exemplo",
    nome: "Café Brasa (exemplo)",
    plataforma: "instagram",
    seguidores: 48_200,
    coletadoEm: "2026-09-29T09:30:00Z",
    custoUsd: 0.13,
    exemplo: true,
    publicacoes: gerarPublicacoes(7, 30),
  },
  {
    id: "demo-studio-pilates",
    usuario: "studio.pilates.exemplo",
    nome: "Studio Pilates (exemplo)",
    plataforma: "instagram",
    seguidores: 12_900,
    coletadoEm: "2026-09-27T16:10:00Z",
    custoUsd: 0.09,
    exemplo: true,
    publicacoes: gerarPublicacoes(21, 20),
  },
  {
    id: "demo-loja-plantas",
    usuario: "loja.plantas.exemplo",
    nome: "Loja de Plantas (exemplo)",
    plataforma: "instagram",
    seguidores: 31_400,
    coletadoEm: "2026-09-25T11:00:00Z",
    custoUsd: 0.11,
    exemplo: true,
    publicacoes: gerarPublicacoes(33, 24),
  },
]

export const perfisDemo = perfis

export function resumoDe(p: Perfil): PerfilResumo {
  const { publicacoes, ...resto } = p
  const notas = publicacoes
    .map((x) => x.nota)
    .filter((n): n is number => n !== null)
  const notaMedia = notas.length
    ? notas.reduce((s, n) => s + n, 0) / notas.length
    : null
  const mix = mixPorFormato(publicacoes).map(({ formato, pct }) => ({
    formato,
    pct,
  }))
  return {
    ...resto,
    totalPublicacoes: publicacoes.length,
    lidas: publicacoes.length,
    notaMedia,
    mix,
  }
}
