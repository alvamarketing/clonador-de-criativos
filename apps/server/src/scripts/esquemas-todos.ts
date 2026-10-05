/**
 * Só para desenvolvimento e testes: junta as tabelas do núcleo e de todos os módulos num objeto só.
 * Nada de produção importa este arquivo, e ele não vai nos zips dos módulos.
 */
import * as nucleo from "../db/schema"
import * as criacao from "../modulos/criacao/schema"
import * as funil from "../modulos/funil/schema"
import * as pesquisa from "../modulos/pesquisa/schema"

export const esquemasTodos = { ...nucleo, ...pesquisa, ...criacao, ...funil }
export type EsquemasTodos = typeof esquemasTodos
