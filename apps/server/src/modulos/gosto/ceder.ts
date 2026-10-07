/** Devolve o controle ao servidor por um instante: trabalho longo, feito em blocos, não deixa as outras requisições esperando. */
export const ceder = (): Promise<void> => new Promise((resolver) => setImmediate(resolver))
