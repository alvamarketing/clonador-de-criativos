import { idiomaDoConteudoAtual, nomeDoIdiomaParaEscrever } from "../../idioma"

/**
 * Frase que fecha os prompts de leitura de página. A descrição vai no idioma escolhido; o que a página escreve
 * (promessa, título, preço, bônus, depoimento, botão, frase de exemplo) nunca se traduz, porque é a citação do que ela diz.
 */
export function instrucaoDeEscrita(codigoDaPagina?: string | null): string {
  const onde = idiomaDoConteudoAtual() === "referencia" ? "no mesmo idioma da página" : `em ${nomeDoIdiomaParaEscrever(codigoDaPagina)}`
  return `Escreva ${onde} os campos "resumo", "publico", "tomDeVoz", a "descricao" da oferta, a "objecao" e o "como" de cada item de "objecoesTratadas", a "resposta" de cada item de "perguntasFrequentes", o "resumo" de cada item de "secoes" e a lista "incerto". Em "promessaPrincipal", "titulosPrincipais", "preco", "condicoes", "garantia", "ancoraDePreco", "bonus", "urgencia", no "texto" de "provasSociais" e de "chamadas", na "pergunta" de "perguntasFrequentes" e no "titulo" e no "exemplo" de "secoes" não traduza nada: copie no idioma original, exatamente como está escrito.`
}
