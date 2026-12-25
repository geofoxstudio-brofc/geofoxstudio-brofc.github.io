# Tampinha: o caixa da loja no PC e no celular

## 1. Instalar

**No PC (Windows 10 ou 11):**
1. Abra o arquivo **Tampinha-1.0.0-instalador.exe**.
2. O Windows deve mostrar um aviso azul, porque o programa não tem o selo pago da Microsoft. Clique em **Mais informações** e em **Executar assim mesmo**.
3. O Tampinha abre sozinho no fim e fica com um ícone na área de trabalho.

**No celular Android (8 ou mais novo):**
1. Mande o arquivo **Tampinha-1.0.0.apk** para o celular (WhatsApp, Google Drive ou cabo) e toque nele.
2. O Android pede para permitir a instalação por aquele aplicativo. Permita e toque em **Instalar**. Se o Play Protect avisar que não conhece o aplicativo, escolha **Instalar assim mesmo**.

Nos dois, o botão **Ver a demonstração** já funciona, sem mais nada.

## 2. Criar o banco de dados (uma vez, uns 5 minutos)

É ele que junta o PC e os celulares.

1. Crie uma conta grátis em **supabase.com** e um projeto novo. Escolha a região **São Paulo**. Guarde a senha do banco.
2. No menu, abra **SQL Editor**, cole o conteúdo inteiro do arquivo **instalar.sql** e clique em **Run**. Se aparecer um aviso de que o arquivo apaga ou altera coisas, confirme: ele só mexe no que é do Tampinha.
3. No resultado aparece **CÓDIGO DE INSTALAÇÃO**. Anote. Quem tem esse código vira o Admin, então não passe para ninguém.
4. Clique em **Connect**, no alto da página, e copie a **Project URL** e a **Publishable key**. A chave que começa com `sb_secret_` ou se chama `service_role` nunca deve ser usada aqui.

## 3. Abrir a loja

1. No PC, abra o Tampinha e clique em **Usar na minha loja**.
2. Cole a Project URL e a Publishable key. Depois preencha o código, o nome da loja, o seu nome e um PIN de 6 números.
3. Em **Ajustes, Pessoas**, cadastre os vendedores. Cada um com o próprio PIN.
4. Em **Ajustes, Importar planilha**, traga os produtos e clientes do Nex em CSV.

**Conectar um celular:** no PC, abra **Ajustes, Aparelhos, Conectar aparelho**. No celular, abra o Tampinha, toque em **Conectar à loja** e leia o quadrado com a câmera.

**Conectar outro PC:** clique em **Copiar link**, mande para o outro PC e cole em **Conectar à loja**.

O quadrado e o link valem 15 minutos e uma vez só.

**iPhone:** não aceita APK. Só pelo navegador, veja "Usar pelo navegador" no fim.

## Dia a dia

| Tecla | O que faz | Tecla | O que faz |
|---|---|---|---|
| F2 | Concluir | F5 | Cliente |
| F3 | Desconto | F6 | Vendedor |
| F4 | Observação | F9 | Entrega |

- Leitor de código de barras: ligue no USB e passe o produto na tela Vender. `3*` antes do código lança 3 unidades.
- **Sem internet** dá para entrar, abrir e fechar caixa, vender, guardar pedido, cadastrar cliente e receber fiado. O número ao lado da nuvem mostra o que falta enviar. Produtos, estoque, contas, relatórios e cancelamentos precisam de internet.
- A pessoa precisa ter entrado pelo menos uma vez com internet naquele aparelho para conseguir entrar sem ela.
- Não desinstale nem limpe os dados do Tampinha com registros esperando envio: eles ainda só existem naquele aparelho.
- Relatórios em Excel e PDF vão para a pasta **Downloads**.

## Limites do plano grátis

- **Supabase:** banco de até 500 MB. No teste, 30 mil vendas ocuparam uns 60 MB, mais até 120 MB de cópias. O espaço usado aparece em Ajustes, Cópia de segurança.
- **Supabase pausa o projeto depois de 7 dias sem uso** (férias, por exemplo). Nada se perde: entre no painel e clique em **Restore**. O plano pago não pausa.
- O plano grátis do Supabase não inclui backup próprio. Por isso o Tampinha faz o dele, todo dia às 4h.

## Cópia de segurança

- Automática todo dia às 4h, dentro do banco: últimos 7 dias e o dia 1º de cada mês.
- Em **Ajustes, Cópia de segurança**, ligue **Baixar sozinho uma vez por dia** no PC da loja. Essa cópia fica fora do Supabase e salva a loja se a conta tiver problema.

## Se algo der errado (SQL Editor do Supabase)

- **Esqueci o PIN do Admin ou perdi os aparelhos:** rode `select pdv.recuperar_acesso();`. Aparecem um PIN provisório e um código para conectar um aparelho.
- **Voltar uma cópia num banco novo:** rode o `instalar.sql` no projeto novo e depois `select pdv.restaurar($copia$COLE AQUI O CONTEÚDO DA CÓPIA$copia$::jsonb);` e em seguida `select pdv.recuperar_acesso();`.
- **Atualizar o sistema:** rode o `instalar.sql` novo (não apaga nada) e instale o APK e o .exe novos por cima dos antigos. Os dados continuam. O APK novo precisa ser assinado com a mesma chave: guarde a pasta **chave-do-apk** e não passe para ninguém. Sem ela, o celular recusa a atualização e é preciso desinstalar antes.

## Ainda não tem

Nota fiscal e catálogo online. O Pix é registrado à mão: confira no banco antes de concluir.

## Usar pelo navegador (iPhone, opcional)

1. Crie uma conta grátis em **cloudflare.com**. Em **Workers & Pages**, crie um projeto de **Pages** com **envio de arquivos** (Direct Upload) e arraste o **tampinha.zip**.
2. No iPhone, abra o endereço no Safari, toque em Compartilhar e em **Adicionar à Tela de Início**.
3. Abra pelo ícone, toque em **Conectar à loja** e leia o quadrado do PC ou cole o link.
