/**
 * Enche um banco de TESTE com dados 100% fictícios (pedidos de anúncios, concorrentes, clones, custos), para ver as telas
 * funcionando sem gastar nada. Recusa rodar fora de um banco chamado clonador_teste, para nunca tocar nos seus dados.
 *
 *   docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste"
 *   DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste pnpm --filter server semear-teste
 *
 * Depois, servidor e tela em portas à parte:
 *   DATABASE_URL=... PORT=3311 STORAGE_DIR=/tmp/clonador-teste-storage pnpm --filter server start
 *   API_URL=http://127.0.0.1:3311 pnpm --filter web exec vite --port 5311
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { crc32, deflateSync } from "node:zlib"
import { sql } from "drizzle-orm"

if (!/\/clonador_teste(\?|$)/.test(process.env.DATABASE_URL ?? "")) {
  console.error("Recusado: DATABASE_URL precisa apontar para um banco chamado clonador_teste.")
  process.exit(1)
}
// As chaves de teste são cifradas com a chave mestra desta pasta: o servidor de teste precisa usar a mesma (STORAGE_DIR).
process.env.STORAGE_DIR ??= "/tmp/clonador-teste-storage"

const { cliente, db, ESPACO_PADRAO, prepararBanco } = await import("../db")
const { esquemasTodos: schema } = await import("./esquemas-todos")
const { guardarSegredo } = await import("../segredos")

await prepararBanco()
await db.execute(
  sql`truncate etiquetas, pedidos, pedido_anuncios, publicacoes, perfis, tarefas, custos, clone_imagens, clones, materiais, marcas cascade`,
)
for (const p of ["apify", "openrouter", "jev"] as const) await guardarSegredo(p, `chave-ficticia-${p}-000000`)

/** PNG de degradê, gerado na hora. Serve de logo e foto fictícios. */
function png(largura: number, altura: number, de: [number, number, number], para: [number, number, number]) {
  const linhas = Buffer.alloc((largura * 3 + 1) * altura)
  for (let y = 0; y < altura; y++) {
    const o = y * (largura * 3 + 1)
    for (let x = 0; x < largura; x++) {
      const f = (x / largura + y / altura) / 2
      for (let c = 0; c < 3; c++) linhas[o + 1 + x * 3 + c] = Math.round(de[c]! + (para[c]! - de[c]!) * f)
    }
  }
  const bloco = (tipo: string, dados: Buffer) => {
    const cab = Buffer.alloc(8)
    cab.writeUInt32BE(dados.length, 0)
    cab.write(tipo, 4, "ascii")
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(Buffer.concat([cab.subarray(4), dados])), 0)
    return Buffer.concat([cab, dados, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(largura, 0)
  ihdr.writeUInt32BE(altura, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloco("IHDR", ihdr), bloco("IDAT", deflateSync(linhas)), bloco("IEND", Buffer.alloc(0))])
}

// Gerador simples e repetível: o mesmo número sempre dá a mesma sequência.
let estado = 7
const sorteio = () => {
  estado = (estado * 1664525 + 1013904223) >>> 0
  return estado / 4294967296
}
const escolher = <T>(lista: T[]) => lista[Math.floor(sorteio() * lista.length)]!
const DIA = 86_400_000
const agora = Date.now()

const [alva, clinica] = await db
  .insert(schema.marcas)
  .values([
    { espacoId: ESPACO_PADRAO, nome: "Alva Marketing", oQueVende: "Tráfego pago e criativos para clínicas", publico: "Donos de clínica", oferta: "Diagnóstico gratuito", tom: "Direto e prático", cores: ["#1B4DFF", "#0B0F1A"] },
    { espacoId: ESPACO_PADRAO, nome: "Clínica Sol (fictícia)", oQueVende: "Harmonização facial", publico: "Mulheres de 30 a 50 anos", oferta: "Avaliação gratuita", tom: "Acolhedor", cores: ["#E8A33D", "#2B2118"] },
  ])
  .returning()

// Materiais fictícios das marcas: a Alva tem logo, 3 fotos e 1 produto (a vitrine mostra só 3); a Clínica Sol, só o logo.
const MATERIAIS: [string, "logo" | "foto" | "produto", [number, number, number], [number, number, number]][] = [
  ["Alva Marketing", "logo", [27, 77, 255], [11, 15, 26]],
  ["Alva Marketing", "foto", [255, 170, 80], [120, 40, 90]],
  ["Alva Marketing", "foto", [60, 200, 160], [20, 60, 110]],
  ["Alva Marketing", "foto", [200, 80, 120], [40, 20, 70]],
  ["Alva Marketing", "produto", [240, 200, 60], [90, 70, 20]],
  ["Clínica Sol (fictícia)", "logo", [232, 163, 61], [43, 33, 24]],
]
for (const [nome, tipo, de, para] of MATERIAIS) {
  const marca = nome.startsWith("Alva") ? alva! : clinica!
  const relativo = `marcas/${marca.id}/${tipo}-${Math.floor(sorteio() * 1e9)}.png`
  mkdirSync(`${process.env.STORAGE_DIR}/marcas/${marca.id}`, { recursive: true })
  writeFileSync(`${process.env.STORAGE_DIR}/${relativo}`, png(480, 480, de, para))
  await db.insert(schema.materiais).values({ espacoId: ESPACO_PADRAO, marcaId: marca.id, nome: `${tipo}.png`, tipo, caminho: relativo, mime: "image/png", bytes: 1000 })
}
// Uma marca sem nada, para ver o cartão vazio.
await db.insert(schema.marcas).values({ espacoId: ESPACO_PADRAO, nome: "Marca nova (sem materiais)", oQueVende: "Ainda não preenchido", cores: [] })

const TITULOS = [
  "Avaliação gratuita esta semana",
  "O que ninguém conta sobre o procedimento",
  "Antes e depois com resultado natural",
  "Agende sua avaliação hoje",
  "Descubra se o procedimento é para você",
]
const TEXTOS = [
  "Conheça o método que as clínicas mais procuradas usam. Vagas limitadas.",
  "Resultado natural, sem exagero. Fale com a nossa equipe e tire as suas dúvidas.",
  "Mais de mil pessoas já passaram por aqui. Agende uma conversa sem compromisso.",
  "Pare de perder tempo com o que não funciona. Veja como começar do jeito certo.",
]
const CTAS = ["Saiba mais", "Agendar", "Enviar mensagem", "Cadastre-se"]
const ROTULOS = {
  tema: ["produto_servico", "dica_pratica", "mito_erro", "resultado_caso", "oferta"],
  abertura: ["pergunta", "afirmacao_ousada", "dado", "historia"],
  emocao: ["curiosidade", "medo_perder", "desejo", "alivio"],
  cta: ["agendar", "saber_mais", "whatsapp", "nenhum"],
  evidencia: ["nenhuma", "depoimento", "antes_depois", "numero"],
}

interface Lote {
  tipo: "palavra" | "site"
  termo: string
  quantidade: number
  /** Domínio de destino dos anúncios; vários anunciantes apontam para poucas páginas. */
  destinos: string[]
  marcaId: string | null
  pedidoStatus: "coletado" | "coletando" | "falhou"
  erro?: string
  semLeitura?: number
}

async function criarLote(l: Lote) {
  const [pedido] = await db
    .insert(schema.pedidos)
    .values({
      espacoId: ESPACO_PADRAO,
      tipo: l.tipo,
      termo: l.termo,
      limite: l.quantidade,
      incluirVideos: true,
      apenasAtivos: true,
      marcaId: l.marcaId,
      status: l.pedidoStatus,
      erro: l.erro ?? null,
      estimativaUsd: String((l.quantidade * 0.0112).toFixed(4)),
      criadoEm: new Date(agora - sorteio() * 6 * DIA),
    })
    .returning()
  for (let i = 0; i < l.quantidade; i++) {
    const pagina = String(1000 + Math.floor(sorteio() * 8))
    const nomePagina = `Anunciante Fictício ${pagina.slice(-1)}`
    const [perfil] = await db
      .insert(schema.perfis)
      .values({ espacoId: ESPACO_PADRAO, plataforma: "meta_ads", usuario: pagina, nome: nomePagina, coletadoEm: new Date() })
      .onConflictDoUpdate({ target: [schema.perfis.espacoId, schema.perfis.plataforma, schema.perfis.usuario], set: { nome: nomePagina } })
      .returning()
    const formato = escolher(["imagem", "imagem", "imagem", "carrossel", "video"] as const)
    const dias = Math.floor(sorteio() * sorteio() * 220) + 2
    const ativo = sorteio() > 0.25
    const inicio = new Date(agora - dias * DIA)
    const dominio = escolher(l.destinos)
    const caminho = escolher(["/avaliacao", "/oferta", "/botox", "/"])
    const titulo = escolher(TITULOS)
    const texto = escolher(TEXTOS)
    const lida = i >= (l.semLeitura ?? 0)
    const labels = Object.fromEntries(
      Object.entries(ROTULOS).map(([dim, valores]) => [dim, { valor: escolher(valores), confianca: Math.round((0.6 + sorteio() * 0.4) * 1000) / 1000 }]),
    )
    const [pub] = await db
      .insert(schema.publicacoes)
      .values({
        espacoId: ESPACO_PADRAO,
        perfilId: perfil!.id,
        externoId: String(7_100_000_000_000 + Number(l.tipo === "site" ? 5e6 : 0) + i + Math.floor(sorteio() * 1e5)),
        formato,
        url: "https://www.facebook.com/ads/library/",
        publicadoEm: inicio,
        legenda: `${titulo}\n\n${texto}`,
        slides: formato === "carrossel" ? 4 : null,
        statusLeitura: lida ? "lida" : i % 2 ? "lendo" : "pendente",
        leitura: lida
          ? {
              resumo: `Anúncio fictício de ${formato} que oferece ${titulo.toLowerCase()}.`,
              gancho: titulo,
              descricaoVisual: "Fundo claro, texto grande no topo e o logotipo da clínica no canto.",
              fala: formato === "video" ? [{ t: "00:01", texto: titulo }, { t: "00:09", texto }] : [],
              textoNaTela: [{ t: formato === "video" ? "00:02" : "Lâmina 1", texto: titulo }],
              anatomia: [
                { t: "1", tipo: "gancho", texto: titulo },
                { t: "2", tipo: "prova", texto: "Mostra resultado de um paciente fictício." },
                { t: "3", tipo: "cta", texto: escolher(CTAS) },
              ],
            }
          : null,
        classificacao: lida ? { modelo: "teste", fonte: "texto", abertura: titulo, labels, trechos: [] } : null,
        rotulos: lida ? Object.entries(labels).map(([d, v]) => `${d}: ${v.valor}`) : [],
        anuncio: {
          pageId: pagina,
          pageName: nomePagina,
          pageUrl: null,
          inicio: inicio.toISOString(),
          fim: ativo ? null : new Date(inicio.getTime() + (dias - 1) * DIA).toISOString(),
          ativo,
          plataformas: sorteio() > 0.4 ? ["facebook", "instagram"] : ["instagram"],
          destino: `https://${dominio}${caminho}?utm_source=fb`,
          dominio,
          dominioExibido: dominio,
          titulo,
          texto,
          cta: escolher(CTAS),
          formatoMeta: formato === "carrossel" ? "CAROUSEL" : formato === "video" ? "VIDEO" : "IMAGE",
          duplicados: sorteio() > 0.8 ? 2 + Math.floor(sorteio() * 4) : 1,
          grupoId: null,
        },
      })
      .onConflictDoNothing()
      .returning()
    if (pub) await db.insert(schema.pedidoAnuncios).values({ pedidoId: pedido!.id, publicacaoId: pub.id, posicao: i }).onConflictDoNothing()
    // Imagem e carrossel ganham capa (e lâminas) fictícias, para a grade e o Clonar terem o que mostrar.
    if (pub && formato !== "video") {
      const matiz = Math.floor(sorteio() * 200)
      const cor = (k: number): [number, number, number] => [40 + ((matiz + k * 50) % 180), 60 + ((matiz * 2 + k * 30) % 160), 120 + ((matiz + k * 20) % 120)]
      const pasta = `midia/${pagina}`
      mkdirSync(`${process.env.STORAGE_DIR}/${pasta}`, { recursive: true })
      const arquivo = (nome: string, k: number) => {
        writeFileSync(`${process.env.STORAGE_DIR}/${pasta}/${nome}`, png(432, 540, cor(k), cor(k + 2)))
        return `${pasta}/${nome}`
      }
      const capa = arquivo(`${pub.externoId}.jpg`, 0)
      const laminas = formato === "carrossel" ? [1, 2, 3, 4].map((k) => arquivo(`${pub.externoId}_0${k}.jpg`, k)) : []
      await db.update(schema.publicacoes).set({ capaCaminho: capa, laminasCaminhos: laminas }).where(sql`${schema.publicacoes.id} = ${pub.id}`)
    }
  }
  return pedido!
}

await criarLote({ tipo: "palavra", termo: "botox, lipo de papada", quantidade: 26, destinos: ["clinicasol.com.br", "belezaviva.com.br", "estetica-premium.com.br", "api.whatsapp.com"], marcaId: clinica!.id, pedidoStatus: "coletado", semLeitura: 3 })
const concorrente = await criarLote({ tipo: "site", termo: "clinicasol.com.br", quantidade: 14, destinos: ["clinicasol.com.br"], marcaId: clinica!.id, pedidoStatus: "coletado" })
await criarLote({ tipo: "site", termo: "belezaviva.com.br", quantidade: 9, destinos: ["belezaviva.com.br"], marcaId: alva!.id, pedidoStatus: "coletado" })
await criarLote({ tipo: "palavra", termo: "palavra que ninguém usa", quantidade: 0, destinos: ["x.com"], marcaId: null, pedidoStatus: "falhou", erro: "A Ad Library não devolveu anúncios para essas palavras. Tente outras palavras ou tire o filtro de só ativos." })
await criarLote({ tipo: "palavra", termo: "massa artesanal", quantidade: 0, destinos: ["x.com"], marcaId: null, pedidoStatus: "coletando" })

// Um perfil do Instagram (Orgânico) para conferir que não se mistura com anunciantes.
const [insta] = await db.insert(schema.perfis).values({ espacoId: ESPACO_PADRAO, plataforma: "instagram", usuario: "perfil.ficticio", nome: "Perfil Fictício", coletadoEm: new Date() }).returning()
await db.insert(schema.publicacoes).values({ espacoId: ESPACO_PADRAO, perfilId: insta!.id, externoId: "AAAfict001", formato: "imagem", url: "https://www.instagram.com/p/AAAfict001/", legenda: "Post fictício", statusLeitura: "lida", curtidas: 120, comentarios: 8 })

// Clones em vários estados, ligados a anúncios do pedido do concorrente.
const anunciosDoConcorrente = await db.select({ id: schema.publicacoes.id }).from(schema.pedidoAnuncios).innerJoin(schema.publicacoes, sql`${schema.publicacoes.id} = ${schema.pedidoAnuncios.publicacaoId}`).where(sql`${schema.pedidoAnuncios.pedidoId} = ${concorrente.id}`).limit(3)
const estados = ["rascunho", "pronto", "gerando"] as const
for (const [i, a] of anunciosDoConcorrente.entries()) {
  const [clone] = await db
    .insert(schema.clones)
    .values({
      espacoId: ESPACO_PADRAO,
      publicacaoId: a.id,
      marcaId: i % 2 ? alva!.id : clinica!.id,
      status: estados[i]!,
      gerador: i === 2 ? "izi" : "openrouter",
      qualidade: i === 2 ? "pro" : "padrao",
      plano: [{ n: 1, original: "Original", texto: "Texto novo da marca", incluir: true }],
      criadoEm: new Date(agora - i * 3 * 3_600_000),
    })
    .returning()
  if (i > 0) {
    await db.insert(schema.cloneImagens).values({ espacoId: ESPACO_PADRAO, cloneId: clone!.id, lamina: 1, status: i === 1 ? "pronta" : "gerando", usd: i === 1 ? "0.068500" : "0", custoUnidade: "usd", aprovada: i === 1 })
  }
}

// Gastos dos últimos dias, com os provedores e operações reais do app.
const linhas: { provedor: string; modelo: string; operacao: string; usd: number; creditos?: number }[] = []
for (let d = 0; d < 9; d++) {
  linhas.push({ provedor: "apify", modelo: "facebook-ads-scraper", operacao: `coletar:run${d}`, usd: 0.1 + sorteio() * 0.2 })
  for (let k = 0; k < 4; k++) linhas.push({ provedor: "openrouter", modelo: "google/gemini-3.5-flash-lite", operacao: k % 2 ? "ler_video" : "ler_imagens", usd: 0.004 + sorteio() * 0.008 })
  linhas.push({ provedor: "jev", modelo: "jev-1.13.0", operacao: "classificar", usd: 0.0004 })
  if (d % 3 === 0) linhas.push({ provedor: "openrouter", modelo: "google/gemini-3.1-flash-image", operacao: "gerar_imagem", usd: 0.0685 })
  if (d === 2) linhas.push({ provedor: "izi", modelo: "google/nano-banana-pro/edit", operacao: "gerar_imagem", usd: 0, creditos: 14 })
}
for (const [k, l] of linhas.entries()) {
  await db.insert(schema.custos).values({
    espacoId: ESPACO_PADRAO,
    provedor: l.provedor,
    modelo: l.modelo,
    operacao: l.operacao,
    usd: l.usd.toFixed(6),
    creditos: l.creditos?.toFixed(2) ?? null,
    criadoEm: new Date(agora - Math.floor(k / 7) * DIA - (k % 7) * 3_600_000),
  })
}

console.log("Semente de teste pronta (tudo fictício).")
await cliente.end()
