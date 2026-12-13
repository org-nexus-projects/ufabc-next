# ADR 0002: Correspondência entre curso do Moodle e Component

## Contexto

`components_archives_processing` percorre os cursos do Moodle de um usuário e, para cada
curso, precisa achar o `Component` correspondente antes de arquivar os PDFs. Sem
correspondência, os arquivos nunca chegam ao S3 e o curso não tem acervo.

O matcher atual (`apps/core/src/services/archive-engine.ts`) encadeia quatro estratégias —
código + docente, só código, palavras-chave + docente, só palavras-chave — e repete tudo em
duas passadas (com season e sem season). Cada estratégia termina em um `findOne` ordenado por
`{ quad: -1, year: -1 }`, então:

- quando o código existe em mais de uma turma, o primeiro documento vence (escolha arbitrária);
- a passada sem season casa a oferta mais recente, que pode ser de outro quadrimestre;
- o nome do docente entra nas palavras-chave usadas contra `disciplina`;
- `codigo` é comparado por igualdade, e o Moodle quase sempre escreve o código sem o sufixo de
  curricularização (`BCJ0203` × `BCJ0203-15`);
- `enrolledCodigos` nunca é preenchido pelo controller (`components-service.ts` → job);
- `Component.moodleCourseId` é escrito, nunca lido, e não tem índice (`sparse: true` no campo
  não cria índice).

Medições em produção (2026-12, datasets `ufabc-next` no Axiom e `ufabc-matricula` no Mongo):

| Fato | Número |
|---|---|
| falhas "No matching component found" em 7 dias | 415, em 36 nomes distintos |
| nomes distintos sem nenhum código de disciplina | 307 de 500 (61%) |
| nomes com o token completo de turma (`DA1MCZA006-17SA`) | 89 de 500 (18%) |
| códigos de 2026:3 com mais de uma turma | 272 de 426 |
| grupos (código, docente de teoria) com mais de um `Component` em 2026:3 | 261 de 658 |
| pares (`moodleCourseId`, `season`) mapeados para mais de um `Component` | 48, alguns entre disciplinas diferentes |
| falhas ao buscar a página do curso no Moodle, em 48h | 39 (redirect loop e timeout) |

Um curso do Moodle é a oferta de uma turma, mas alguns shells cobrem várias turmas
(`BCJ0203 - 2026.2 - Turmas DA4, DA5 e DA6`). Os arquivos são guardados por `Component`.

## Decisão

### 1. Correspondência por evidência acumulada, com season obrigatória

O matcher deixa de ter estratégias concorrentes e passa a resolver, em uma única passada:

1. **Mapeamento salvo**: par (`moodleCourseId`, `season`) já resolvido encerra o trabalho.
2. **Season**: extraída do nome (`2026.Q3`, `Q3.2026`, `3Q26`, `26.3`, ...) e, na falta dela,
   de `startdate` para o quadrimestre de arquivo. Sem season, não há correspondência.
3. **Conjunto base**, sempre limitado à season, no primeiro passo que devolver algo:
   token de `uf_cod_turma`, código (`codigo` comparado por prefixo, ignorando `-\d+`),
   `Subject` por nome ou alias, janelas de palavras-chave do nome limpo.
4. **Estreitamento**, enquanto o conjunto tiver mais de um: tokens de turma, turno e campus,
   docentes de teoria/prática, RA do solicitante. Um filtro que esvazia o conjunto é
   descartado e registrado (nomes de curso mentem: `DBCL0308-15SA` não existe).
5. **Veredito**: o conjunto com exatamente um `Component` é correspondência. Mais de um é
   ambiguidade; zero é ausência de correspondência.

Regras invariantes:

- nenhuma correspondência cruza seasons; a segunda passada sem season é removida;
- ambiguidade nunca é resolvida por ordenação, popularidade ou "primeiro documento";
- docente desempata, nunca casa sozinho, e continua sem criar `Teacher`;
- `enrolledCodigos` é removido; o filtro de matrícula passa a ser o RA do solicitante.

### 2. Correspondência persistida por (`moodleCourseId`, `season`)

Nova coleção `moodle_course_matches`, uma linha por par (`moodleCourseId`, `season`), com
`components`, `status`, `strategy`, `confidence`, `candidates`, `courseName` e
`lastAttemptAt`. Motivos: um id do Moodle é reutilizado entre seasons, a ambiguidade precisa
ser registrada em vez de descartada, e o conjunto resolve a fila de investigação sem tocar no
`Component`.

`Component.moodleCourseId` permanece como ponte desnormalizada; com fan-out, vários
`Component` compartilham o mesmo valor.

### 3. Várias turmas: arquivo replicado

Quando o nome enumera as turmas (`Turmas DA4, DA5 e DA6`), a correspondência é intencional e
devolve N `Component`. O PDF é baixado uma vez e replicado: um objeto por `Component`, no
caminho atual `/archives/<componentId>/<arquivo>`, e um documento por `Component` em
`component_archives`. Nenhuma migração de esquema e nenhum consumidor alterado (`monitoring`,
`extraction` e `ComponentPlan` seguem lendo `component`).

Duplicar bytes no S3 em shells multi-turma (cerca de 2% dos nomes) é aceito por ora. Se virar
custo relevante, a alternativa é um único objeto com `components: [ObjectId]`, registrada em
"Alternativas descartadas".

### 4. RA do solicitante desempata

`verifyUserForArchives` já resolve o `User` e o controller descarta o retorno. O `ra` passa a
acompanhar o job e, quando o conjunto ainda tem mais de um `Component`, restringe aos que têm
o RA em `alunos_matriculados`. O RA apenas estreita: se nenhum candidato contém o RA (caso de
docente), a dica é ignorada.

### 5. `Subject.alias` para apelidos de disciplina

`Subject` ganha `alias: string[]` (normalizado, indexado). Alimentação:

- iniciais do nome atual (`Geometria Analítica` → `GA`, `Introdução à Probabilidade e
  Estatística` → `IPE`);
- iniciais de nomes históricos da KB (`Funções de Várias Variáveis` → `FVV`), lidos de
  `dados/catalogo-disciplinas.csv` e das tabelas de convalidação;
- lista curada no repositório para o que sobra (`CSM`, `IAM`, `HCL`, `CVT`, `BECM`,
  `Transmassa`, `Neurobiomol`, ...).

Um alias precisa resolver para exatamente um `Subject`; caso contrário é ambiguidade. A KB não
tem dados de apelido de aluno (`get_subject("FVV")` não encontra nada); ela fornece a sigla
oficial, o nome histórico e `dados/turmas-ofertadas.csv` (`codigo_turma` ↔ disciplina).

### 6. Falha tipada e alerta por curso distinto

`ambiguous`, `unmatched` e `not-a-discipline` falham com código estável
(`MOODLE_MATCH_AMBIGUOUS`, `MOODLE_MATCH_UNMATCHED`, `MOODLE_MATCH_NOT_A_DISCIPLINE`),
carregando `courseName`, `season`, `candidates` e a estratégia tentada. Continua sendo
`UnrecoverableError`: o mesmo payload não melhora em retentativa.

O alerta conta **cursos distintos**, não ocorrências: `Q-ZERO 2026` sozinho falhou 111 vezes em
7 dias, e uma contagem bruta mantém o monitor vermelho para sempre. `MOODLE_MATCH_NOT_A_DISCIPLINE`
fica fora do alerta (shell de programa, curso de ambientação) e continua visível na fila.

### 7. Observabilidade

Um único evento `moodle_course_match` por curso, com `courseId`, `courseName`, `season`,
tokens extraídos, códigos candidatos, `teacherIds`, estratégia, `matchStatus`, candidatos e
duração. O campo é `matchStatus`, e não `status`, porque `status` já é inteiro no dataset
(resposta HTTP). Hoje são quatro linhas separadas e só uma carrega o nome do curso, o que impede
atribuir a decisão a um curso.

### 8. Índices

- `disciplinas`: `{ season: 1, codigo: 1 }`, `{ season: 1, uf_cod_turma: 1 }` e
  `{ moodleCourseId: 1 }` (não único);
- `moodle_course_matches`: único em `{ moodleCourseId: 1, season: 1 }`;
- `subjects`: `{ alias: 1 }`.

### 9. Camadas

A regra cruza `disciplinas`, `subjects` e `component_archives`, então não cabe no serviço de
uma tabela: vive no domínio.

```
job (components_archives_processing)
  -> ComponentsService (serviço da tabela; I/O do Moodle e dispatch da fila)
    -> MoodleCourseMatchDomain (regra: evidência, ambiguidade, correspondência)
      -> ComponentsRepository
      -> MoodleCourseMatchesRepository
      -> SubjectsRepository
```

- `apps/core/src/domain/moodle-course-match-domain.ts`: a regra de correspondência e a leitura
  do nome do curso. Nada disso é `utils`.
- `apps/core/src/services/components-service.ts`: `processMoodleCourse` orquestra o
  `ArchiveEngine` (extração de docentes e arquivos), chama o domínio e dispara o fluxo.
- `apps/core/src/jobs/components-archive-processing-flow.ts`: handler só monta o contexto
  (`globalTraceId`, `manager`, `session`) e chama o serviço; sem regra, repositório ou conector.
- `SubjectsRepository` expõe o índice de nomes/apelidos; o domínio mantém o cache de apelidos.

## Consequências

- Cursos que não deveriam ter acervo (shell de programa, ambientação) param de gerar
  correspondência errada e passam a falhar com código próprio.
- O acervo deixa de ser associado a uma turma arbitrária; quando não há evidência suficiente,
  a falha é explícita e investigável.
- Correspondências já gravadas de forma errada (48 pares com mais de um `Component`) precisam
  ser revalidadas: parte é fan-out legítimo, parte é erro a corrigir.
- Cursos antigos continuam funcionando: a season vem do nome e a busca é limitada a ela.
- O custo por curso cai (uma passada, cache por par) e a fila passa a ser a lista de trabalho
  de matching.

## Implantação

Produção roda com `autoIndex: false` (`packages/db/src/client.ts`), então os índices do
matcher não nascem com o deploy. Antes de habilitar o fluxo:

1. `node scripts/create-moodle-match-indexes.mjs --apply` cria o índice único
   (`moodleCourseId`, `season`) em `moodle_course_matches` e o `alias` em `subjects`.
   (`disciplinas.moodleCourseId_1` já existe em produção.)
2. `node scripts/seed-subject-aliases.mjs --apply` grava os apelidos curados (`FVV`, `CSM`);
   as iniciais do nome canônico são calculadas em tempo de execução.
3. Monitores: `Moodle archive matching gap` e `Moodle archive fetch failures`, ligados aos
   notificadores de operação já existentes.
4. Revalidar as 48 correspondências já gravadas com mais de um `Component` por
   (`moodleCourseId`, `season`): parte é fan-out legítimo, parte é erro da primeira versão.

## Alternativas descartadas

- **Segunda passada sem season**: ganha cobertura ao custo de associar arquivo de um
  quadrimestre a outro; descartada.
- **Escolher o `Component` mais recente ou com mais alunos**: transforma ausência de evidência
  em chute; descartada.
- **`component_archives.components: [ObjectId]` com um único objeto no S3**: modelo mais
  correto, mas mexe em modelo, índices parciais, monitoração e extração; replicar é suficiente
  por ora.
- **Correspondência só por docente**: ambíguo em 261 de 658 grupos de 2026:3; descartada.
- **Bloquear por lista de nomes (`Q-ZERO`, `Simulados ENADE`)**: envelhece mal; o critério é
  não ter código, `Subject`, docente nem duas palavras de disciplina.

## Pendências

- Confirmar com a coordenação se arquivos de shell multi-turma devem aparecer em todas as
  turmas (decisão atual) ou só na turma do solicitante.
- Tela de correspondência manual sobre `moodle_course_matches` fica para depois; até lá, a
  fila e o alerta são a superfície de investigação.
