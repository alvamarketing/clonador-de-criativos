import type { MiddlewareHandler } from "hono"
import { t } from "../i18n"
import { rodarNoProjeto } from "../projeto-atual"
import { obterProjeto, projetoPadrao } from "../projetos"

/** Rotas que valem para o app inteiro, não para um projeto: configuração e a própria lista de projetos. */
const GLOBAIS = ["/config", "/ajustes", "/aparencia", "/modulos", "/saude", "/projetos"]

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SO_LEITURA = new Set(["GET", "HEAD", "OPTIONS"])

/**
 * Abre o projeto da requisição. A tela manda o cabeçalho `X-Projeto` em toda chamada; ele precisa existir e não estar arquivado.
 *
 * Sem o cabeçalho: leitura cai no projeto ativo mais antigo (scripts, testes e imagens pedidas por endereço não mandam cabeçalho).
 * Escrita que veio de um navegador (tem `Origin`) sem o cabeçalho é recusada, para nunca gravar no projeto errado em silêncio.
 */
export const escopoDeProjeto: MiddlewareHandler = async (c, next) => {
  const caminho = c.req.path.replace(/^\/api(?=\/|$)/, "")
  if (GLOBAIS.some((g) => caminho === g || caminho.startsWith(`${g}/`))) return next()

  const informado = c.req.header("x-projeto")
  let id: string
  if (informado) {
    if (!UUID.test(informado)) return c.json({ erro: t("nucleo.projeto.invalido"), codigo: "projeto_invalido" }, 400)
    const projeto = await obterProjeto(informado)
    if (!projeto) return c.json({ erro: t("nucleo.projeto.naoEncontrado"), codigo: "projeto_nao_encontrado" }, 404)
    if (projeto.arquivadoEm) return c.json({ erro: t("nucleo.projeto.arquivado"), codigo: "projeto_arquivado" }, 409)
    id = projeto.id
  } else {
    if (!SO_LEITURA.has(c.req.method) && c.req.header("origin")) {
      return c.json({ erro: t("nucleo.projeto.ausente"), codigo: "projeto_ausente" }, 400)
    }
    const padrao = await projetoPadrao()
    if (!padrao) return c.json({ erro: t("nucleo.projeto.naoEncontrado"), codigo: "projeto_nao_encontrado" }, 404)
    id = padrao.id
  }
  return rodarNoProjeto(id, () => next())
}
