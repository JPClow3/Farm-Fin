# Consulta financeira da etapa 3

No Farm-Fin, entre em **Atividades acadêmicas → Consulta financeira**. Escolha o método, escreva a pergunta e clique em **Consultar**. Cada resposta mostra o modelo e os registros recuperados. O identificador entre colchetes remete a uma fonte que pode ser expandida na tela.

| Método | Pergunta para o banco de exemplo | O que conferir |
| --- | --- | --- |
| Busca simples | Qual o valor e o vencimento de cada parcela da NF 45892? | Duas parcelas de R$ 1.625,00, com vencimentos em 12/12/2026 e 12/01/2027. |
| Busca semântica | Qual compra forneceu combustível para os tratores, de quem compramos e quanto custou? | Compra de óleo diesel S10 do Posto Horizonte Rural por R$ 3.250,00. A pergunta usa termos diferentes dos que aparecem na nota. |

## Capturas da entrega

[Resultado da busca simples](./busca-simples.png) · [Resultado da busca semântica](./busca-semantica.png)

As capturas mostram respostas da API da OpenAI sobre o banco de demonstração, com a nota fiscal usada como fonte expandida.

## Como os registros chegam à resposta

O servidor verifica a sessão e consulta as tabelas da etapa 2 para a organização do usuário. Cada nota reúne pessoa, produtos, classificações, vencimentos, valores e status. Os cadastros independentes também podem ser recuperados. O PostgreSQL calcula os totais gerais dos movimentos ativos a pagar e a receber.

A busca simples normaliza acentos e números de notas e ordena os registros pela presença e raridade dos termos. A busca semântica usa `text-embedding-3-small` para representar a pergunta e os textos em vetores de 512 dimensões. Ela ordena os resultados pela similaridade do cosseno. Cada consulta relê os registros atuais. Um cache limitado em memória reaproveita os vetores de textos que continuam iguais na mesma organização.

Nos dois modos, o servidor envia a pergunta e até seis trechos à Responses API. O modelo padrão é `gpt-5.4-mini`, escolhido para redigir respostas curtas a partir de evidências em português. A instrução exige que ele cite as fontes, informe quando faltam dados e use os totais calculados pelo banco para perguntas sobre o conjunto completo. CPF e CNPJ não são selecionados pela consulta.

## Ambiente local

A aplicação usa as dependências e o PostgreSQL do Farm-Fin. São necessárias as migrações até `0007_nf_product_catalog.sql`. A integração usa `OPENAI_API_KEY` no servidor. A variável opcional `OPENAI_RESPONSE_MODEL` permite trocar o modelo de resposta. Para reproduzir as consultas da tabela, o arquivo [exemplo.sql](./exemplo.sql) cria três notas fictícias e seus cadastros em uma organização de demonstração. Execute esse arquivo em um banco de teste recém-migrado.

## Verificação da entrega

Com o banco de exemplo, a chave e o servidor local ativos, execute o teste de navegador a partir da raiz do projeto.

```sh
FARMFIN_N3_LIVE=1 npx playwright test e2e/consulta.spec.ts --grep 'captura respostas reais'
```

Em desenvolvimento, o teste usa uma sessão local de demonstração. Para validar uma conta por senha, disponibilize as variáveis de teste `FARMFIN_N3_TEST_USER` e `FARMFIN_N3_TEST_PASSWORD` no ambiente do processo.

O teste abre a tela, envia as duas perguntas à integração real e confere os montantes, datas e a citação da nota. Após cada resposta aprovada, salva a captura em `docs/etapa-3/busca-simples.png` ou `docs/etapa-3/busca-semantica.png`. O teste comum de interface usa respostas simuladas e não produz os prints da entrega.
