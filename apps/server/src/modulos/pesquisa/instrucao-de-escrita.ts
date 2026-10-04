import { idiomaDoConteudoAtual, nomeDoIdiomaParaEscrever } from "../../idioma"

/**
 * Frase que fecha os prompts de leitura de página. A descrição vai no idioma escolhido; o que a página escreve
 * (promessa, preço, depoimento, botão) nunca se traduz, porque é a citação do que ela diz.
 */
export function instrucaoDeEscrita(codigoDaPagina?: string | null): string {
  const onde = idiomaDoConteudoAtual() === "referencia" ? "no mesmo idioma da página" : `em ${nomeDoIdiomaParaEscrever(codigoDaPagina)}`
  return `Escreva ${onde} os campos "resumo", "publico", "tomDeVoz", a "descricao" da oferta, a "objecao" e o "como" de cada item de "objecoesTratadas", a lista "estrutura" e a lista "incerto". Em "promessaPrincipal", "preco", "condicoes", "garantia", "urgencia", no "texto" de "provasSociais" e de "chamadas" não traduza nada: copie no idioma original, exatamente como está escrito.`
}
