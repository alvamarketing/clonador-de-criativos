/** Textos do módulo Funil, em português. Chaves começam por "funil.". */
export default {
  "funil.menu.item": "Funil",
  "funil.voltar": "Voltar aos funis",
  "funil.eyebrow": "Funil",
  "funil.verBusca": "Ver a busca no Google",

  "funil.lista.titulo": "Funis dos concorrentes",
  "funil.lista.descricao":
    "Digite uma palavra e o app monta o caminho que cada concorrente faz o cliente percorrer: do anúncio à página, da página à chamada e às redes.",
  "funil.lista.novo": "Novo funil",
  "funil.lista.erroCarregar": "Não consegui carregar os funis.",
  "funil.lista.vazioTitulo": "Você ainda não mapeou nenhum funil",
  "funil.lista.vazioTexto":
    "Escreva a palavra que o seu cliente digita e o app mostra, concorrente por concorrente, o caminho do anúncio até a chamada para comprar.",
  "funil.lista.vazioAcao": "Mapear o primeiro funil",

  "funil.card.abrir": "Abrir o funil de {termo}",
  "funil.card.remover": "Apagar este funil",
  "funil.card.concorrentes_one": "{count} concorrente",
  "funil.card.concorrentes_other": "{count} concorrentes",
  "funil.card.gasto": "gasto {valor}",
  "funil.card.andamento": "Andamento do funil",
  "funil.card.falhouSemMotivo": "O funil falhou.",
  "funil.card.confirmar":
    "Apagar tira só o funil da lista. A busca, as páginas e os anúncios que ele coletou ficam na Pesquisa.",
  "funil.card.cancelar": "Manter",
  "funil.card.confirmarRemocao": "Apagar o funil",

  "funil.estado.criado": "Na fila",
  "funil.estado.buscando": "Buscando no Google",
  "funil.estado.varrendo": "Varrendo as páginas",
  "funil.estado.lendo": "Lendo as páginas",
  "funil.estado.anuncios": "Coletando os anúncios",
  "funil.estado.sintetizando": "Comparando os funis",
  "funil.estado.pronto": "Funil pronto",
  "funil.estado.falhou": "Falhou",
  "funil.estado.cancelado": "Cancelado",

  "funil.novo.etiqueta": "Novo funil",
  "funil.novo.titulo": "Mapear o funil dos concorrentes",
  "funil.novo.descricao":
    "Escreva uma palavra e o app acha os concorrentes no Google, abre a página de cada um e mostra o caminho do anúncio até a chamada para comprar, com o custo à vista antes de você confirmar.",
  "funil.novo.legenda": "Dados do novo funil",
  "funil.novo.campoPalavra": "Palavra de busca",
  "funil.novo.dicaPalavra":
    "Escreva do jeito que a pessoa digita, com até 32 palavras.",
  "funil.novo.exemplo": "ex.: curso de hof online",
  "funil.novo.erro.curta": "Escreva a palavra de busca, com ao menos 2 letras.",
  "funil.novo.erro.longa":
    "A palavra de busca passa de 200 letras. Encurte o texto.",
  "funil.novo.erro.palavras": "Use no máximo 32 palavras.",
  "funil.novo.paisDica": "O Google responde no idioma deste país.",
  "funil.novo.campoConcorrentes": "Quantos concorrentes",
  "funil.novo.dicaConcorrentes":
    "Um site por concorrente: os que vendem vêm primeiro, depois os mais bem colocados no Google.",
  "funil.novo.opcoes": "O que mapear além da busca",
  "funil.novo.anuncios": "Anúncios da Meta de cada concorrente",
  "funil.novo.anunciosDica":
    "Conta quantos anúncios cada um tem, há quantos dias o mais antigo roda, o formato e o destino. É a etapa que mais custa.",
  "funil.novo.anunciosQuantos": "Quantos anúncios por concorrente",
  "funil.novo.lerPaginas": "Ler as páginas com IA, com o print",
  "funil.novo.lerPaginasDica":
    "A IA olha o print de cada página e anota a promessa, a oferta, o preço e as chamadas.",
  "funil.novo.sintese": "Comparar os funis ao final",
  "funil.novo.sinteseDica":
    "Um modelo mais forte compara os concorrentes e aponta o que se repete e o que quase ninguém faz.",
  "funil.novo.enviando": "Criando o funil",
  "funil.novo.mapear": "Mapear o funil",
  "funil.novo.autoriza":
    "Ao clicar, você autoriza este gasto: cerca de {valor}. O funil para sozinho se passar de {teto}.",
  "funil.novo.autorizaSemValor":
    "Ao clicar, você autoriza o gasto estimado acima. O funil para sozinho se passar de 1,5 vez essa estimativa.",
  "funil.novo.naoFaz":
    "Não compra, não preenche formulário e não abre página de pagamento.",
  "funil.novo.andandoTitulo": "Há um funil em andamento.",
  "funil.novo.andandoTexto":
    "O novo só pode começar quando ele terminar ou for cancelado.",

  "funil.custo.titulo": "Custo por etapa",
  "funil.custo.semCusto": "sem custo",
  "funil.custo.explicacao":
    "O Apify cobra a busca no Google, a varredura das páginas e os anúncios da Meta. A IA cobra a leitura das páginas e a comparação. Cada etapa respeita o limite de gasto do dia.",
  "funil.custo.passaLimite":
    "<b>Passa do limite do dia em {valor}.</b> Escolha menos concorrentes, tire os anúncios ou <link>aumente o limite em Custos</link>.",
  "funil.custo.semJev":
    "Sem a chave do Jev, as páginas não são separadas por tipo e o app escolhe os concorrentes só pela posição no Google.",

  "funil.comoFunciona.titulo": "Como funciona",
  "funil.comoFunciona.passo1.titulo": "Busca no Google",
  "funil.comoFunciona.passo1.texto":
    "O app busca a sua palavra e separa as páginas que vendem ou pedem contato.",
  "funil.comoFunciona.passo2.titulo": "Um site por concorrente",
  "funil.comoFunciona.passo2.texto":
    "Abre a página de cada um e anota o checkout, o WhatsApp e as redes que ela mostra, com o print.",
  "funil.comoFunciona.passo3.titulo": "O caminho do cliente",
  "funil.comoFunciona.passo3.texto":
    "Junta os anúncios da Meta, a página e a chamada para comprar em quatro degraus.",
  "funil.comoFunciona.passo4.titulo": "A comparação",
  "funil.comoFunciona.passo4.texto":
    "Aponta o que os concorrentes repetem e o que quase ninguém faz.",
  "funil.nunca.titulo": "O que o Funil nunca faz",
  "funil.nunca.compra": "Não compra nada.",
  "funil.nunca.formulario": "Não preenche formulário nem deixa seus dados.",
  "funil.nunca.pagamento":
    "Não abre página de pagamento: só anota o endereço e a plataforma (Hotmart, Kiwify e outras) que a página de venda mostra.",
  "funil.nunca.seguir": "Não segue links de uma página para outra.",

  "funil.gasto.comEstimativa":
    "Gasto até agora: {gasto} de {estimativa} estimados.",
  "funil.gasto.semEstimativa": "Gasto até agora: {gasto}.",
  "funil.gasto.ressalva":
    "O valor inclui qualquer outro gasto do app neste período.",
  "funil.gasto.teto": "O funil para sozinho se o gasto passar de {teto}.",
  "funil.falhou.titulo": "O funil parou",
  "funil.falhou.semMotivo": "O servidor não disse o motivo.",
  "funil.falhou.continuarNota":
    "Continuar volta à etapa que falhou. O que já foi pago não é pago de novo.",
  "funil.cancelado.nota":
    "Funil cancelado. O que já foi coletado continua aqui, e o que já foi pago não volta.",
  "funil.acao.continuar": "Continuar",
  "funil.acao.continuando": "Continuando",
  "funil.acao.cancelar": "Cancelar",
  "funil.acao.cancelando": "Cancelando",
  "funil.acao.cancelarDica": "Para o funil. O que já foi coletado fica aqui.",
  "funil.acao.continuarDica":
    "Use se o funil parou de andar. O servidor confere e só continua se ele estiver mesmo parado.",
  "funil.acao.continuouAviso":
    "Pedido enviado. Se o funil estava travado, ele volta a andar.",

  "funil.andamento.titulo": "Andamento",
  "funil.andamento.feitas": "{feitas} de {total} etapas",
  "funil.andamento.nota":
    "Pode sair desta tela: o servidor continua trabalhando.",
  "funil.etapa.pendente": "Na fila",
  "funil.etapa.andando": "Em andamento",
  "funil.etapa.pronta": "Pronta",
  "funil.etapa.pulada": "Pulada",
  "funil.etapa.falhou": "Falhou",

  "funil.sintese.titulo": "Comparação dos funis",
  "funil.sintese.feitaPor": "Feita por {modelo} em {data}.",
  "funil.sintese.indicio":
    "É indício, não prova: a IA compara só o que o app coletou. Confira nos prints e nos links de cada concorrente.",
  "funil.sintese.vazia": "A comparação não achou padrões nos funis coletados.",
  "funil.sintese.padroes": "O que se repete",
  "funil.sintese.padroesNota": "Escolhas que vários concorrentes fazem.",
  "funil.sintese.diferenciais": "O que quase ninguém faz",
  "funil.sintese.diferenciaisNota":
    "Pode ser uma oportunidade, ou pode ser que não funcione. Teste antes de apostar.",
  "funil.sintese.hipotese": "Hipótese",
  "funil.sintese.ressalvas": "Ressalvas",
  "funil.sintese.gerando": "Escrevendo a comparação dos funis...",
  "funil.sintese.falhou":
    "A comparação dos funis não saiu. O funil de cada concorrente continua aqui.",
  "funil.sintese.pulada":
    "A comparação não foi feita: menos de dois concorrentes tinham dados para comparar.",

  "funil.concorrentes.titulo": "Os funis, concorrente por concorrente",
  "funil.concorrentes.texto":
    "Cada coluna é um concorrente, do anúncio às redes. Degrau apagado é degrau que o app não encontrou.",
  "funil.concorrentes.aguardando":
    "Os concorrentes aparecem aqui assim que o funil os escolher.",
  "funil.concorrentes.nenhum": "O funil não escolheu nenhum concorrente.",
  "funil.concorrente.posicao": "posição {n} no Google",

  "funil.caminho.titulo": "Caminho",
  "funil.caminho.nenhum": "Nenhum degrau encontrado",
  "funil.caminho.anuncio": "Anúncio",
  "funil.caminho.pagina": "Página",
  "funil.caminho.checkout": "Checkout",
  "funil.caminho.whatsapp": "WhatsApp",
  "funil.caminho.formulario": "Formulário",
  "funil.caminho.redes": "Redes",

  "funil.degrau.anuncios": "Anúncios",
  "funil.degrau.pagina": "Página",
  "funil.degrau.chamada": "Chamada",
  "funil.degrau.redes": "Redes",
  "funil.falta.nao_encontrado": "Não encontrado",
  "funil.falta.nao_pedido": "Não pedido neste funil",
  "funil.falta.andando": "Ainda não chegou aqui",
  "funil.falta.interrompido": "O funil parou antes desta etapa",
  "funil.falta.falhou": "Esta etapa falhou",
  "funil.anuncios.destino": "Destino mais comum: {destino}",
  "funil.anuncios.destinoRotulo": "Destino mais comum:",
  "funil.anuncios.ver": "Ver os anúncios",
  "funil.pagina.promessa": "Promessa",
  "funil.pagina.oferta": "Oferta",
  "funil.pagina.preco": "Preço",
  "funil.chamada.checkout": "Checkout",
  "funil.chamada.checkoutDe": "Checkout {plataforma}",
  "funil.chamada.whatsapp": "WhatsApp",
  "funil.chamada.formulario": "Formulário",

  "funil.copiar.botao": "Copiar mapa do funil",
  "funil.copiar.copiado": "Mapa copiado.",
  "funil.copiar.falhou":
    "O navegador não deixou copiar. Selecione o texto abaixo e copie à mão.",
  "funil.copiar.texto": "Mapa do funil em texto",
  "funil.mapa.titulo": "Mapa do funil: {termo}",
  "funil.mapa.contexto_one": "{pais} · {data} · {count} concorrente",
  "funil.mapa.contexto_other": "{pais} · {data} · {count} concorrentes",
  "funil.mapa.concorrentes": "Concorrentes",

  "funil.erro.servidorFora": "O servidor está desligado",
  "funil.erro.naoEncontrado": "Funil não encontrado",
  "funil.erro.naoAbriu": "Não consegui abrir o funil",
  "funil.erro.naoExiste": "Esse funil não existe neste projeto ou foi apagado.",
} satisfies Record<string, string>
