// Pontos de partida editáveis. Listas de conteúdo são um roteiro de estudo do
// Prepara, não o programa oficial de nenhuma prova.
export const PROVAS = {
  vestibular: {
    Nacional: ['ENEM'],
    'Sudeste · públicas': ['FUVEST', 'UNICAMP', 'UNESP', 'ITA', 'UERJ', 'FAMEMA', 'FAMERP', 'Provão Paulista'],
    'Sudeste · particulares': ['FGV', 'Insper', 'Mackenzie', 'PUC-SP', 'PUC Campinas', 'Einstein'],
    Sul: ['UFPR', 'UFRGS', 'UEL', 'UEM', 'UEPG', 'UDESC'],
    'Nordeste e Centro-Oeste': ['UECE', 'UnB', 'PAS/UnB'],
  },
  certificacao: {
    Nuvem: ['AWS', 'Azure', 'Google Cloud'],
    Finanças: ['ANBIMA', 'CFA', 'CNPI', 'CFP'],
    Outras: ['OAB', 'Cisco CCNA', 'PMP', 'Cambridge', 'TOEFL'],
  },
};

const M = (nome, matiz, frentes, peso = 2) => ({ nome, matiz, peso, frentes });
export const MATERIAS = {
  vestibular: [
    M('Matemática', 215, {
      Álgebra: ['Conjuntos e intervalos', 'Função afim', 'Função quadrática', 'Exponencial e logaritmo', 'Progressões', 'Polinômios'],
      'Geometria plana': ['Triângulos e semelhança', 'Circunferência', 'Áreas'],
      'Geometria espacial e analítica': ['Prismas e cilindros', 'Pirâmides, cones e esferas', 'Ponto e reta', 'Cônicas'],
      'Contagem e dados': ['Porcentagem e juros', 'Análise combinatória', 'Probabilidade', 'Estatística'],
    }, 3),
    M('Português', 335, {
      Gramática: ['Classes de palavras', 'Sintaxe do período', 'Concordância e regência', 'Crase e pontuação'],
      Interpretação: ['Gêneros textuais', 'Coesão e coerência', 'Figuras de linguagem', 'Variação linguística'],
      Literatura: ['Trovadorismo a Arcadismo', 'Romantismo', 'Realismo e Naturalismo', 'Modernismo', 'Literatura contemporânea'],
    }, 3),
    M('Redação', 320, { Escrita: ['Tese', 'Argumentação', 'Repertório', 'Coesão', 'Proposta de intervenção'] }),
    M('Física', 265, {
      Mecânica: ['Cinemática', 'Leis de Newton', 'Trabalho e energia', 'Gravitação', 'Hidrostática'],
      'Termologia e ondas': ['Calorimetria', 'Termodinâmica', 'Ondulatória', 'Óptica'],
      Eletricidade: ['Eletrostática', 'Circuitos', 'Eletromagnetismo'],
    }),
    M('Química', 50, {
      Geral: ['Atomística e tabela periódica', 'Ligações químicas', 'Estequiometria', 'Gases'],
      'Físico-química': ['Soluções', 'Termoquímica', 'Cinética', 'Equilíbrio e pH', 'Eletroquímica'],
      Orgânica: ['Funções orgânicas', 'Isomeria', 'Reações orgânicas'],
    }),
    M('Biologia', 120, {
      Citologia: ['Membrana e organelas', 'Metabolismo energético', 'Divisão celular'],
      'Genética e evolução': ['Leis de Mendel', 'Biotecnologia', 'Evolução'],
      Ecologia: ['Cadeias alimentares', 'Ciclos biogeoquímicos', 'Impactos ambientais'],
      Fisiologia: ['Fisiologia humana', 'Botânica', 'Zoologia', 'Parasitoses'],
    }),
    M('História', 30, {
      Brasil: ['Colônia', 'Império', 'República até 1964', 'Ditadura e redemocratização'],
      Geral: ['Antiguidade', 'Idade Média', 'Idade Moderna', 'Revoluções', 'Guerras mundiais e Guerra Fria'],
    }),
    M('Geografia', 170, {
      Física: ['Cartografia', 'Clima', 'Relevo e solos', 'Hidrografia'],
      Humana: ['População', 'Urbanização', 'Agropecuária', 'Indústria e energia', 'Geopolítica'],
    }),
    M('Filosofia', 15, { Geral: ['Antiga', 'Moderna', 'Política e ética', 'Contemporânea'] }, 1),
    M('Sociologia', 230, { Geral: ['Clássicos', 'Cultura', 'Trabalho', 'Estado e movimentos sociais'] }, 1),
    M('Inglês', 195, { Leitura: ['Interpretação', 'Vocabulário em contexto', 'Tempos verbais'] }, 1),
    M('Espanhol', 24, { Leitura: ['Interpretação', 'Falsos cognatos'] }, 1),
  ],
  certificacao: [
    M('Fundamentos', 215, { Geral: ['Ler o guia oficial do exame', 'Listar os domínios e pesos', 'Fazer uma prova diagnóstica'] }, 3),
    M('Domínio 1', 265, { Geral: [] }),
    M('Domínio 2', 170, { Geral: [] }),
    M('Questões práticas', 30, { Geral: ['Simulado completo', 'Revisar alternativas erradas'] }),
  ],
  geral: [
    M('Idiomas', 215, { Geral: ['Vocabulário', 'Escuta', 'Conversação'] }),
    M('Leituras', 335, { Geral: [] }),
    M('Curso livre', 170, { Geral: [] }),
  ],
};

export const FORMULAS = {
  Matemática: [
    ['Porcentagem', 'final = inicial × (1 ± taxa)', 'Aumento soma a taxa; desconto subtrai.'],
    ['Juros simples', 'J = C · i · t', 'i e t na mesma unidade de tempo.'],
    ['Juros compostos', 'M = C · (1 + i)ᵗ', 'A taxa incide sobre o montante anterior.'],
    ['Bhaskara', 'x = (−b ± √Δ) / 2a, Δ = b² − 4ac', 'Δ < 0 não tem raiz real.'],
    ['Vértice da parábola', 'xᵥ = −b/2a, yᵥ = −Δ/4a', 'Máximo se a < 0; mínimo se a > 0.'],
    ['Logaritmo do produto', 'log(a·b) = log a + log b', 'a e b positivos.'],
    ['Progressão aritmética', 'aₙ = a₁ + (n−1)r, Sₙ = n(a₁ + aₙ)/2', 'r é a razão.'],
    ['Progressão geométrica', 'aₙ = a₁ · qⁿ⁻¹, Sₙ = a₁(qⁿ − 1)/(q − 1)', 'Soma válida para q ≠ 1.'],
    ['Pitágoras', 'a² = b² + c²', 'Só no triângulo retângulo.'],
    ['Lei dos cossenos', 'a² = b² + c² − 2bc·cos A', 'A é o ângulo oposto a a.'],
    ['Lei dos senos', 'a/sen A = b/sen B = c/sen C = 2R', 'R é o raio circunscrito.'],
    ['Círculo', 'C = 2πr, A = πr²', 'r é o raio.'],
    ['Esfera', 'V = 4πr³/3, A = 4πr²', ''],
    ['Cone', 'V = πr²h/3', 'Um terço do cilindro de mesma base.'],
    ['Distância entre pontos', 'd = √((x₂−x₁)² + (y₂−y₁)²)', ''],
    ['Combinação', 'C(n,p) = n! / (p!(n−p)!)', 'A ordem não importa.'],
    ['Probabilidade', 'P(A) = favoráveis / possíveis', 'Casos igualmente prováveis.'],
  ],
  Física: [
    ['Velocidade média', 'v = Δs/Δt', 'Inclua as paradas no tempo total.'],
    ['MRUV', 's = s₀ + v₀t + at²/2', ''],
    ['Torricelli', 'v² = v₀² + 2aΔs', 'Quando o tempo não aparece.'],
    ['Segunda lei de Newton', 'F = m·a', 'F é a força resultante.'],
    ['Energia cinética', 'Ec = mv²/2', ''],
    ['Energia potencial', 'Ep = mgh', ''],
    ['Trabalho', 'τ = F·d·cos θ', ''],
    ['Empuxo', 'E = d·V·g', 'd do fluido, V deslocado.'],
    ['Calor sensível', 'Q = m·c·Δθ', 'Sem mudança de estado.'],
    ['Gases ideais', 'PV = nRT', 'T em kelvin.'],
    ['Onda', 'v = λ·f', ''],
    ['Lei de Ohm', 'U = R·i', ''],
    ['Potência elétrica', 'P = U·i', 'Energia = P · t.'],
  ],
  Química: [
    ['Quantidade de matéria', 'n = m/M', 'M é a massa molar.'],
    ['Concentração comum', 'C = m/V', 'V da solução, em litros.'],
    ['Molaridade', 'M = n/V', 'mol/L.'],
    ['Diluição', 'C₁V₁ = C₂V₂', 'O soluto se conserva.'],
    ['pH', 'pH = −log[H⁺], pH + pOH = 14', 'A 25 °C.'],
    ['Entalpia', 'ΔH = H produtos − H reagentes', 'ΔH < 0 é exotérmica.'],
    ['Pilha', 'ΔE° = E°(redução cátodo) − E°(redução ânodo)', 'ΔE° > 0 é espontânea.'],
    ['Constante de equilíbrio', 'Kc = [produtos]ᶜ / [reagentes]ʳ', 'Expoentes são os coeficientes.'],
  ],
  Biologia: [
    ['Fotossíntese', '6CO₂ + 6H₂O + luz → C₆H₁₂O₆ + 6O₂', ''],
    ['Respiração aeróbia', 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ATP', ''],
    ['Hardy-Weinberg', 'p² + 2pq + q² = 1', 'p + q = 1.'],
  ],
  Geografia: [
    ['Escala', 'E = d/D', 'd no mapa, D real, mesma unidade.'],
    ['Densidade demográfica', 'habitantes / área', ''],
  ],
};

// Fonte: FUVEST, lista de leituras obrigatórias 2026–2029 (https://www.fuvest.br/?p=43527).
const COMUNS = [
  ['Nebulosas', 'Narcisa Amália'],
  ['Memórias de Martha', 'Julia Lopes de Almeida'],
  ['A paixão segundo G. H.', 'Clarice Lispector'],
  ['Geografia', 'Sophia de Mello Breyner Andresen'],
  ['Balada de amor ao vento', 'Paulina Chiziane'],
  ['Canção para ninar menino grande', 'Conceição Evaristo'],
  ['A visão das plantas', 'Djaimilia Pereira de Almeida'],
];
export const LEITURAS = {
  'FUVEST 2027': [['Opúsculo Humanitário', 'Nísia Floresta'], ['Caminho de pedras', 'Rachel de Queiroz'], ...COMUNS],
  'FUVEST 2028': [['Conselhos à minha filha', 'Nísia Floresta'], ['João Miguel', 'Rachel de Queiroz'], ...COMUNS],
};

export const TEMAS_REDACAO = [
  'Como ampliar o acesso à leitura entre os jovens brasileiros?',
  'Desafios para a saúde mental de estudantes no Brasil',
  'Caminhos para reduzir a desigualdade no acesso à internet',
  'O papel das cidades no enfrentamento das ondas de calor',
  'Desinformação e responsabilidade: quem deve agir?',
  'A valorização do trabalho de cuidado na sociedade brasileira',
];
