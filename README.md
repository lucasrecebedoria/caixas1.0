# Relatório de Diferenças — Move Buss

Site estático (HTML/CSS/JS) usando Firebase Auth, Firestore e Storage.

## Como usar
1. Publique este site (pasta) no GitHub Pages ou qualquer servidor estático.
2. No primeiro acesso, cadastre usuários pelo botão **Cadastrar novo usuário**. O cadastro cria um documento
   na coleção `usuarios` do Firestore com os campos: `uid, matricula, nome, role`.
3. As matrículas `6266`, `4144` e `70029` recebem `role: "admin"` automaticamente.
4. Usuário comum visualiza apenas seus relatórios (últimos 15 expandidos; antigos minimizados).
5. Administrador:
   - Pode criar, editar e excluir relatórios.
   - Filtra por matrícula e vê os últimos 20 relatórios sem filtro; mais antigos só via filtros/consulta.
   - Botão **Resumo do Recebedor** mostra totais de folha e diferenças positivas/negativas por mês.
   - Em **Pós Conferência**, admin pode escrever notas, anexar/visualizar/excluir imagem.

## Estrutura das coleções (Firestore)
- **usuarios** (sem acentos por compatibilidade)
  - `uid` (string, id do auth)
  - `matricula` (string)
  - `nome` (string)
  - `role` ("admin" | "user")
  - `createdAt` (ISO string)

- **relatorios**
  - `dataCaixa` (YYYY-MM-DD)
  - `matricula` (string)
  - `valorFolha` (number)
  - `valorDinheiro` (number)
  - `diferenca` (number) — `valorDinheiro - valorFolha`
  - `observacao` (string)
  - `posTexto` (string)
  - `posEditado` (boolean)
  - `posEditadoEm` (ISO string)
  - `posImagePath` (string | null) — caminho no Storage
  - `posImageUrl` (string | null)
  - `createdAt` (ISO string)
  - `ownerMatricula` (string)

> **Como criar coleções:** No console do Firebase, abra **Firestore Database** → **Start collection**.
  Digite `usuarios` para a coleção de usuários (ou clique em “Create collection” quando salvar o primeiro documento automaticamente pelo site).
  Faça o mesmo para `relatorios`. Você pode criar as coleções manualmente, mas o próprio app criará os documentos e as coleções automaticamente quando o primeiro item for salvo.

## Observações
- Este projeto usa emails sintéticos `MATRICULA@movebuss.local` só para o Auth (não envia emails).
- Ajuste as regras de segurança do Firestore e Storage no console do Firebase para restringir leitura/escrita conforme sua política.
