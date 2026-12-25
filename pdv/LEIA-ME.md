# Tampinha: o caixa da loja no PC e no celular

## 1. Colocar no ar (uma vez, uns 5 minutos)

1. Crie uma conta grátis em **cloudflare.com**.
2. No menu, abra **Workers & Pages**, crie um projeto de **Pages** e escolha a opção de **enviar arquivos** (Direct Upload).
3. Dê um nome (vira o endereço, por exemplo `minhaloja.pages.dev`) e arraste o arquivo **tampinha.zip**.
4. Abra o endereço que aparecer. O botão **Ver a demonstração** já funciona, sem mais nada.

## 2. Criar o banco de dados (uma vez, uns 5 minutos)

1. Crie uma conta grátis em **supabase.com** e um projeto novo. Escolha a região **São Paulo**. Guarde a senha do banco.
2. No menu, abra **SQL Editor**, cole o conteúdo inteiro do arquivo **instalar.sql** e clique em **Run**. Se aparecer um aviso de que o arquivo apaga ou altera coisas, confirme: ele só mexe no que é do Tampinha.
3. No resultado aparece **CÓDIGO DE INSTALAÇÃO**. Anote. Quem tem esse código vira o Admin, então não passe para ninguém.
4. Clique em **Connect**, no alto da página, e copie a **Project URL** e a **Publishable key**. A chave que começa com `sb_secret_` ou se chama `service_role` nunca deve ser usada aqui.

## 3. Abrir a loja

1. No PC, abra o endereço do passo 1 e clique em **Usar na minha loja**.
2. Cole a Project URL e a Publishable key. Depois preencha o código, o nome da loja, o seu nome e um PIN de 6 números.
3. Instale: no Chrome ou Edge, clique no ícone de instalar na barra de endereço.
4. Em **Ajustes, Pessoas**, cadastre os vendedores. Cada um com o próprio PIN.
5. Em **Ajustes, Importar planilha**, traga os produtos e clientes do Nex em CSV.

**Celular Android:** no PC, abra **Ajustes, Aparelhos, Conectar aparelho** e aponte a câmera para o quadrado. Depois, no menu do Chrome, toque em **Instalar aplicativo**.

**iPhone:** abra o endereço no Safari, toque em Compartilhar e em **Adicionar à Tela de Início**. Abra pelo ícone, toque em **Usar na minha loja** e cole o link do botão **Copiar link** (o mesmo lugar do quadrado).

## Dia a dia

| Tecla | O que faz | Tecla | O que faz |
|---|---|---|---|
| F2 | Concluir | F5 | Cliente |
| F3 | Desconto | F6 | Vendedor |
| F4 | Observação | F9 | Entrega |

- Leitor de código de barras: ligue no USB e passe o produto na tela Vender. `3*` antes do código lança 3 unidades.
- **Sem internet** dá para entrar, abrir e fechar caixa, vender, guardar pedido, cadastrar cliente e receber fiado. O número ao lado da nuvem mostra o que falta enviar. Produtos, estoque, contas, relatórios e cancelamentos precisam de internet.
- A pessoa precisa ter entrado pelo menos uma vez com internet naquele aparelho para conseguir entrar sem ela.
- Não limpe os dados do navegador com registros esperando envio: eles ainda só existem naquele aparelho.

## Limites do plano grátis

- **Supabase:** banco de até 500 MB. No teste, 30 mil vendas ocuparam uns 60 MB, mais até 120 MB de cópias. O espaço usado aparece em Ajustes, Cópia de segurança.
- **Supabase pausa o projeto depois de 7 dias sem uso** (férias, por exemplo). Nada se perde: entre no painel e clique em **Restore**. O plano pago não pausa.
- O plano grátis do Supabase não inclui backup próprio. Por isso o Tampinha faz o dele, todo dia às 4h.
- **Cloudflare Pages:** até 1.000 arquivos por envio e 25 MB por arquivo. O Tampinha usa menos de 100 arquivos.

## Cópia de segurança

- Automática todo dia às 4h, dentro do banco: últimos 7 dias e o dia 1º de cada mês.
- Em **Ajustes, Cópia de segurança**, ligue **Baixar sozinho uma vez por dia** no PC da loja. Essa cópia fica fora do Supabase e salva a loja se a conta tiver problema.

## Se algo der errado (SQL Editor do Supabase)

- **Esqueci o PIN do Admin ou perdi os aparelhos:** rode `select pdv.recuperar_acesso();`. Aparecem um PIN provisório e um código para conectar um aparelho.
- **Voltar uma cópia num banco novo:** rode o `instalar.sql` no projeto novo e depois `select pdv.restaurar($copia$COLE AQUI O CONTEÚDO DA CÓPIA$copia$::jsonb);` e em seguida `select pdv.recuperar_acesso();`.
- **Atualizar o sistema:** rode o `instalar.sql` novo (não apaga nada) e envie o `tampinha.zip` novo no mesmo projeto do Cloudflare.

## Ainda não tem

Nota fiscal e catálogo online. O Pix é registrado à mão: confira no banco antes de concluir.
