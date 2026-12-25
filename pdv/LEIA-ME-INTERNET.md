# Versão pela internet (opcional)

O Sistema-Disk normal guarda tudo no PC da loja e não precisa disto. Esta versão roda no navegador, usa um banco grátis do Supabase e serve para iPhone ou para acompanhar a loja de longe. É outra loja: ela não conversa com a que está no PC.

## 1. Criar o banco de dados (uma vez, uns 5 minutos)

É ele que junta o PC e os celulares.

1. Crie uma conta grátis em **supabase.com** e um projeto novo. Escolha a região **São Paulo**. Guarde a senha do banco.
2. No menu, abra **SQL Editor**, cole o conteúdo inteiro do arquivo **instalar.sql** e clique em **Run**. Se aparecer um aviso de que o arquivo apaga ou altera coisas, confirme: ele só mexe no que é do Sistema-Disk.
3. No resultado aparece **CÓDIGO DE INSTALAÇÃO**. Anote. Quem tem esse código vira o Admin, então não passe para ninguém.
4. Clique em **Connect**, no alto da página, e copie a **Project URL** e a **Publishable key**. A chave que começa com `sb_secret_` ou se chama `service_role` nunca deve ser usada aqui.

## 2. Colocar no ar e abrir a loja

1. Crie uma conta grátis em **cloudflare.com**. Em **Workers & Pages**, crie um projeto de **Pages** com **envio de arquivos** (Direct Upload) e arraste a pasta do sistema (sem as pastas `apps` e `testes`).
2. Abra o endereço no PC, clique em **Usar na minha loja**, cole a Project URL e a Publishable key e preencha o código, o nome da loja, o seu nome e um PIN de 6 números.
3. No outro aparelho, leia o QR Code de **Conectar dispositivos**, no menu. No iPhone, abra no Safari, toque em Compartilhar, em **Adicionar à Tela de Início**, e conecte abrindo pelo ícone.

## Limites do plano grátis

- **Supabase:** banco de até 500 MB. No teste, 30 mil vendas ocuparam uns 60 MB, mais até 120 MB de cópias. O espaço usado aparece em Ajustes, Cópia de segurança.
- **Supabase pausa o projeto depois de 7 dias sem uso** (férias, por exemplo). Nada se perde: entre no painel e clique em **Restore**. O plano pago não pausa.
- O plano grátis do Supabase não inclui backup próprio. Por isso o Sistema-Disk faz o dele, todo dia às 4h.

## Se algo der errado (SQL Editor do Supabase)

- **Esqueci o PIN do Admin ou perdi os aparelhos:** rode `select pdv.recuperar_acesso();`. Aparecem um PIN provisório e um código para conectar um aparelho.
- **Voltar uma cópia num banco novo:** rode o `instalar.sql` no projeto novo e depois `select pdv.restaurar($copia$COLE AQUI O CONTEÚDO DA CÓPIA$copia$::jsonb);` e em seguida `select pdv.recuperar_acesso();`.
- **Atualizar o sistema:** rode o `instalar.sql` novo (não apaga nada) e envie a pasta nova para o Cloudflare.
