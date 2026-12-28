# Sistema-Disk: o caixa da loja no PC e no celular

Tudo fica guardado no PC da loja. Não precisa de internet, de conta nem de mensalidade.

## 1. No PC da loja (Windows 10 ou 11)

1. Abra o arquivo **Sistema-Disk-1.4.0-instalador.exe**. Se veio o **instalador-leve**, este PC precisa de internet só na hora de instalar: ele baixa cerca de 200 MB.
2. O Windows deve mostrar um aviso azul, porque o programa não tem o selo pago da Microsoft. Clique em **Mais informações** e em **Executar assim mesmo**.
3. Depois ele pergunta se o Sistema-Disk pode fazer alterações. Clique em **Sim**: é o que deixa os celulares falarem com o PC.
4. O Sistema-Disk abre sozinho. Preencha o nome da loja, o seu nome e um PIN de 6 números.
5. Aparece um **código de emergência**. Tire uma foto: ele troca o PIN do Admin se você esquecer.

Depois, em **Ajustes**: em **Pessoas**, cadastre os vendedores. Eles entram só tocando no nome; para pedir PIN de alguém, ligue **Pedir PIN para entrar**. Em **Importar planilha**, traga produtos e clientes do Nex em CSV.

## 2. Em cada celular (Android 8 ou mais novo)

1. Mande o arquivo **Sistema-Disk-1.4.0.apk** para o celular (WhatsApp, Google Drive ou cabo) e toque nele. Permita a instalação. Se o Play Protect avisar que não conhece o aplicativo, escolha **Instalar assim mesmo**.
2. Com o celular no Wi-Fi da loja, abra o Sistema-Disk. Ele acha a loja sozinho.
3. Digite o PIN do Admin uma vez. Dali em diante cada um entra tocando no próprio nome, e o Admin com o PIN.

**Não achou a loja? Use o QR Code:**

1. No PC, entre como Admin e abra **Conectar dispositivos**, no menu.
2. No celular, toque em **Escanear QR Code** e aponte para a tela do PC. Ele conecta na hora, sem o PIN do Admin.

O celular precisa estar no mesmo Wi-Fi do PC também neste caso. Cada QR Code vale 15 minutos e serve para um aparelho; depois aparece outro.

**Outro PC:** instale igual. Ele também acha a loja sozinho. **iPhone** não aceita APK.

## O que precisa saber

- **O PC da loja precisa ficar ligado** para os aparelhos trocarem dados. Fechar a janela não desliga: ele continua no cantinho, ao lado do relógio, e abre junto com o Windows.
- **PC desligado ou celular fora do Wi-Fi:** o celular continua vendendo, abrindo e fechando caixa, cadastrando cliente e recebendo fiado. Quando volta, manda tudo sozinho. Produtos, estoque, contas, relatórios e cancelamentos esperam a conexão.
- Para entrar sem conexão, a pessoa precisa ter entrado pelo menos uma vez com conexão naquele aparelho.
- **Faltou luz:** o que já foi concluído está gravado. Ao abrir, a venda em andamento volta.
- Não desinstale nem limpe os dados do Sistema-Disk com registros esperando envio: eles ainda só existem naquele aparelho.
- Se os clientes usam o seu Wi-Fi, ligue a rede de visitantes do roteador para eles e deixe a loja na principal.

## Dia a dia

| Tecla | O que faz | Tecla | O que faz |
|---|---|---|---|
| F2 | Concluir | F5 | Cliente |
| F3 | Desconto | F6 | Vendedor |
| F4 | Observação | F9 | Entrega |

- **Últimas vendas**, no Início: mostra os produtos, a quantidade, o pagamento e o horário de cada uma. Toque duas vezes em uma venda para abrir ela inteira. O vendedor só vê as dele.
- Leitor de código de barras: ligue no USB e passe o produto na tela Vender. `3*` antes do código lança 3 unidades.
- Relatórios em Excel e PDF vão para a pasta **Downloads**.

## Cópia de segurança (automática)

- No PC: várias vezes ao dia, na pasta **Documentos, Sistema-Disk - cópias** (ou **Tampinha - cópias**, se você começou antes da troca de nome). Se o OneDrive estiver ligado nessa pasta, ela também vai para a nuvem.
- No celular: quando o Admin entra, fica uma cópia na pasta **Downloads** (as 3 mais novas).
- As cópias só abrem com o PIN do Admin.

**O PC quebrou:** instale o Sistema-Disk em outro, clique em **Trazer a loja de uma cópia de segurança**, escolha o arquivo mais novo e digite o PIN. Volta tudo, e os celulares se conectam sozinhos. O que foi vendido depois da última cópia pode faltar, por isso vale entrar todo dia no celular como Admin.

## Se algo der errado

- **O celular não acha o PC:** confira se os dois estão no mesmo Wi-Fi e se o Sistema-Disk está aberto no PC. No PC, em **Conectar dispositivos**, veja se aparece **Liberar agora**. Se ainda não achar, escaneie o QR Code dessa tela.
- **O celular já conectava e parou de achar o PC:** toque na nuvem, no alto da tela, e em **Escanear o QR Code do PC da loja**. As vendas guardadas nele continuam lá e são enviadas.
- **Esqueci o PIN do Admin:** na tela do PIN, toque em **Esqueci o PIN** e use o código de emergência. Outro Admin também pode trocar em Ajustes, Pessoas.
- **Atualizar:** instale o arquivo novo por cima, no PC e nos celulares. Os dados continuam. Quem tinha o **Tampinha** (o nome antigo) faz igual: ele vira Sistema-Disk com tudo o que já estava lá. O APK novo precisa ser assinado com a mesma chave: guarde o **chave-do-apk.zip** e não passe para ninguém.

## Ainda não tem

Nota fiscal e catálogo online. O Pix é registrado à mão: confira no banco antes de concluir.
