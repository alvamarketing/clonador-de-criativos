import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"
import { z } from "zod"
import { IDIOMAS, t } from "../i18n"
import {
  aparenciaAtual,
  definirAparencia,
  guardarLogo,
  LIMITE_LOGO,
  LogoInvalido,
  lerLogo,
  removerLogo,
  restaurarAparencia,
} from "../aparencia"

export const rotasAparencia = new Hono()

const corpo = z.object({
  nome: z.string().trim().min(1).max(40).optional(),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  idioma: z.enum(IDIOMAS.map((i) => i.id) as [string, ...string[]]).optional(),
  idiomaConteudo: z.enum(["app", "referencia", ...IDIOMAS.map((i) => i.id)] as [string, ...string[]]).optional(),
})

rotasAparencia.get("/aparencia", async (c) => c.json(await aparenciaAtual()))

rotasAparencia.put(
  "/aparencia",
  zValidator("json", corpo, (r, c) => (r.success ? undefined : c.json({ erro: t("nucleo.aparencia.invalida") }, 400))),
  async (c) => {
    await definirAparencia(c.req.valid("json") as Parameters<typeof definirAparencia>[0])
    return c.json(await aparenciaAtual())
  },
)

/** Tira nome, cor e logo personalizados. */
rotasAparencia.delete("/aparencia", async (c) => {
  await restaurarAparencia()
  return c.json(await aparenciaAtual())
})

rotasAparencia.put("/aparencia/logo", async (c) => {
  const enviado = (await c.req.parseBody())["arquivo"]
  if (!(enviado instanceof File)) return c.json({ erro: t("nucleo.aparencia.logoCampo") }, 400)
  if (enviado.size > LIMITE_LOGO) return c.json({ erro: t("nucleo.aparencia.logoGrande") }, 413)
  try {
    await guardarLogo(Buffer.from(await enviado.arrayBuffer()))
  } catch (e) {
    if (e instanceof LogoInvalido) return c.json({ erro: e.message }, 415)
    throw e
  }
  return c.json(await aparenciaAtual())
})

rotasAparencia.delete("/aparencia/logo", async (c) => {
  await removerLogo()
  return c.json(await aparenciaAtual())
})

rotasAparencia.get("/aparencia/logo", async (c) => {
  const logo = await lerLogo()
  if (!logo) return c.json({ erro: t("nucleo.aparencia.semLogo") }, 404)
  return c.body(new Uint8Array(logo.bytes), 200, {
    "Content-Type": logo.tipo,
    "X-Content-Type-Options": "nosniff",
    // O endereço leva a versão (?v=), então a imagem pode ficar guardada para sempre.
    "Cache-Control": "public, max-age=31536000, immutable",
  })
})
