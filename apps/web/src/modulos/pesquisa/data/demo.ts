import type {
  Formato,
  Perfil,
  PerfilResumo,
  Publicacao,
  TrechoAnatomia,
} from "@/modulos/pesquisa/lib/types"
import { t } from "@/lib/i18n"
import { mixPorFormato } from "@/modulos/pesquisa/lib/analise"

/**
 * Dados de exemplo, 100% fictícios. É o que o app mostra no modo demonstração,
 * sem nenhuma chave configurada. A geração é determinística: o mesmo número
 * sempre produz as mesmas publicações. Os textos vêm do dicionário na hora de
 * montar, por isso a lista de perfis é uma função (e não uma constante): assim
 * os exemplos saem no idioma da tela.
 */

function semente(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let z = Math.imul(a ^ (a >>> 15), 1 | a)
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296
  }
}

/** Os rótulos ("grupo: valor") são identificadores: o texto que a pessoa lê vem de rotuloLegivel. Cada gancho guarda a chave do texto. */
const GANCHOS: Record<string, string[]> = {
  "gancho: pergunta": [
    "pesquisa.exemplo.gancho.pergunta1",
    "pesquisa.exemplo.gancho.pergunta2",
    "pesquisa.exemplo.gancho.pergunta3",
  ],
  "gancho: antes_e_depois": [
    "pesquisa.exemplo.gancho.antesDepois1",
    "pesquisa.exemplo.gancho.antesDepois2",
  ],
  "gancho: dado_surpreendente": [
    "pesquisa.exemplo.gancho.dado1",
    "pesquisa.exemplo.gancho.dado2",
  ],
  "gancho: bastidor": [
    "pesquisa.exemplo.gancho.bastidor1",
    "pesquisa.exemplo.gancho.bastidor2",
  ],
}

const EXTRAS_FALA = [
  "fala: rosto_na_camera",
  "fala: texto_na_tela",
  "fala: voz_em_off",
]
const CTAS = ["cta: comentar", "cta: salvar", "cta: link_na_bio"]
const TEXTO_CTA: Record<string, string> = {
  "cta: comentar": "pesquisa.exemplo.cta.comentar",
  "cta: salvar": "pesquisa.exemplo.cta.salvar",
  "cta: link_na_bio": "pesquisa.exemplo.cta.link",
}
const EFEITO: Record<string, number> = {
  "gancho: pergunta": 9,
  "gancho: antes_e_depois": 11,
  "gancho: dado_surpreendente": 5,
  "gancho: bastidor": -4,
  "fala: rosto_na_camera": 7,
  "fala: texto_na_tela": 1,
  "fala: voz_em_off": -3,
  "cta: comentar": 6,
  "cta: salvar": 3,
  "cta: link_na_bio": -8,
}

function anatomia(
  formato: Formato,
  gancho: string,
  cta: string,
  dur: number,
  slides: number
): TrechoAnatomia[] {
  const textoCta = t(TEXTO_CTA[cta] ?? "pesquisa.exemplo.cta.link")
  if (formato === "video") {
    const m = (s: number) => `0:${String(Math.round(s)).padStart(2, "0")}`
    const intervalo = (de: number, ate: number) =>
      t("pesquisa.exemplo.intervalo", { de: m(de), ate: m(ate) })
    return [
      { t: intervalo(0, 2), tipo: "gancho", texto: gancho },
      {
        t: intervalo(2, dur * 0.6),
        tipo: "desenvolvimento",
        texto: t("pesquisa.exemplo.video.desenvolvimento"),
      },
      {
        t: intervalo(dur * 0.6, dur * 0.85),
        tipo: "prova",
        texto: t("pesquisa.exemplo.video.prova"),
      },
      { t: intervalo(dur * 0.85, dur), tipo: "cta", texto: textoCta },
    ]
  }
  if (formato === "carrossel") {
    return [
      {
        t: t("pesquisa.exemplo.slide", { n: 1 }),
        tipo: "gancho",
        texto: gancho,
      },
      {
        t: t("pesquisa.exemplo.slides", {
          de: 2,
          ate: Math.max(2, slides - 2),
        }),
        tipo: "desenvolvimento",
        texto: t("pesquisa.exemplo.carrossel.desenvolvimento"),
      },
      {
        t: t("pesquisa.exemplo.slide", { n: slides - 1 }),
        tipo: "prova",
        texto: t("pesquisa.exemplo.carrossel.prova"),
      },
      {
        t: t("pesquisa.exemplo.slide", { n: slides }),
        tipo: "cta",
        texto: textoCta,
      },
    ]
  }
  return [
    { t: t("pesquisa.formato.imagem"), tipo: "gancho", texto: gancho },
    { t: t("pesquisa.post.legenda"), tipo: "cta", texto: textoCta },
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
    const gancho = t(pick(GANCHOS[grupo]))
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
      legenda: t("pesquisa.exemplo.legenda", { gancho }),
      resumo: t(
        formato === "video"
          ? "pesquisa.exemplo.resumo.video"
          : formato === "carrossel"
            ? "pesquisa.exemplo.resumo.carrossel"
            : "pesquisa.exemplo.resumo.imagem"
      ),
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

/** Os perfis de exemplo, no idioma atual. O nome próprio fica como está; só o "(exemplo)" é traduzido. */
export const perfisDemo = (): Perfil[] => [
  {
    id: "demo-cafe-brasa",
    usuario: "cafe.brasa.exemplo",
    nome: t("pesquisa.exemplo.nome", { nome: "Café Brasa" }),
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
    nome: t("pesquisa.exemplo.nome", { nome: "Studio Pilates" }),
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
    nome: t("pesquisa.exemplo.nome", { nome: "Loja de Plantas" }),
    plataforma: "instagram",
    seguidores: 31_400,
    coletadoEm: "2026-09-25T11:00:00Z",
    custoUsd: 0.11,
    exemplo: true,
    publicacoes: gerarPublicacoes(33, 24),
  },
]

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
