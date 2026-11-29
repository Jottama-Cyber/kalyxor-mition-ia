# Initial foundation
- [x] Establish cinematic design system and shared studio navigation.
- [x] Create dashboard, creation workspace, library, credits, account, prepared entry and administration surfaces.
- [x] Define browser-safe audiovisual engine contracts without production calls or database changes.
- [x] Check navigation, creation controls, and desktop/mobile presentation.

# Authentication — stage 1
- [x] Add global session lifecycle and email signup/login/logout with existing Supabase.
- [x] Replace entry page and connect account/logout navigation without protecting routes.
- [x] Test validation, session lifecycle and private-only cache cleanup; verify public UI.
- [x] Deliver exact changed files, source and verification limits.
- [ ] Verify hosted signup/login/logout end-to-end: external unmanaged Supabase session is unavailable; hosted email settings and trigger execution remain unverified.

# Authentication centralizer — authorized stage 1 only
- [x] Implement browser-only session states, a single listener, revision control and explicit retry.
- [x] Integrate AuthProvider and coordinate private cache on identity changes without altering routes.
- [x] Run existing and concurrency tests; inspect automatic compilation and TypeScript evidence.
- [x] Deliver audit evidence and limitations without starting stage 2.
- [x] Etapa 2.1: layout protegido, migração de rotas privadas, redirect seguro, /admin restrito
- [x] WorkspaceProvider: seleção de estúdio e isolamento por identidade.

# Produto — roteiro aprovado
- [x] Etapa 1: salvar projetos pela RPC existente, biblioteca real e contagem no estúdio.
- [ ] Verificar criação → biblioteca → contagem com sessão real: acesso de teste indisponível no Supabase externo.
- [x] Etapa 2: página dedicada do projeto, roteiro atual e sequência paginada de cenas existentes (somente leitura).
- [ ] Verificar biblioteca → projeto → roteiro/cenas com sessão real: acesso de teste indisponível no Supabase externo.
- [x] Etapa 3a: adicionar cenas ao final da sequência (RPC append_scene).
- [x] Verificar adição de cena com sessão real: usuário criou a primeira cena pelo botão no estúdio.
- [x] Corrigir chamada da RPC de cena para usar o método do próprio cliente Supabase e testar o vínculo.
- [ ] Etapa 3b: editar e reordenar cenas.
- [ ] Etapa 4: versões de roteiro (próximo ciclo).
- [ ] Etapa 5: produção e mídias (depende do motor Python/FastAPI).
