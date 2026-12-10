# Registro de decisões

Decisões do responsável do projeto, por tema. Cada item diz o que foi decidido e o que foi descartado.

## Postura do app
- Gatilho de reprovação (CMR e PFC) **só sinaliza**; a decisão é do responsável técnico com justificativa. Descartado: reprovação automática que bloqueia.
- Sem "engessar": o app aponta, o responsável decide.

- PGR "não requer atualização" sem parecer é permitido com justificativa registrada. Descartado: exigir parecer anexo para dispensar a atualização do PGR.

## Leitura de FDS
- Erro de leitura do PDF não pode travar a tela nem exigir correção de código: o app oferece correção manual dos dados lidos, colar seção e seguir com justificativa. Descartado: tratar cada PDF com ajuste no leitor.

## Estoque
- Regra **estrita**: só conta o que teve entrada registrada. A lista importada da era FISPQ é fila de trabalho, não estoque.
- O app controla estoque **só de insumos**. Carga do terminal (gasolina, álcool, querosene...) fica **fora**: o controle é de outro sistema da empresa.
- Saldo corrente (entradas menos saídas, com saída parcial e ajuste por contagem), em **kg ou L** à escolha por produto, com densidade para converter.
- **Um único local por produto**: não se coloca o mesmo produto em vários locais.
- Passo 11 do insumo: obrigatório informar se já está no terminal, quantidade, unidade (e densidade) e local; o resto (quantidade máxima, temperatura máxima, dados de água) é opcional, com ajuda.
- A decisão reabre sozinha a etapa que ficou sem resposta, em vez de deixar a pergunta para o fim.

## PGR e PCMSO
- Duas consultorias distintas: ficha própria para cada uma, com quadro de retorno. Quadro de exposição (funções, expostos, frequência, duração) em branco na ficha, sem etapa nova de coleta. Sem resumo em lote dos produtos.
- Painel consolidado (menu PGR e PCMSO) com filtros por situação e consultoria, impressão e resumo no Painel, para gerenciar o que falta enviar e o que falta retorno.

## Cadastro e envio
- Produto novo só entra na lista de produtos quando a análise é iniciada (nome, FDS ou outro dado); abrir "Nova homologação" e sair não cria cadastro.
- E-mail às consultorias com a ficha em **Word** anexada (editável): arquivo .eml (rascunho no Outlook), porque o mailto: não aceita anexo. A consultoria preenche o quadro de retorno, assina e devolve em PDF assinado. O texto não leva assinatura do app (a do Outlook fecha a mensagem; marca `_MailAutoSig` no fim). O PDF devolvido **não é guardado no app** (pesaria o banco e as cópias): fica no sistema de documentos da empresa, e o app registra a referência. Cada ficha tem código único.

## Identidade do app
- Outros clientes podem usar o app com a **própria logo** (menu, início, documentos). O crédito de autoria "Desenvolvido por Orbit 360 Consultoria" permanece, discreto, sem a logo da Orbit 360.

## Publicação e dados
- O app roda **localmente**; nada será publicado (TI fechada, risco de LGPD). Descartado: hospedar em site público.
- Dados no navegador, com backup em arquivo; migrado para IndexedDB por causa do limite do localStorage (FDS reais completas passam de dezenas de produtos).
- O e-mail pessoal padrão foi removido; o e-mail das ações abre o programa de e-mail do usuário.

## Risco
- Matriz de risco do guia, adaptada às lentes de **meio ambiente** e **PSM**. **PSIF não se aplica** a essas lentes.
- Critérios ambientais e de PSM propostos pelo assistente: a validar pelo responsável.

## Tanques e granel
- **NR-13 e gerenciador de integridade ficam fora** do app.
- **MOC fica fora do app**: o app só levanta se é necessário e registra se foi feito.
- Tanques **multiuso**: sem cativação de produto a tanque; perfil de exigências do produto para qualquer tanque.
- Compatibilidade no terminal: **não usar a NBR 17160** nem como aproximação. Usar Seção 10 das FDS e consulta externa (CAMEO) registrada com fonte e data.
- Bacias de contenção cadastradas só com a lista de produtos de cada uma (e prazo de atualização).

## Documentos
- Dossiê de evidência por **local** e do **terminal**, em versão **completa** e **resumida** (cliente ou órgão).
- Lista de inspeção em campo para imprimir; modelo de planilha para a fila de homologação.
- Plano de ação: cada ação pode ser editada (texto) ou eliminada (com motivo registrado e possibilidade de restaurar), e o usuário pode adicionar ações manuais.
- Logotipo editável: inserir, trocar, tirar ou voltar ao padrão.

## Citação legal
- Resolução ANTT 5.947/21 (revogada) substituída por **5.998/2022**.

## Pendências
- Ficha de emergência por número ONU: aguarda o ERG ou o manual da ABIQUIM enviado pelo usuário.
- Checklist de tanques: aguarda a NBR 17505-2 e a NR-20.
- Revisão por especialista das bases próprias (alternativas, cenários, escalas) e abertura dos `.docx` no Word real.
