import { enrichFindingMetadata } from '../agent/scoringEngine.js';
import type {
  CardSortCategoryProposal,
  CardSortItem,
  CardSortMovement,
  CardSortingAnalysis,
  TaxonomyAnalysis,
  TaxonomyLabel,
  UxFinding,
} from '../types/audit.js';

const AMBIGUOUS_TERMS = new Set([
  'otros',
  'otro',
  'varios',
  'misc',
  'miscelánea',
  'miscelanea',
  'info',
  'información',
  'informacion',
  'ver más',
  'ver mas',
  'leer más',
  'leer mas',
  'click aquí',
  'clic aquí',
  'click aqui',
  'clic aqui',
  'aquí',
  'aqui',
  'cosas',
  'general',
  'más',
  'mas',
  'etc',
  'detalles',
  'click here',
  'learn more',
  'read more',
  'more',
  'other',
  'others',
  'stuff',
  'link',
  'enlace',
  'sección',
  'seccion',
  'get started',
  'try now',
  'explore',
  'explorar',
  'discover',
  'descubrir',
  'saber más',
  'saber mas',
  'comenzar ahora',
]);

const TECHNICAL_JARGON_REGEX =
  /\b(crud|api|json|xml|endpoint|uuid|payload|backend|frontend|sql|db|oauth|webhook|http|404|500|sys_|usr_|tbl_|admin_panel|sync_err|null|undefined|sku_id|v\d+\.\d+)\b|[a-z]+_[a-z]+/i;

const COPY_SLOP_BUZZWORDS_REGEX =
  /\b(ai[\s-]?powered|next[\s-]?generation|cutting[\s-]?edge|revolutionary|revolucionario|game[\s-]?changer|seamless|sin fisuras|potenciado por ia|de última generación|world[\s-]?class|industry[\s-]?leading|john doe|jane doe|lorem ipsum|example\.com)\b/i;

const SYNONYM_GROUPS: Array<{
  concept: string;
  recommendedLabel: string;
  terms: string[];
}> = [
  {
    concept: 'Acción destructiva (eliminar)',
    recommendedLabel: 'Eliminar',
    terms: ['eliminar', 'borrar', 'quitar', 'suprimir', 'remover', 'delete', 'remove'],
  },
  {
    concept: 'Autenticación de usuario',
    recommendedLabel: 'Iniciar sesión',
    terms: ['iniciar sesión', 'iniciar sesion', 'ingresar', 'acceder', 'entrar', 'login', 'sign in'],
  },
  {
    concept: 'Configuración de sistema/cuenta',
    recommendedLabel: 'Configuración',
    terms: ['configuración', 'configuracion', 'ajustes', 'preferencias', 'settings', 'opciones'],
  },
  {
    concept: 'Cuenta del usuario',
    recommendedLabel: 'Mi cuenta',
    terms: ['mi cuenta', 'perfil', 'mi perfil', 'usuario', 'account', 'profile'],
  },
  {
    concept: 'Carrito de compras',
    recommendedLabel: 'Carrito',
    terms: ['carrito', 'cesta', 'bolsa', 'cart', 'bag', 'mi compra'],
  },
  {
    concept: 'Ayuda y soporte',
    recommendedLabel: 'Ayuda',
    terms: ['ayuda', 'soporte', 'faq', 'preguntas frecuentes', 'asistencia', 'support', 'help'],
  },
];

const SEMANTIC_BUCKETS: Array<{
  categoryName: string;
  rationale: string;
  keywords: RegExp;
}> = [
  {
    categoryName: 'Descubrimiento y Catálogo',
    rationale: 'Agrupa tareas de exploración, búsqueda y consulta de oferta principal.',
    keywords: /(inicio|home|producto|cat[aá]logo|tienda|servicio|oferta|novedad|categor[ií]a|explorar|buscar|colecci[oó]n)/i,
  },
  {
    categoryName: 'Compra y Transacciones',
    rationale: 'Centraliza el flujo de conversión, carrito, pagos y seguimiento de pedidos.',
    keywords: /(carrito|checkout|pago|pedido|orden|compra|factura|env[ií]o|bolsa|cesta|suscripci[oó]n|plan|precio)/i,
  },
  {
    categoryName: 'Cuenta y Preferencias',
    rationale: 'Reúne la gestión personal del usuario, perfil, seguridad y ajustes.',
    keywords: /(cuenta|perfil|usuario|sesi[oó]n|login|registro|configuraci[oó]n|ajuste|preferencia|favorito|guardado|notificaci[oó]n)/i,
  },
  {
    categoryName: 'Ayuda, Soporte e Información',
    rationale: 'Concentra recursos de confianza, contacto, preguntas frecuentes y políticas.',
    keywords: /(ayuda|soporte|contacto|faq|nosotros|acerca|blog|gu[ií]a|pol[ií]tica|t[eé]rmino|privacidad|devoluci[oó]n|garant[ií]a)/i,
  },
];

export function analyzeTaxonomyAndCardSorting(
  rawLabels: TaxonomyLabel[],
  rawCards: CardSortItem[]
): {
  taxonomy: TaxonomyAnalysis;
  cardSorting: CardSortingAnalysis;
  findings: UxFinding[];
} {
  const findings: UxFinding[] = [];
  const ambiguousLabels: TaxonomyLabel[] = [];
  const technicalJargon: TaxonomyLabel[] = [];
  const copySlopLabels: TaxonomyLabel[] = [];

  // Deduplicate labels by (label + context + viewId)
  const seen = new Set<string>();
  const allLabels: TaxonomyLabel[] = [];

  for (const item of rawLabels) {
    const cleanLabel = item.label.replace(/\s+/g, ' ').trim();
    if (!cleanLabel || cleanLabel.length > 80) continue;
    const key = `${item.viewId}|${item.context}|${cleanLabel.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const issues: string[] = [];
    const lower = cleanLabel.toLowerCase();

    if (AMBIGUOUS_TERMS.has(lower)) {
      issues.push('Etiqueta genérica o ambigua (bajo scent of information)');
    }
    if (TECHNICAL_JARGON_REGEX.test(cleanLabel)) {
      issues.push('Contiene jerga técnica o identificador interno expuesto');
    }
    if (COPY_SLOP_BUZZWORDS_REGEX.test(cleanLabel)) {
      issues.push('Contiene buzzword vacío o dato placeholder disfrazado');
    }

    const enriched: TaxonomyLabel = {
      ...item,
      label: cleanLabel,
      issues,
    };

    allLabels.push(enriched);

    if (issues.some((i) => i.includes('ambigua'))) {
      ambiguousLabels.push(enriched);
    }
    if (issues.some((i) => i.includes('jerga'))) {
      technicalJargon.push(enriched);
    }
    if (issues.some((i) => i.includes('buzzword'))) {
      copySlopLabels.push(enriched);
    }
  }

  // Detect synonym inconsistencies across views
  const inconsistentGroups: TaxonomyAnalysis['inconsistentGroups'] = [];
  for (const group of SYNONYM_GROUPS) {
    const matchedVariants = new Set<string>();
    for (const labelObj of allLabels) {
      const lower = labelObj.label.toLowerCase();
      for (const term of group.terms) {
        if (lower === term || lower.includes(term)) {
          matchedVariants.add(labelObj.label);
        }
      }
    }
    if (matchedVariants.size >= 2) {
      const variants = Array.from(matchedVariants);
      inconsistentGroups.push({
        concept: group.concept,
        variants,
        recommendedLabel: group.recommendedLabel,
      });

      findings.push({
        id: `TAX-INCONSISTENT-${inconsistentGroups.length}`,
        severity: 'medium',
        category: 'taxonomy',
        title: `Inconsistencia léxica para "${group.concept}"`,
        description: `Se utilizan múltiples términos distintos para referirse al mismo concepto: ${variants.map((v) => `"${v}"`).join(', ')}.`,
        userImpact:
          'Obliga al usuario a dudar si dos controles hacen lo mismo o acciones diferentes, aumentando la carga cognitiva.',
        frameworkReference: 'Nielsen #4: Consistencia y estándares / UI-Audit: Information Architecture',
        source: 'static',
        location: {},
        evidence: `Variantes detectadas: ${variants.join(' / ')}`,
        recommendation: `Estandarizar la taxonomía usando consistentemente "${group.recommendedLabel}" en todas las vistas.`,
      });
    }
  }

  if (ambiguousLabels.length > 0) {
    const sample = ambiguousLabels.slice(0, 8);
    findings.push({
      id: 'TAX-AMBIGUOUS-LABELS',
      severity: 'high',
      category: 'taxonomy',
      title: `${ambiguousLabels.length} etiqueta(s) ambigua(s) o de bajo aroma de información`,
      description: `Se detectaron etiquetas genéricas que no anticipan su destino o contenido: ${sample.map((l) => `"${l.label}" (${l.viewId})`).join(', ')}.`,
      userImpact:
        'Las etiquetas vagas ("Varios", "Otros", "Click aquí", "Ver más") obligan a hacer clic a ciegas y aumentan los errores de navegación.',
      frameworkReference: 'Information Scent / AntiSlop R-15 / UI-Audit: Cross-Linking',
      source: 'static',
      location: { file: sample[0]?.viewId },
      evidence: sample.map((l) => `[${l.context}] "${l.label}" en ${l.viewId}`).join(' | '),
      recommendation:
        'Reemplazar categorías "cajón de sastre" y enlaces genéricos por sustantivos/verbos específicos que reflejen el contenido real.',
    });
  }

  if (technicalJargon.length > 0) {
    const sample = technicalJargon.slice(0, 8);
    findings.push({
      id: 'TAX-TECH-JARGON',
      severity: 'medium',
      category: 'taxonomy',
      title: `Jerga técnica o identificadores internos en la UI (${technicalJargon.length})`,
      description: `Se detectaron etiquetas orientadas al sistema y no al modelo mental del usuario: ${sample.map((l) => `"${l.label}"`).join(', ')}.`,
      userImpact:
        'Viola la heurística de coincidencia entre el sistema y el mundo real, intimidando o confundiendo a usuarios no técnicos.',
      frameworkReference: 'Nielsen #2: Coincidencia entre el sistema y el mundo real',
      source: 'static',
      location: { file: sample[0]?.viewId },
      evidence: sample.map((l) => `"${l.label}" (${l.viewId})`).join(' | '),
      recommendation:
        'Traducir términos técnicos y nombres en snake_case al lenguaje natural de los usuarios.',
    });
  }

  if (copySlopLabels.length > 0) {
    const sample = copySlopLabels.slice(0, 6);
    findings.push({
      id: 'TAX-COPY-SLOP',
      severity: 'low',
      category: 'taxonomy',
      title: `Microcopy con buzzwords vacíos o datos placeholder (${copySlopLabels.length})`,
      description: `Se detectaron expresiones de marketing genéricas o datos ficticios de relleno: ${sample.map((l) => `"${l.label}"`).join(', ')}.`,
      userImpact:
        'Reduce la credibilidad del producto y obliga al usuario a filtrar texto vacío para entender qué hace realmente la interfaz.',
      frameworkReference: 'AntiSlop R-16 & R-38 (Copywriting & Honest Placeholders)',
      source: 'static',
      location: { file: sample[0]?.viewId },
      evidence: sample.map((l) => `"${l.label}" (${l.viewId})`).join(' | '),
      recommendation:
        'Sustituir buzzwords y datos ficticios por lenguaje concreto que describa la acción real o placeholders honestos.',
    });
  }

  // Deterministic Open Card Sorting baseline
  const uniqueCardsMap = new Map<string, CardSortItem>();
  for (const card of rawCards) {
    const clean = card.label.replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 60) continue;
    const key = clean.toLowerCase();
    if (!uniqueCardsMap.has(key)) {
      uniqueCardsMap.set(key, { ...card, label: clean });
    }
  }
  const cards = Array.from(uniqueCardsMap.values());

  const bucketItems = new Map<string, CardSortItem[]>();
  for (const bucket of SEMANTIC_BUCKETS) {
    bucketItems.set(bucket.categoryName, []);
  }
  const unclassified: CardSortItem[] = [];

  for (const card of cards) {
    const matched = SEMANTIC_BUCKETS.find((b) =>
      b.keywords.test(`${card.label} ${card.description}`)
    );
    if (matched) {
      bucketItems.get(matched.categoryName)!.push(card);
    } else {
      unclassified.push(card);
    }
  }

  const proposedCategories: CardSortCategoryProposal[] = [];
  const movements: CardSortMovement[] = [];

  for (const bucket of SEMANTIC_BUCKETS) {
    const items = bucketItems.get(bucket.categoryName) || [];
    if (items.length === 0) continue;
    proposedCategories.push({
      categoryName: bucket.categoryName,
      rationale: bucket.rationale,
      subcategories: [],
      items: items.map((i) => i.label),
    });

    for (const item of items) {
      if (item.currentCategory !== bucket.categoryName) {
        movements.push({
          item: item.label,
          currentLocation: `${item.currentCategory} (${item.sourceView})`,
          proposedLocation: bucket.categoryName,
          rationale: `Agrupado por afinidad de tarea dentro de "${bucket.categoryName}".`,
        });
      }
    }
  }

  if (unclassified.length > 0) {
    proposedCategories.push({
      categoryName: 'Contenido por Validar (Card Sorting con Usuarios)',
      rationale:
        'Elementos con nombres ambiguos o demasiado específicos que requieren renombrado y validación en sesión de Open Card Sorting con usuarios reales.',
      subcategories: [],
      items: unclassified.map((i) => i.label),
    });

    for (const item of unclassified) {
      movements.push({
        item: item.label,
        currentLocation: `${item.currentCategory} (${item.sourceView})`,
        proposedLocation: 'Renombrar y reubicar tras validación con usuarios',
        rationale:
          'Su etiqueta actual no comunica claramente a qué dominio pertenece; requiere ajuste taxonómico.',
      });
    }
  }

  return {
    taxonomy: {
      totalLabels: allLabels.length,
      ambiguousLabels,
      inconsistentGroups,
      technicalJargon,
      allLabels,
    },
    cardSorting: {
      cards,
      proposedCategories,
      movements: movements.slice(0, 25),
      methodologyNote:
        'Propuesta generada mediante Open Card Sorting heurístico sobre el inventario de vistas y enlaces descubiertos. Exporta card-sorting-deck.csv para validar con 15 usuarios en vivo o 20–30 en remoto (+ 2 en prueba piloto), analizar con matriz de similitud y dendrograma, y confirmar rutas mediante Tree Testing.',
    },
    findings: findings.map(enrichFindingMetadata),
  };
}
