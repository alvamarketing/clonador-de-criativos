import { zValidator } from "@hono/zod-validator"
import { and, count, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { randomUUID } from "node:crypto"
import { z } from "zod"
import { db, ESPACO_PADRAO } from "../db"
import { clones, marcas, materiais, type TipoMaterial } from "../db/schema"
import { caminhoSeguro } from "../midia"
import { tipoDaImagem } from "../imagem"

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use cores no formato #RRGGBB.")
const corpoMarca = z.object({
  nome: z.string().trim().min(1, "Dê um nome à marca.").max(80),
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
  const lista = await db.select().from(marcas).where(eq(marcas.espacoId, ESPACO_PADRAO)).orderBy(marcas.nome)
  const contagens = await db
    .select({ marcaId: materiais.marcaId, total: count() })
    .from(materiais)
    .groupBy(materiais.marcaId)
  // Até 3 imagens para a vitrine do cartão: o logo primeiro, depois fotos e produtos. O tipo "outro" fica de fora.
  const ORDEM: Record<string, number> = { logo: 0, foto: 1, produto: 2 }
  const imagens = await db
    .select({ id: materiais.id, marcaId: materiais.marcaId, tipo: materiais.tipo })
    .from(materiais)
    .where(inArray(materiais.tipo, ["logo", "foto", "produto"]))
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
  const [marca] = await db.select().from(marcas).where(eq(marcas.id, id))
  if (!marca) return c.json({ erro: "marca não encontrada" }, 404)
  const arquivos = await db.select().from(materiais).where(eq(materiais.marcaId, id)).orderBy(materiais.criadoEm)
  return c.json({ ...marca, materiais: arquivos })
})

rotasMarcas.post("/marcas", zValidator("json", corpoMarca, (r, c) => (r.success ? undefined : c.json({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400))), async (c) => {
  const dados = c.req.valid("json")
  const [existe] = await db.select({ id: marcas.id }).from(marcas).where(and(eq(marcas.espacoId, ESPACO_PADRAO), eq(marcas.nome, dados.nome)))
  if (existe) return c.json({ erro: "Já existe uma marca com esse nome." }, 409)
  const [nova] = await db.insert(marcas).values({ espacoId: ESPACO_PADRAO, ...dados }).returning()
  return c.json({ ...nova, materiais: [] }, 201)
})

rotasMarcas.put("/marcas/:id", zValidator("param", idParam), zValidator("json", corpoMarca, (r, c) => (r.success ? undefined : c.json({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400))), async (c) => {
  const { id } = c.req.valid("param")
  const dados = c.req.valid("json")
  const [outra] = await db.select({ id: marcas.id }).from(marcas).where(and(eq(marcas.espacoId, ESPACO_PADRAO), eq(marcas.nome, dados.nome)))
  if (outra && outra.id !== id) return c.json({ erro: "Já existe uma marca com esse nome." }, 409)
  const [m] = await db.update(marcas).set({ ...dados, atualizadoEm: new Date() }).where(eq(marcas.id, id)).returning()
  if (!m) return c.json({ erro: "marca não encontrada" }, 404)
  return c.json(m)
})

rotasMarcas.delete("/marcas/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [uso] = await db.select({ total: count() }).from(clones).where(eq(clones.marcaId, id))
  if ((uso?.total ?? 0) > 0) return c.json({ erro: "Essa marca já foi usada em clones e não pode ser apagada." }, 409)
  const arquivos = await db.select().from(materiais).where(eq(materiais.marcaId, id))
  await db.delete(marcas).where(eq(marcas.id, id))
  for (const a of arquivos) await rm(caminhoSeguro(a.caminho), { force: true })
  return c.json({ ok: true })
})

rotasMarcas.post("/marcas/:id/materiais", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [marca] = await db.select({ id: marcas.id }).from(marcas).where(eq(marcas.id, id))
  if (!marca) return c.json({ erro: "marca não encontrada" }, 404)
  const corpo = await c.req.parseBody()
  const arquivo = corpo.arquivo
  if (!(arquivo instanceof File)) return c.json({ erro: "Envie um arquivo de imagem." }, 400)
  if (arquivo.size > MAX_MATERIAL) return c.json({ erro: "O arquivo passa de 15 MB." }, 413)
  const bytes = Buffer.from(await arquivo.arrayBuffer())
  const mime = tipoDaImagem(bytes)
  if (!mime) return c.json({ erro: "Só aceito imagem JPEG, PNG ou WebP." }, 415)
  const tipo = (["logo", "foto", "produto", "outro"] as const).includes(corpo.tipo as TipoMaterial) ? (corpo.tipo as TipoMaterial) : "foto"
  const relativo = `marcas/${id}/${randomUUID()}.${EXTENSAO[mime]}`
  await mkdir(caminhoSeguro(`marcas/${id}`), { recursive: true })
  await writeFile(caminhoSeguro(relativo), bytes)
  const [novo] = await db
    .insert(materiais)
    .values({
      espacoId: ESPACO_PADRAO,
      marcaId: id,
      nome: String(arquivo.name || "arquivo").slice(0, 120),
      tipo,
      caminho: relativo,
      mime,
      bytes: bytes.length,
    })
    .returning()
  return c.json(novo, 201)
})

rotasMarcas.get("/materiais/:id/arquivo", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [m] = await db.select().from(materiais).where(eq(materiais.id, id))
  if (!m) return c.json({ erro: "material não encontrado" }, 404)
  try {
    return c.body(new Uint8Array(await readFile(caminhoSeguro(m.caminho))), 200, {
      "Content-Type": m.mime,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    })
  } catch {
    return c.json({ erro: "arquivo não encontrado" }, 404)
  }
})

rotasMarcas.delete("/materiais/:id", zValidator("param", idParam), async (c) => {
  const { id } = c.req.valid("param")
  const [m] = await db.delete(materiais).where(eq(materiais.id, id)).returning()
  if (m) await rm(caminhoSeguro(m.caminho), { force: true })
  return c.json({ ok: true })
})
