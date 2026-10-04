import { zValidator } from "@hono/zod-validator"
import { and, count, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { db } from "../../../db"
import { doProjeto, projetoAtual } from "../../../projeto-atual"
import { clones, marcas, materiais, type TipoMaterial } from "../schema"
import { caminhoSeguro } from "../../../midia"
import { tipoDaImagem } from "../../../imagem"
import { t } from "../../../i18n"

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: () => t("criacao.marcas.corFormato") })
const corpoMarca = z.object({
  nome: z.string().trim().min(1, { error: () => t("criacao.marcas.nomeObrigatorio") }).max(80),
  oQueVende: z.string().trim().max(400).default(""),
  publico: z.string().trim().max(300).default(""),
  oferta: z.string().trim().max(300).default(""),
  tom: z.string().trim().max(200).default(""),
  cores: z.array(hex).max(6).default([]),
})
const idParam = z.object({ id: z.string().uuid() })
const MAX_MATERIAL = 15 * 1024 * 1024
const EXTENSAO: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

export const rotasMarcas = new Hono()

rotasMarcas.get("/marcas", async (c) => {
  const lista = await db.select().from(marcas).where(doProjeto(marcas.espacoId)).orderBy(marcas.nome)
  const contagens = await db
    .select({ marcaId: materiais.marcaId, total: count() })
    .from(materiais)
    .where(doProjeto(materiais.espacoId))
    .groupBy(materiais.marcaId)
  // Até 3 imagens para a vitrine do cartão: o logo primeiro, depois fotos e produtos. O tipo "outro" fica de fora.
  const ORDEM: Record<string, number> = { logo: 0, foto: 1, produto: 2 }
  const imagens = await db
    .select({ id: materiais.id, marcaId: materiais.marcaId, tipo: materiais.tipo })
    .from(materiais)
    .where(and(doProjeto(materiais.espacoId), inArray(materiais.tipo, ["logo", "foto", "produto"])))
    .orderBy(materiais.criadoEm)
  const galeria = (marcaId: string) =>
    imagens
      .filter((i) => i.marcaId === marcaId)
      .sort((a, b) => (ORDEM[a.tipo] ?? 9) - (ORDEM[b.tipo] ?? 9))
      .slice(0, 3)
      .map(({ id, tipo }) => ({ id, tipo }))
  return c.json(lista.map((m) => ({ ...m, materiais: contagens.find((x) => x.marcaId === m.id)?.total ?? 0, galeria: galeria(m.id) })))
})

rotasMarcas.get("/marcas/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [marca] = await db.select().from(marcas).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId)))
  if (!marca) return c.json({ erro: t("criacao.marcas.naoEncontrada") }, 404)
  const arquivos = await db.select().from(materiais).where(and(eq(materiais.marcaId, id), doProjeto(materiais.espacoId))).orderBy(materiais.criadoEm)
  return c.json({ ...marca, materiais: arquivos })
})

rotasMarcas.post("/marcas", zValidator("json", corpoMarca, (r, c) => (r.success ? undefined : c.json({ erro: r.error.issues[0]?.message ?? t("criacao.erro.dadosInvalidos") }, 400))), async (c) => {
  const dados = c.req.valid("json")
  const [existe] = await db.select({ id: marcas.id }).from(marcas).where(and(doProjeto(marcas.espacoId), eq(marcas.nome, dados.nome)))
  if (existe) return c.json({ erro: t("criacao.marcas.nomeExistente") }, 409)
  const [nova] = await db.insert(marcas).values({ espacoId: projetoAtual(), ...dados }).returning()
  return c.json({ ...nova, materiais: [] }, 201)
})

rotasMarcas.put("/marcas/:id", zValidator("param", idParam), zValidator("json", corpoMarca, (r, c) => (r.success ? undefined : c.json({ erro: r.error.issues[0]?.message ?? t("criacao.erro.dadosInvalidos") }, 400))), async (c) => {
  const { id } = c.req.valid("param")
  const dados = c.req.valid("json")
  const [outra] = await db.select({ id: marcas.id }).from(marcas).where(and(doProjeto(marcas.espacoId), eq(marcas.nome, dados.nome)))
  if (outra && outra.id !== id) return c.json({ erro: t("criacao.marcas.nomeExistente") }, 409)
  const [m] = await db.update(marcas).set({ ...dados, atualizadoEm: new Date() }).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId))).returning()
  if (!m) return c.json({ erro: t("criacao.marcas.naoEncontrada") }, 404)
  return c.json(m)
})

rotasMarcas.delete("/marcas/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  // Marca de outro projeto (ou que não existe) é "não encontrada": a rota não revela que o id existe em outro lugar.
  const [marca] = await db.select({ id: marcas.id }).from(marcas).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId)))
  if (!marca) return c.json({ erro: t("criacao.marcas.naoEncontrada") }, 404)
  // A marca já é deste projeto: tudo o que aponta para ela (clones que a usam, materiais que o banco apaga junto) conta, sem filtro.
  const [uso] = await db.select({ total: count() }).from(clones).where(eq(clones.marcaId, id))
  if ((uso?.total ?? 0) > 0) return c.json({ erro: t("criacao.marcas.emUso") }, 409)
  const arquivos = await db.select().from(materiais).where(eq(materiais.marcaId, id))
  await db.delete(marcas).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId)))
  for (const a of arquivos) await rm(caminhoSeguro(a.caminho), { force: true })
  return c.json({ ok: true })
})

rotasMarcas.post("/marcas/:id/materiais", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [marca] = await db.select({ id: marcas.id }).from(marcas).where(and(eq(marcas.id, id), doProjeto(marcas.espacoId)))
  if (!marca) return c.json({ erro: t("criacao.marcas.naoEncontrada") }, 404)
  const corpo = await c.req.parseBody()
  const arquivo = corpo.arquivo
  if (!(arquivo instanceof File)) return c.json({ erro: t("criacao.materiais.arquivoFaltando") }, 400)
  if (arquivo.size > MAX_MATERIAL) return c.json({ erro: t("criacao.materiais.grande") }, 413)
  const bytes = Buffer.from(await arquivo.arrayBuffer())
  const mime = tipoDaImagem(bytes)
  if (!mime) return c.json({ erro: t("criacao.materiais.tipoInvalido") }, 415)
  const tipo = (["logo", "foto", "produto", "outro"] as const).includes(corpo.tipo as TipoMaterial) ? (corpo.tipo as TipoMaterial) : "foto"
  const relativo = `marcas/${id}/${randomUUID()}.${EXTENSAO[mime]}`
  await mkdir(caminhoSeguro(`marcas/${id}`), { recursive: true })
  await writeFile(caminhoSeguro(relativo), bytes)
  const [novo] = await db
    .insert(materiais)
    .values({
      espacoId: projetoAtual(),
      marcaId: id,
      nome: String(arquivo.name || t("criacao.materiais.nomePadrao")).slice(0, 120),
      tipo,
      caminho: relativo,
      mime,
      bytes: bytes.length,
    })
    .returning()
  return c.json(novo, 201)
})

// Rota de arquivo: o navegador a pede por <img> sem o cabeçalho do projeto, então busca só pelo id (um uuid), sem filtro de projeto.
rotasMarcas.get("/materiais/:id/arquivo", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [m] = await db.select().from(materiais).where(eq(materiais.id, id))
  if (!m) return c.json({ erro: t("criacao.materiais.naoEncontrado") }, 404)
  try {
    return c.body(new Uint8Array(await readFile(caminhoSeguro(m.caminho))), 200, {
      "Content-Type": m.mime,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: t("criacao.materiais.arquivoNaoEncontrado") }, 404)
  }
})

rotasMarcas.delete("/materiais/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [m] = await db.delete(materiais).where(and(eq(materiais.id, id), doProjeto(materiais.espacoId))).returning()
  if (!m) return c.json({ erro: t("criacao.materiais.naoEncontrado") }, 404)
  await rm(caminhoSeguro(m.caminho), { force: true })
  return c.json({ ok: true })
})
