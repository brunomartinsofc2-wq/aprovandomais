import {
  PBKDF2_ITERATIONS,
  addDays,
  addXp,
  checkAchievements,
  createRng,
  createUserBase,
  dayKey,
  emptyDb,
  getSubject,
  hashPassword,
  hashStr,
  startOfDay,
  uid,
} from "./core";
import type {
  AprovaDb,
  Difficulty,
  MaterialCategory,
  ProfilePrivacy,
  StudyRecord,
  SubjectId,
  User,
} from "./types";

const SUMMARY: Record<SubjectId, ReadonlyArray<string>> = {
  mat: [
    "Revisei funções do 2º grau e finalmente entendi como o vértice muda o gráfico.",
    "Resolvi uma lista de probabilidade e errei só por interpretação. Preciso ler o enunciado com calma.",
    "Fiz um resumo de razão e proporção usando exemplos de receitas e escalas de mapa.",
    "Treinei porcentagem com problemas de desconto sucessivo. Anotei os erros no caderno.",
    "Geometria espacial: montei um quadro com fórmulas de volume de prismas e cilindros.",
  ],
  red: [
    "Escrevi uma redação sobre desinformação e treinei a proposta de intervenção com os cinco elementos.",
    "Reescrevi o segundo parágrafo trocando repetições por conectivos mais variados.",
    "Montei um banco de repertórios: filmes, livros e dados do IBGE para o tema de cidadania.",
    "Corrigi minha própria redação usando a grade das 5 competências.",
  ],
  cn: [
    "Estudei genética mendeliana e treinei cruzamentos com heredogramas.",
    "Revisão de estequiometria: o segredo é balancear antes de qualquer conta.",
    "Fiz mapa mental de ecologia com cadeias alimentares e ciclos de matéria.",
    "Cinemática: gráficos de posição por tempo finalmente fizeram sentido.",
    "Resolvi questões de eletricidade e anotei os padrões de circuitos em série e paralelo.",
  ],
  lin: [
    "Li dois textos de gêneros diferentes e treinei identificar a intenção do autor.",
    "Revisei figuras de linguagem com exemplos de poemas modernistas.",
    "Fiz fichamento do Modernismo: primeira fase, segunda fase e características.",
    "Interpretação de texto: treinei achar a tese antes de olhar as alternativas.",
  ],
  hum: [
    "Resumi a Revolução Industrial e comparei as três fases com linha do tempo.",
    "Estudei a Era Vargas e montei um quadro com Estado Novo, CLT e populismo.",
    "Geopolítica: fiz esquema da Guerra Fria e seus conflitos indiretos.",
    "Revisão de urbanização brasileira com dados do último censo.",
  ],
};

const COMMENTS: ReadonlyArray<string> = [
  "Muito bom, vou usar esse método!",
  "Que organização. Parabéns pela constância!",
  "Pode compartilhar o resumo na biblioteca?",
  "Também travei nesse assunto, ajudou ver o seu caminho.",
  "Caderno lindo e conteúdo claro.",
  "Boa! Foco total até a prova.",
  "Esse tema caiu em 2023, vale revisar mesmo.",
];

type PersonKey =
  | "lucas"
  | "marina"
  | "rafa"
  | "bea"
  | "thiago"
  | "camila"
  | "gabriel"
  | "julia"
  | "pedro";

interface PersonSeed {
  k: PersonKey;
  name: string;
  un: string;
  fav: Array<SubjectId>;
  bio: string;
  privacy?: ProfilePrivacy;
}

const PEOPLE: ReadonlyArray<PersonSeed> = [
  { k: "lucas", name: "Lucas Almeida", un: "lucas", fav: ["mat", "red"], bio: "Rumo ao ENEM, um dia de cada vez. Matemática e redação são meu foco." },
  { k: "marina", name: "Marina Costa", un: "marinacosta", fav: ["red", "hum"], bio: "Medicina é o objetivo. Redação todo dia às 6h." },
  { k: "rafa", name: "Rafael Souza", un: "rafa.souza", fav: ["mat", "cn"], bio: "Engenharia de computação. 20 questões por dia, sem exceção." },
  { k: "bea", name: "Beatriz Lima", un: "bealima", fav: ["cn"], bio: "Biologia, mapas mentais e muito café." },
  { k: "thiago", name: "Thiago Mendes", un: "thiagom", fav: ["hum", "lin"], bio: "Direito. Leio muito e resumo tudo." },
  { k: "camila", name: "Camila Rocha", un: "camirocha", fav: ["lin", "red"], bio: "Letras e comunicação. Compartilho material de redação." },
  { k: "gabriel", name: "Gabriel Nunes", un: "gabnunes", fav: ["mat"], bio: "Perfil visível só para seguidores (exemplo de privacidade).", privacy: "followers" },
  { k: "julia", name: "Júlia Ferraz", un: "juferraz", fav: ["cn"], bio: "Perfil privado (exemplo de privacidade).", privacy: "private" },
  { k: "pedro", name: "Pedro Alves", un: "pedroalves", fav: ["hum", "mat"], bio: "Estudando à noite depois do trabalho." },
];

const DIFFS: ReadonlyArray<Difficulty> = ["facil", "media", "media", "dificil"];

function pick<T>(rng: () => number, arr: ReadonlyArray<T>, fallback: T): T {
  return arr[Math.floor(rng() * arr.length)] ?? fallback;
}

function pickSubject(rng: () => number, fav: ReadonlyArray<SubjectId>): SubjectId {
  const w: Record<SubjectId, number> = { mat: 3, red: 2.6, cn: 2.4, lin: 1, hum: 0.8 };
  for (const f of fav) {
    w[f] += 2;
  }
  const keys: ReadonlyArray<SubjectId> = ["mat", "red", "cn", "lin", "hum"];
  let total = 0;
  for (const k of keys) {
    total += w[k];
  }
  let target = total * rng();
  for (const k of keys) {
    target -= w[k];
    if (target <= 0) {
      return k;
    }
  }
  return "mat";
}

function genRecords(
  db: AprovaDb,
  userId: string,
  opts: {
    days: number;
    prob: number;
    publicRate: number;
    fav: ReadonlyArray<SubjectId>;
    seed: number;
    demo: boolean;
    forceLast: number;
  },
): Array<StudyRecord> {
  const r = createRng(opts.seed);
  const out: Array<StudyRecord> = [];
  const now = Date.now();
  for (let d = opts.days; d >= 0; d -= 1) {
    if (!(d < opts.forceLast || r() < opts.prob)) {
      continue;
    }
    const n = 1 + (r() < 0.35 ? 1 : 0);
    for (let i = 0; i < n; i += 1) {
      const subj = pickSubject(r, opts.fav);
      const s = getSubject(subj);
      const mins = 30 + Math.floor(r() * 80);
      const baseAt =
        addDays(startOfDay(new Date()), -d).getTime() +
        (8 + i * 6 + Math.floor(r() * 4)) * 3_600_000 +
        Math.floor(r() * 3_000_000);
      const at = Math.min(baseAt, now - 120_000 * (i + 1) - Math.floor(r() * 600_000));
      const pub = r() < opts.publicRate;
      out.push({
        id: uid("r"),
        userId,
        subject: subj,
        topic: pick(r, s.topics, ""),
        seconds: mins * 60,
        questions: subj === "red" ? 0 : Math.round((mins / 4) * (0.5 + r())),
        difficulty: pick(r, DIFFS, "media"),
        summary: pub || r() < 0.3 ? pick(r, SUMMARY[subj], "") : "",
        notes: r() < 0.2 ? "Revisar na sexta." : "",
        photo: `demo:${subj}:${String(Math.floor(r() * 9999))}`,
        visibility: pub ? "public" : "private",
        createdAt: at,
        likes: [],
        comments: [],
        shares: 0,
        demo: opts.demo,
      });
    }
  }
  db.records.push(...out);
  return out;
}

function xpForRecords(db: AprovaDb, userId: string, recs: Array<StudyRecord>): void {
  const seen = new Set<string>();
  const perDay = new Map<string, number>();
  const sorted = recs.toSorted((a, b) => a.createdAt - b.createdAt);
  for (const r of sorted) {
    const k = dayKey(r.createdAt);
    const count = (perDay.get(k) ?? 0) + 1;
    perDay.set(k, count);
    if (count <= 3) {
      const amount =
        20 + Math.min(12, Math.floor(r.seconds / 600)) + Math.min(10, Math.floor(r.questions / 5));
      addXp(db, userId, "session", amount, "Sessão de estudo registrada", `rec-${r.id}`, r.createdAt);
    }
    if (!seen.has(k)) {
      seen.add(k);
      addXp(db, userId, "daily", 10, "Constância: estudou hoje", `daily-${k}`, r.createdAt);
    }
  }
}

type MaterialSeed = readonly [PersonKey, MaterialCategory, SubjectId, string, string, string, string];

const MATERIALS: ReadonlyArray<MaterialSeed> = [
  ["marina", "formula", "cn", "Cinemática", "Fórmulas de Cinemática", "Todas as equações do MU e MUV em uma folha.", "# Movimento uniforme (MU)\n- S = S0 + v·t\n- v = ΔS / Δt\n\n# Movimento uniformemente variado (MUV)\n- v = v0 + a·t\n- S = S0 + v0·t + a·t²/2\n- v² = v0² + 2·a·ΔS\n\n# Queda livre\n- h = g·t²/2, com g ≈ 10 m/s²\n- v = g·t\n\nDica: em gráficos v×t, a área sob a curva é o deslocamento."],
  ["bea", "flash", "cn", "Citologia", "Flashcards de Citologia", "12 cartões sobre organelas e membrana.", "Qual organela produz ATP? :: Mitocôndria, na respiração celular.\nOnde ocorre a fotossíntese? :: Nos cloroplastos.\nO que faz o complexo golgiense? :: Modifica, empacota e distribui proteínas.\nFunção dos lisossomos? :: Digestão intracelular.\nO que é osmose? :: Passagem de água por membrana semipermeável, do meio hipotônico para o hipertônico.\nDiferença entre célula procarionte e eucarionte? :: Procarionte não tem núcleo delimitado por membrana."],
  ["thiago", "mapa", "hum", "Revolução Industrial", "Mapa mental: Revolução Industrial", "Três fases, causas e consequências.", "Revolução Industrial\n  1ª fase (1760-1850)\n    Inglaterra\n    Carvão e máquina a vapor\n    Têxtil\n  2ª fase (1850-1900)\n    Aço, petróleo e eletricidade\n    Taylorismo e fordismo\n  3ª fase (séc. XX)\n    Informática e automação\n  Consequências\n    Urbanização\n    Classe operária\n    Questão ambiental"],
  ["marina", "resumo", "red", "Estrutura dissertativa", "Estrutura de redação nota 900+", "Modelo de quatro parágrafos com checklist das competências.", "# Introdução\n- Contextualize com repertório\n- Apresente a tese clara\n\n# Desenvolvimento 1 e 2\n- Um argumento por parágrafo\n- Tópico frasal + repertório + fechamento\n\n# Conclusão\n- Retome a tese\n- Proposta com **agente, ação, meio, finalidade e detalhamento**\n\n# Checklist\n- Respeitei os direitos humanos?\n- Usei conectivos variados?\n- Fugi de cópias dos textos motivadores?"],
  ["rafa", "resumo", "mat", "Funções", "Funções do 1º e 2º grau", "O essencial para ler gráficos e resolver problemas.", "# Função afim: f(x) = ax + b\n- a > 0 cresce, a < 0 decresce\n- b é onde corta o eixo y\n- Raiz: x = -b/a\n\n# Função quadrática: f(x) = ax² + bx + c\n- a > 0: concavidade para cima (mínimo)\n- a < 0: concavidade para baixo (máximo)\n- Vértice: xv = -b/2a e yv = -Δ/4a\n- Δ = b² - 4ac decide o número de raízes"],
  ["rafa", "questoes", "mat", "Probabilidade", "Probabilidade: 5 questões comentadas", "Enunciados no estilo ENEM com resolução passo a passo.", "# Questão 1\nUm dado é lançado duas vezes. Qual a probabilidade de a soma ser 7?\n- Casos favoráveis: 6 (1+6, 2+5, 3+4, 4+3, 5+2, 6+1)\n- Casos possíveis: 36\n- **Resposta: 1/6**\n\n# Questão 2\nEm uma urna há 3 bolas azuis e 2 vermelhas. Retirando duas sem reposição, qual a chance de ambas serem azuis?\n- 3/5 · 2/4 = 6/20\n- **Resposta: 3/10**\n\nDica: sem reposição, o denominador diminui."],
  ["bea", "revisao", "cn", "Genética", "Revisão: Leis de Mendel", "Primeira e segunda lei com exemplos de cruzamentos.", "# 1ª Lei (segregação)\n- Cada característica é determinada por dois alelos que se separam na formação dos gametas.\n- Aa × Aa → 1 AA : 2 Aa : 1 aa\n\n# 2ª Lei (segregação independente)\n- Genes em cromossomos diferentes se separam de forma independente.\n- AaBb × AaBb → proporção 9:3:3:1\n\n# Cuidado\n- Dominância incompleta e codominância fogem da proporção 3:1."],
  ["camila", "anot", "lin", "Modernismo", "Anotações: Modernismo", "Primeira e segunda fase com autores e características.", "# 1ª fase (1922-1930)\n- Ruptura com o passado, verso livre, humor\n- Mário de Andrade, Oswald de Andrade\n\n# 2ª fase (1930-1945)\n- Romance regionalista e crítica social\n- Graciliano Ramos, Rachel de Queiroz, Drummond\n\n# Como cai no ENEM\n- Texto de época comparado a um texto atual"],
  ["camila", "flash", "red", "Coesão e conectivos", "Conectivos para redação", "Troque \"mas\" e \"porque\" por opções mais fortes.", "Como expressar oposição? :: No entanto, contudo, todavia, entretanto.\nComo expressar causa? :: Visto que, uma vez que, haja vista.\nComo expressar conclusão? :: Portanto, logo, dessa forma, assim.\nComo expressar adição? :: Além disso, ademais, outrossim.\nComo expressar exemplo? :: Por exemplo, a saber, tal como."],
  ["pedro", "formula", "mat", "Geometria plana", "Geometria plana: áreas", "Áreas e perímetros mais cobrados.", "- Quadrado: A = l²\n- Retângulo: A = b·h\n- Triângulo: A = b·h/2\n- Trapézio: A = (B+b)·h/2\n- Círculo: A = π·r² e C = 2π·r\n- Losango: A = D·d/2\n\nDica: em questões de mapa, converta a escala antes de calcular área (a escala é elevada ao quadrado)."],
  ["bea", "mapa", "cn", "Ecologia", "Mapa mental: ciclos biogeoquímicos", "Carbono, nitrogênio e água em um só desenho.", "Ciclos\n  Carbono\n    Fotossíntese retira CO2\n    Respiração e queima devolvem\n  Nitrogênio\n    Fixação por bactérias\n    Nitrificação\n    Desnitrificação\n  Água\n    Evaporação\n    Precipitação\n    Infiltração"],
  ["thiago", "resumo", "hum", "Era Vargas", "Era Vargas em uma página", "Governo Provisório, Constitucional e Estado Novo.", "# Governo Provisório (1930-34)\n- Fim da República Velha, centralização\n\n# Governo Constitucional (1934-37)\n- Constituição de 1934, voto feminino\n\n# Estado Novo (1937-45)\n- Ditadura, DIP, censura\n- CLT (1943) e salário mínimo\n- Populismo: \"pai dos pobres\""],
  ["camila", "revisao", "lin", "Figuras de linguagem", "Figuras de linguagem: revisão", "Metáfora, metonímia, ironia e mais.", "- **Metáfora**: comparação implícita (\"Ela é um furacão\")\n- **Metonímia**: troca por proximidade (\"Li Machado de Assis\")\n- **Ironia**: dizer o contrário do que se pensa\n- **Hipérbole**: exagero\n- **Antítese**: palavras de sentidos opostos\n- **Eufemismo**: suavização"],
];

interface QuestionSeed {
  who: PersonKey;
  subject: SubjectId;
  topic: string;
  text: string;
  answers: ReadonlyArray<readonly [PersonKey, string, boolean]>;
  withPhoto: boolean;
}

const QUESTIONS: ReadonlyArray<QuestionSeed> = [
  { who: "rafa", subject: "mat", topic: "Funções", text: "Como saber se a parábola tem concavidade para cima só olhando a equação?", answers: [["marina", "Olhe o sinal do coeficiente a em ax² + bx + c. Se a for positivo, a concavidade é para cima. Se for negativo, para baixo.", true], ["camila", "Exemplo: f(x) = -2x² + 3 tem a = -2, então abre para baixo e tem ponto de máximo.", false]], withPhoto: false },
  { who: "bea", subject: "cn", topic: "Cinemática", text: "Qual a diferença entre velocidade média e velocidade escalar média?", answers: [["rafa", "A velocidade média considera o deslocamento (vetor); a escalar média considera a distância total percorrida. Numa volta completa, a média vetorial é zero.", true]], withPhoto: false },
  { who: "pedro", subject: "red", topic: "Proposta de intervenção", text: "A proposta de intervenção precisa ter os cinco elementos mesmo?", answers: [["marina", "Precisa. Agente, ação, meio, finalidade e detalhamento. Sem os cinco você perde pontos na Competência 5.", true], ["camila", "Dá para detalhar o meio ou a finalidade em uma frase só. O importante é estarem identificáveis.", false]], withPhoto: false },
  { who: "thiago", subject: "hum", topic: "Revolução Industrial", text: "Qual a diferença entre a 1ª e a 2ª Revolução Industrial?", answers: [["lucas", "A 1ª usou carvão e máquina a vapor (Inglaterra, têxtil). A 2ª trouxe aço, petróleo, eletricidade e produção em série, com Alemanha, EUA e Japão entrando.", true]], withPhoto: false },
  { who: "camila", subject: "lin", topic: "Figuras de linguagem", text: "Como diferenciar metáfora de metonímia na prova?", answers: [["bea", "Metáfora compara por semelhança sem conectivo. Metonímia troca por relação de proximidade (autor pela obra, parte pelo todo).", false]], withPhoto: false },
  { who: "gabriel", subject: "mat", topic: "Probabilidade", text: "Quando devo usar probabilidade condicional P(A|B)?", answers: [], withPhoto: true },
  { who: "julia", subject: "cn", topic: "Estequiometria", text: "Balanceamento: tentativa ou método algébrico?", answers: [["rafa", "Tentativa funciona para a maioria das equações do ENEM: comece pelo elemento que aparece em menos substâncias e deixe H e O para o fim.", true]], withPhoto: false },
  { who: "lucas", subject: "hum", topic: "Era Vargas", text: "Por que o Estado Novo cai tanto no ENEM?", answers: [["thiago", "Porque conecta política, trabalho (CLT) e propaganda. As questões comparam esse período com outros governos autoritários e com o populismo.", false]], withPhoto: false },
];

const FOLLOWS: Record<PersonKey, ReadonlyArray<PersonKey>> = {
  lucas: ["marina", "rafa", "bea", "camila", "pedro"],
  marina: ["lucas", "camila", "bea", "thiago"],
  rafa: ["lucas", "bea", "marina"],
  bea: ["lucas", "marina", "rafa"],
  thiago: ["lucas", "marina", "camila"],
  camila: ["lucas", "marina", "thiago", "bea"],
  gabriel: ["lucas", "rafa"],
  julia: ["bea"],
  pedro: ["lucas", "thiago", "rafa"],
};

const REC_CFG: Record<PersonKey, readonly [number, number, number, number, number]> = {
  lucas: [45, 0.86, 0.4, 11, 7],
  marina: [24, 0.95, 0.55, 12, 5],
  rafa: [24, 0.9, 0.5, 13, 3],
  bea: [24, 0.8, 0.5, 14, 0],
  thiago: [24, 0.7, 0.45, 15, 0],
  camila: [24, 0.75, 0.5, 16, 2],
  gabriel: [20, 0.6, 0.5, 17, 0],
  julia: [20, 0.6, 0.5, 18, 0],
  pedro: [24, 0.7, 0.5, 19, 1],
};

export async function createSeedDb(): Promise<AprovaDb> {
  const db = emptyDb();
  const ids = new Map<PersonKey, string>();
  const now = Date.now();
  const demoHash = await hashPassword("aprova123", "demo-salt");
  for (const p of PEOPLE) {
    const u = createUserBase({
      name: p.name,
      username: p.un,
      email: p.k === "lucas" ? "demo@aprova.app" : "",
      demo: true,
    });
    u.bio = p.bio;
    u.favorites = [...p.fav];
    u.privacy.profile = p.privacy ?? "public";
    u.createdAt = now - 90 * 86_400_000;
    if (p.k === "lucas") {
      u.salt = "demo-salt";
      u.pw = demoHash;
      u.pwIter = PBKDF2_ITERATIONS;
      u.goals = { dailyMin: 180, weeklyMin: 1260 };
      u.goalLog = [
        { from: dayKey(addDays(new Date(), -90)), daily: 120, weekly: 840 },
        { from: dayKey(addDays(new Date(), -30)), daily: 180, weekly: 1260 },
      ];
    }
    ids.set(p.k, u.id);
    db.users.push(u);
  }
  for (const p of PEOPLE) {
    const fromId = ids.get(p.k);
    if (fromId === undefined) {
      continue;
    }
    for (const target of FOLLOWS[p.k]) {
      const toId = ids.get(target);
      if (toId !== undefined) {
        db.follows.push({ a: fromId, b: toId, at: now - 20 * 86_400_000 });
      }
    }
  }
  for (const p of PEOPLE) {
    const userId = ids.get(p.k);
    if (userId === undefined) {
      continue;
    }
    const [days, prob, publicRate, seed, forceLast] = REC_CFG[p.k];
    const recs = genRecords(db, userId, {
      days,
      prob,
      publicRate,
      fav: p.fav,
      seed: seed * 101,
      demo: true,
      forceLast,
    });
    xpForRecords(db, userId, recs);
  }
  const r = createRng(77);
  const allIds = Array.from(ids.values());
  for (const rec of db.records) {
    if (rec.visibility !== "public") {
      continue;
    }
    for (const o of allIds) {
      if (o !== rec.userId && r() < 0.4) {
        rec.likes.push(o);
      }
    }
    if (r() < 0.45) {
      const candidates = allIds.filter((o) => o !== rec.userId);
      const commenter = candidates[Math.floor(r() * candidates.length)];
      if (commenter !== undefined) {
        rec.comments.push({
          id: uid("c"),
          userId: commenter,
          text: pick(r, COMMENTS, "Boa!"),
          at: rec.createdAt + 3_600_000 * (1 + r() * 6),
        });
      }
    }
  }
  MATERIALS.forEach(([k, cat, subj, topic, title, description, content], idx) => {
    const authorId = ids.get(k);
    if (authorId === undefined) {
      return;
    }
    const m = {
      id: uid("m"),
      userId: authorId,
      category: cat,
      subject: subj,
      topic,
      title,
      description,
      content,
      keywords: [topic.toLowerCase(), getSubject(subj).short.toLowerCase()],
      createdAt: now - (idx + 1) * 1.7 * 86_400_000,
      saves: allIds.filter(() => r() < 0.35),
      demo: true,
    };
    db.materials.push(m);
    db.xp.push({
      id: uid("x"),
      userId: authorId,
      type: "material",
      xp: 30,
      label: "Material publicado",
      ref: `mat-${m.id}`,
      at: m.createdAt,
    });
  });
  QUESTIONS.forEach((qs, idx) => {
    const authorId = ids.get(qs.who);
    if (authorId === undefined) {
      return;
    }
    const at = now - (idx + 1) * 0.9 * 86_400_000;
    const q: AprovaDb["questions"][number] = {
      id: uid("q"),
      userId: authorId,
      subject: qs.subject,
      topic: qs.topic,
      text: qs.text,
      photo: qs.withPhoto ? `demo:mat:${String(idx + 40)}` : "",
      createdAt: at,
      answers: [],
      solution: null,
      demo: true,
    };
    qs.answers.forEach(([who, txt, sol], j) => {
      const responderId = ids.get(who);
      if (responderId === undefined) {
        return;
      }
      const ans = {
        id: uid("a"),
        userId: responderId,
        text: txt,
        at: at + 3_600_000 * (j + 1),
        likes: allIds.filter(() => r() < 0.3),
      };
      q.answers.push(ans);
      if (sol) {
        q.solution = ans.id;
      }
      db.xp.push({
        id: uid("x"),
        userId: responderId,
        type: "answer",
        xp: 15,
        label: "Dúvida respondida",
        ref: `ans-${ans.id}`,
        at: ans.at,
      });
      if (sol) {
        db.xp.push({
          id: uid("x"),
          userId: responderId,
          type: "solution",
          xp: 40,
          label: "Resposta marcada como solução",
          ref: `sol-${ans.id}`,
          at: ans.at + 60_000,
        });
      }
    });
    db.questions.push(q);
  });
  const marinaId = ids.get("marina");
  const beaId = ids.get("bea");
  const mat3 = db.materials[3];
  const mat1 = db.materials[1];
  if (marinaId !== undefined && mat3 !== undefined) {
    db.recs.push({
      id: uid("rc"),
      userId: marinaId,
      materialId: mat3.id,
      text: "Esse modelo salvou minha redação. Recomendo para quem trava na proposta de intervenção.",
      createdAt: now - 6 * 3_600_000,
      demo: true,
    });
  }
  if (beaId !== undefined && mat1 !== undefined) {
    db.recs.push({
      id: uid("rc"),
      userId: beaId,
      materialId: mat1.id,
      text: "Flashcards bons para revisar no ônibus.",
      createdAt: now - 30 * 3_600_000,
      demo: true,
    });
  }
  const lucasId = ids.get("lucas");
  const pedroId = ids.get("pedro");
  const thiagoId = ids.get("thiago");
  if (lucasId !== undefined) {
    db.notifs.push(
      { id: uid("n"), to: lucasId, type: "like", text: "Marina Costa curtiu seu registro de estudo.", link: "#perfil", from: marinaId ?? null, at: now - 25 * 60_000, read: false, demo: true },
      { id: uid("n"), to: lucasId, type: "follow", text: "Pedro Alves começou a seguir você.", link: "#perfil-pedroalves", from: pedroId ?? null, at: now - 140 * 60_000, read: false, demo: true },
      { id: uid("n"), to: lucasId, type: "answer", text: "Thiago Mendes respondeu sua dúvida sobre a Era Vargas.", link: "#duvidas", from: thiagoId ?? null, at: now - 300 * 60_000, read: false, demo: true },
      { id: uid("n"), to: lucasId, type: "system", text: "Meta diária cumprida! +15 XP.", link: "#inicio", from: null, at: now - 1500 * 60_000, read: true, demo: true },
    );
    checkAchievements(db, lucasId);
  }
  return db;
}

export function seedUserDemo(db: AprovaDb, user: User): void {
  const recs = genRecords(db, user.id, {
    days: 28,
    prob: 0.85,
    publicRate: 0,
    fav: ["mat", "red"],
    seed: hashStr(user.id),
    demo: true,
    forceLast: 3,
  });
  for (const rec of recs) {
    rec.visibility = "private";
  }
  xpForRecords(db, user.id, recs);
  checkAchievements(db, user.id);
}