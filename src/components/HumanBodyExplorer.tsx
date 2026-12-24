// ============================================================
//  HumanBodyExplorer — open-anatomy-3d-react integration
//  Real 147-structure model: orbit, zoom, click, male/female toggle
// ============================================================
import { useState, useCallback, useEffect, useRef, type ReactNode } from 'react';
import { AnatomyViewer } from 'open-anatomy-3d-react';
import type { AnatomyStructure } from 'open-anatomy-3d';
import 'open-anatomy-3d-react/styles.css';
import './HumanBodyExplorer.css';

// ---- Clinical data keyed by catalog key -------------------------
interface ClinicalInfo {
  latin: string;
  description: string;
  stats: { label: string; value: string }[];
  facts: string[];
}

const CLINICAL_DATA: Record<string, ClinicalInfo> = {
  heart: {
    latin: 'Cor',
    description: 'A muscular pump consisting of four chambers that circulates ~5 L of blood per minute at rest, rising to 25 L during intense exercise. Coordinated by the cardiac conduction system.',
    stats: [{ label: 'Beats/day', value: '100 k' }, { label: 'Output', value: '5 L/min' }, { label: 'Weight', value: '300 g' }, { label: 'Chambers', value: '4' }],
    facts: ['Beats approximately 100,000 times per day without rest', 'The left ventricular wall is 3× thicker than the right to generate systemic pressure', 'Cardiac muscle cannot fatigue under normal physiological conditions', 'Coronary arteries supply the myocardium and are perfused during diastole'],
  },
  brain: {
    latin: 'Encephalon',
    description: 'The central control organ of the nervous system housing ~86 billion neurons. Responsible for consciousness, cognition, emotion, sensory processing, and motor control.',
    stats: [{ label: 'Neurons', value: '86 B' }, { label: 'Weight', value: '1.4 kg' }, { label: 'Energy use', value: '20%' }, { label: 'Regions', value: '4 lobes' }],
    facts: ['Consumes 20% of total body energy despite being only 2% of body weight', 'Contains approximately 86 billion neurons and 85 billion non-neuronal cells', 'Generates roughly 23 watts — enough to power a small LED', 'The cerebral cortex has ~2,500 cm² of surface area when unfolded'],
  },
  brainstem: {
    latin: 'Truncus cerebri',
    description: 'Connects the cerebrum to the spinal cord and cerebellum. Controls vital autonomic functions including respiration, heart rate, and blood pressure. Includes midbrain, pons, and medulla oblongata.',
    stats: [{ label: 'Parts', value: '3' }, { label: 'CN pairs', value: '10/12' }, { label: 'Role', value: 'Vital ctrl' }, { label: 'Length', value: '~7 cm' }],
    facts: ['Houses the cardiovascular and respiratory control centres', 'Origin of cranial nerves III–XII', 'The reticular activating system in the brainstem regulates consciousness', 'Damage can be rapidly fatal due to control of breathing and heart rate'],
  },
  cerebellum: {
    latin: 'Cerebellum',
    description: 'Occupies the posterior cranial fossa and coordinates voluntary movement, balance, and fine motor control. Contains over half of all neurons in the brain.',
    stats: [{ label: 'Neurons', value: '>50%' }, { label: 'Lobes', value: '3' }, { label: 'Weight', value: '~150 g' }, { label: 'Folia', value: '1000+' }],
    facts: ['Contains more neurons than the entire rest of the brain combined', 'Responsible for motor learning, coordination, and balance', 'Damage causes ataxia — loss of coordinated movement', 'Has about 10 times more surface area than the cerebral cortex if unfolded'],
  },
  lung_l: {
    latin: 'Pulmo sinister',
    description: 'The left lung has two lobes (superior and inferior) and accommodates the cardiac notch. Its ~300 million alveoli provide an enormous gas-exchange surface.',
    stats: [{ label: 'Lobes', value: '2' }, { label: 'Alveoli', value: '300 M' }, { label: 'Gas area', value: '70 m²' }, { label: 'Volume', value: '~2.5 L' }],
    facts: ['The cardiac notch accommodates the heart, making the left lung smaller', 'Pleural membranes reduce friction during breathing', 'Air reaches alveoli after 23 branching generations of airways', 'Surfactant produced by type II pneumocytes prevents alveolar collapse'],
  },
  lung_r: {
    latin: 'Pulmo dexter',
    description: 'The larger right lung with three lobes (superior, middle, inferior) separated by horizontal and oblique fissures. Receives ~55% of pulmonary blood flow.',
    stats: [{ label: 'Lobes', value: '3' }, { label: 'Alveoli', value: '350 M' }, { label: 'Gas area', value: '70 m²' }, { label: 'Volume', value: '~3 L' }],
    facts: ['Slightly larger than the left due to liver pushing the right hemidiaphragm higher', 'The right main bronchus is wider, shorter and more vertical — aspirated objects more commonly lodge here', 'Receives the majority of total pulmonary blood flow at rest', 'Bronchopulmonary segments are independent vascular/airway units allowing selective resection'],
  },
  liver: {
    latin: 'Hepar',
    description: 'Largest internal organ performing over 500 metabolic functions: detoxification, glycogen storage, bile synthesis, plasma protein production, and lipid metabolism.',
    stats: [{ label: 'Weight', value: '1.5 kg' }, { label: 'Lobes', value: '4' }, { label: 'Bile/day', value: '1 L' }, { label: 'Functions', value: '500+' }],
    facts: ['The only internal organ capable of complete regeneration', 'Receives dual blood supply: portal vein (75%) and hepatic artery (25%)', 'Produces albumin, clotting factors, and most plasma proteins', 'Metabolises drugs via cytochrome P450 enzyme system (first-pass metabolism)'],
  },
  stomach: {
    latin: 'Gaster / Ventriculus',
    description: 'J-shaped muscular sac secreting HCl (pH 1–2) and pepsinogen for protein digestion. Can expand from ~75 mL empty to over 1 litre after a meal.',
    stats: [{ label: 'Capacity', value: '1–4 L' }, { label: 'pH', value: '1–2' }, { label: 'HCl/day', value: '2 L' }, { label: 'Regions', value: '5' }],
    facts: ['Gastric mucosa replaces itself every 3–5 days to resist self-digestion', 'Chief cells secrete pepsinogen; parietal cells secrete HCl and intrinsic factor', 'Intrinsic factor is essential for vitamin B12 absorption in the ileum', 'The pyloric sphincter regulates emptying into the duodenum (2–5 hours)'],
  },
  kidney_l: {
    latin: 'Ren sinister',
    description: 'Filters blood to maintain fluid balance, electrolyte homeostasis, and acid-base status. Produces erythropoietin and activates vitamin D.',
    stats: [{ label: 'Filter/day', value: '180 L' }, { label: 'Nephrons', value: '1 M' }, { label: 'Urine/day', value: '1.5 L' }, { label: 'Weight', value: '150 g' }],
    facts: ['Filters 180 litres of plasma daily, excreting only 1.5 litres as urine', 'Renin-angiotensin-aldosterone system regulates blood pressure via the kidneys', 'Each nephron comprises glomerulus, Bowman\'s capsule, and tubular system', 'Erythropoietin from the kidney stimulates red blood cell production in bone marrow'],
  },
  kidney_r: {
    latin: 'Ren dexter',
    description: 'The right kidney sits 2–3 cm lower than the left due to the liver. Performs identical filtration, hormonal, and acid-base regulatory functions.',
    stats: [{ label: 'Filter/day', value: '180 L' }, { label: 'Nephrons', value: '1 M' }, { label: 'Blood flow', value: '25% CO' }, { label: 'Weight', value: '150 g' }],
    facts: ['Positioned slightly lower due to the right lobe of the liver', 'The renal artery branches directly from the abdominal aorta at L1–L2', 'GFR (glomerular filtration rate) of ~125 mL/min is the gold standard for kidney function', 'ACE inhibitors and ARBs reduce intraglomerular pressure and slow CKD progression'],
  },
  pancreas: {
    latin: 'Pancreas',
    description: 'Dual-function gland: exocrine portion secretes digestive enzymes into the duodenum; endocrine islets of Langerhans secrete insulin and glucagon into blood.',
    stats: [{ label: 'Weight', value: '100 g' }, { label: 'Juice/day', value: '1.5 L' }, { label: 'Islets', value: '~1 M' }, { label: 'Hormones', value: '5+' }],
    facts: ['Islets of Langerhans: α-cells (glucagon), β-cells (insulin), δ-cells (somatostatin)', 'Produces 1.5 L of alkaline pancreatic juice daily to neutralise gastric acid in the duodenum', 'Insulin deficiency leads to type 1 diabetes mellitus', 'Acute pancreatitis can be caused by gallstones, alcohol, or hypertriglyceridaemia'],
  },
  spleen: {
    latin: 'Lien',
    description: 'Largest lymphoid organ, filtering blood to remove aged erythrocytes and platelets, and mounting immune responses. Highly vascular and fragile to trauma.',
    stats: [{ label: 'Weight', value: '150 g' }, { label: 'Blood flow', value: '5% CO' }, { label: 'Position', value: 'LUQ' }, { label: 'Size rule', value: '1-3-5-7-9-11' }],
    facts: ['Removes senescent red blood cells (~120-day lifespan) via red pulp', 'White pulp contains lymphoid tissue for immune surveillance and antibody production', 'Site of extramedullary haematopoiesis in infants and in diseases like myelofibrosis', 'Splenomegaly palpable when spleen is >2× normal size (>400 g)'],
  },
  gallbladder: {
    latin: 'Vesica biliaris',
    description: 'Concentrates and stores bile produced by the liver, releasing it into the duodenum via the common bile duct in response to cholecystokinin (CCK).',
    stats: [{ label: 'Capacity', value: '30–50 mL' }, { label: 'Concentrates', value: '5–10×' }, { label: 'Trigger', value: 'CCK' }, { label: 'Position', value: 'RUQ' }],
    facts: ['Concentrates bile 5–10× by absorbing water and electrolytes', 'Cholecystokinin from the duodenum triggers gallbladder contraction', 'Gallstones (cholelithiasis) are predominantly cholesterol in Western countries', 'The cystic duct drains into the common hepatic duct to form the common bile duct'],
  },
  small_intestine: {
    latin: 'Intestinum tenue',
    description: 'A 6–7 m coiled tube (duodenum, jejunum, ileum) where most digestion and nutrient absorption occur. Surface area is amplified ~600-fold by villi and microvilli.',
    stats: [{ label: 'Length', value: '6–7 m' }, { label: 'Area', value: '250 m²' }, { label: 'Segments', value: '3' }, { label: 'Transit', value: '2–6 h' }],
    facts: ['Villi and microvilli (brush border) expand absorptive surface to ~250 m²', 'Duodenum receives bile and pancreatic juice via the ampulla of Vater', 'Lactase, sucrase, and maltase on the brush border digest disaccharides', 'Ileum specifically absorbs vitamin B12 and bile salts for enterohepatic circulation'],
  },
  large_intestine: {
    latin: 'Intestinum crassum',
    description: 'A 1.5 m tube (cecum → colon → rectum) absorbing water and electrolytes from indigestible matter. Houses the gut microbiome of ~38 trillion bacteria.',
    stats: [{ label: 'Length', value: '1.5 m' }, { label: 'Bacteria', value: '38 T' }, { label: 'Water abs', value: '1.3 L/d' }, { label: 'Transit', value: '10–59 h' }],
    facts: ['The microbiome synthesises vitamin K and short-chain fatty acids (SCFAs)', 'Haustral contractions mix contents; mass movements propel faeces toward the rectum', 'The ileocecal valve prevents backflow of colonic contents into the ileum', 'Colorectal cancer is the third most common cancer worldwide — 90% arise from adenomatous polyps'],
  },
  aorta: {
    latin: 'Aorta',
    description: 'Largest artery in the body arising from the left ventricle. Distributes oxygenated blood to all systemic organs. Has four named sections: ascending, arch, descending thoracic, and abdominal.',
    stats: [{ label: 'Diameter', value: '~3 cm' }, { label: 'Flow', value: '5 L/min' }, { label: 'Pressure', value: '120 mmHg' }, { label: 'Length', value: '~40 cm' }],
    facts: ['The aortic wall must withstand 120 mmHg of pressure with every heartbeat', 'Abdominal aorta bifurcates at L4 into the common iliac arteries', 'An abdominal aortic aneurysm (AAA) is defined as diameter >3 cm', 'The aorta contains baroreceptors in the aortic arch that modulate blood pressure reflex'],
  },
  skull: {
    latin: 'Cranium',
    description: 'The 22-bone osseous structure enclosing and protecting the brain (8 cranial bones) and forming the face (14 facial bones). Bones are joined by fibrous sutures.',
    stats: [{ label: 'Total bones', value: '22' }, { label: 'Cranial', value: '8' }, { label: 'Capacity', value: '1,400 mL' }, { label: 'Movable', value: '1 (jaw)' }],
    facts: ['The anterior fontanelle closes at 18–24 months; posterior at 2–3 months', 'The foramen magnum transmits the spinal cord, vertebral arteries, and spinal accessory nerves', 'The temporal bone houses the organs of hearing (cochlea) and balance (vestibular system)', 'Meningeal arteries run in grooves on the inner surface of the temporal and parietal bones'],
  },
  spinal_cord: {
    latin: 'Medulla spinalis',
    description: 'Extends from the foramen magnum to L1–L2. Conducts motor and sensory signals between brain and body, and mediates spinal reflex arcs.',
    stats: [{ label: 'Length', value: '45 cm' }, { label: 'Segments', value: '31' }, { label: 'Diameter', value: '~1.5 cm' }, { label: 'CSF vol', value: '25 mL' }],
    facts: ['31 pairs of spinal nerves exit between adjacent vertebrae', 'Injury above C4 may cause respiratory paralysis requiring ventilatory support', 'The cauda equina below L2 contains only nerve roots, not cord — less severe injury', 'Dermatome maps guide localisation of spinal cord injury level'],
  },
  skin: {
    latin: 'Cutis',
    description: 'The body\'s largest organ, constituting ~15% of body weight. Provides barrier protection, thermoregulation, sensation, and vitamin D synthesis.',
    stats: [{ label: 'Area', value: '1.5–2 m²' }, { label: 'Weight', value: '~5 kg' }, { label: 'Layers', value: '3' }, { label: 'Turnover', value: '2–4 wks' }],
    facts: ['The epidermis is completely replaced every 2–4 weeks', 'Melanocytes in the stratum basale produce melanin for UV protection', 'Eccrine sweat glands (2–4 million) provide thermoregulation', 'Keratinocytes are the predominant cell type in the epidermis (~95%)'],
  },
  thymus: {
    latin: 'Thymus',
    description: 'Primary lymphoid organ where T-lymphocytes mature and undergo selection for self-tolerance. Involutes after puberty and is replaced by fat tissue.',
    stats: [{ label: 'Peak weight', value: '30–40 g' }, { label: 'T-cells', value: '95%+ die' }, { label: 'Peak', value: 'Puberty' }, { label: 'Involution', value: 'Post-puberty' }],
    facts: ['Site of positive and negative selection — only 1–5% of T-cells survive to maturity', 'Produces thymosin, thymopoietin, and thymulin to promote T-cell maturation', 'Thymomas are associated with myasthenia gravis (anti-AChR antibodies)', 'DiGeorge syndrome (22q11 deletion) causes thymic aplasia and T-cell immunodeficiency'],
  },
  adrenal_l: {
    latin: 'Glandula suprarenalis sinistra',
    description: 'Triangular suprarenal gland with distinct cortex (aldosterone, cortisol, androgens) and medulla (adrenaline, noradrenaline). Regulates stress response and homeostasis.',
    stats: [{ label: 'Weight', value: '4–6 g' }, { label: 'Cortex zones', value: '3' }, { label: 'Position', value: 'T12 level' }, { label: 'Hormones', value: '30+' }],
    facts: ['Cortex: zona glomerulosa (aldosterone), zona fasciculata (cortisol), zona reticularis (androgens)', 'Medulla secretes adrenaline (80%) and noradrenaline (20%) in fight-or-flight', 'Addison\'s disease results from primary adrenal insufficiency', 'Cushing\'s syndrome from chronic excess cortisol — central obesity, striae, hypertension'],
  },
  adrenal_r: {
    latin: 'Glandula suprarenalis dextra',
    description: 'The right adrenal gland has a pyramidal shape and abuts the inferior vena cava. Functions identically to the left in producing cortisol, aldosterone, and catecholamines.',
    stats: [{ label: 'Weight', value: '4–6 g' }, { label: 'Blood supply', value: 'Triple' }, { label: 'Position', value: 'T12 level' }, { label: 'Vein', value: 'Direct to IVC' }],
    facts: ['The right adrenal vein drains directly into the inferior vena cava (short, surgically challenging)', 'Phaeochromocytoma — catecholamine-secreting tumour causing hypertensive crises', 'Primary hyperaldosteronism (Conn\'s syndrome) is a curable cause of hypertension', 'Stress activates the hypothalamic-pituitary-adrenal (HPA) axis to release cortisol'],
  },
  pituitary: {
    latin: 'Glandula pituitaria / Hypophysis',
    description: 'The "master gland" situated in the sella turcica, controlling thyroid, adrenal, reproductive, and growth functions via anterior and posterior lobes.',
    stats: [{ label: 'Weight', value: '0.5 g' }, { label: 'Hormones', value: '9+' }, { label: 'Lobes', value: '2' }, { label: 'Position', value: 'Sella turcica' }],
    facts: ['Anterior lobe (adenohypophysis): GH, TSH, ACTH, FSH, LH, prolactin', 'Posterior lobe (neurohypophysis): ADH (vasopressin) and oxytocin — released from hypothalamic neurons', 'Prolactinoma is the most common pituitary adenoma', 'Bitemporal hemianopia from optic chiasm compression is classic for pituitary macroadenoma'],
  },
  esophagus: {
    latin: 'Oesophagus',
    description: 'Muscular tube (~25 cm) conveying food from pharynx to stomach through the diaphragm. Has three anatomical and physiological narrowings.',
    stats: [{ label: 'Length', value: '25 cm' }, { label: 'Narrowings', value: '3' }, { label: 'Wall layers', value: '4' }, { label: 'Transit', value: '8–10 s' }],
    facts: ['Upper third: striated muscle; lower third: smooth muscle; middle: mixed', 'The lower oesophageal sphincter (LOS) prevents gastro-oesophageal reflux', 'Barrett\'s oesophagus (columnar metaplasia) predisposes to adenocarcinoma', 'The oesophagus has no serosal layer — facilitating direct tumour spread'],
  },
  trachea: {
    latin: 'Trachea',
    description: 'Fibrocartilaginous tube ~12 cm long, reinforced by 16–20 C-shaped hyaline cartilage rings. Conducts air between larynx and primary bronchi.',
    stats: [{ label: 'Length', value: '12 cm' }, { label: 'Diameter', value: '1.5–2 cm' }, { label: 'Rings', value: '16–20' }, { label: 'Bifurcation', value: 'T4/T5' }],
    facts: ['Bifurcates at the carina (T4/5 level, angle of Louis) into left and right main bronchi', 'Ciliated pseudostratified columnar epithelium and goblet cells form the mucociliary escalator', 'Tracheotomy performed between rings 2–4 in airway emergencies', 'Tracheal deviation is a clinical sign of tension pneumothorax or mediastinal masses'],
  },
};

// Clean inline SVG icons for body systems (replaces emojis)
function SystemIcon({ system, size = 15 }: { system: string; size?: number }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'hbe-sys-icon',
    'aria-hidden': true as const,
  };

  switch (system) {
    case 'joints':
      return (
        <svg {...props}>
          <circle cx="9" cy="9" r="3" />
          <circle cx="15" cy="15" r="3" />
          <line x1="11.2" y1="11.2" x2="12.8" y2="12.8" />
          <path d="M4 4l2.8 2.8M17.2 17.2L20 20" />
        </svg>
      );
    case 'muscles':
      return (
        <svg {...props}>
          <path d="M22 12h-4l-3 7-4-14-3 7H2" />
        </svg>
      );
    case 'nerves':
      return (
        <svg {...props}>
          <circle cx="12" cy="5" r="2.5" />
          <circle cx="6" cy="17" r="2.5" />
          <circle cx="18" cy="17" r="2.5" />
          <path d="M12 7.5V12m0 0l-4.5 3.3M12 12l4.5 3.3" />
        </svg>
      );
    case 'organs':
      return (
        <svg {...props}>
          <path d="M12 4v8" />
          <path d="M12 10c-2-2-5-2-6.5 1C4 14 4 18 6 19.5c1.5 1 3.5.5 4.5-1V10" />
          <path d="M12 10c2-2 5-2 6.5 1 1.5 3 1.5 7-.5 8.5-1.5 1-3.5.5-4.5-1V10" />
        </svg>
      );
    case 'skeleton':
      return (
        <svg {...props}>
          <line x1="12" y1="3" x2="12" y2="21" />
          <path d="M7 7h10M6 11h12M7 15h10M8.5 19h7" />
        </svg>
      );
    case 'skin':
      return (
        <svg {...props}>
          <polygon points="12 3 2 8 12 13 22 8 12 3" />
          <polyline points="2 12.5 12 17.5 22 12.5" />
          <polyline points="2 17 12 22 22 17" />
        </svg>
      );
    case 'vessels':
      return (
        <svg {...props}>
          <path d="M12 2.7l5.6 6.2a7.5 7.5 0 1 1-11.2 0L12 2.7z" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

// System display metadata
const SYSTEM_META: Record<string, { label: string; color: string }> = {
  joints:   { label: 'Joints',         color: '#ea580c' },
  muscles:  { label: 'Muscular',       color: '#dc2626' },
  nerves:   { label: 'Nervous',        color: '#7c3aed' },
  organs:   { label: 'Organs',         color: '#0284c7' },
  skeleton: { label: 'Skeletal',       color: '#64748b' },
  skin:     { label: 'Integumentary',  color: '#c27b56' },
  vessels:  { label: 'Vascular',       color: '#e11d48' },
};

// Which organ systems to show by default (hide muscles for performance on first load)
const DEFAULT_LAYERS = {
  joints:   false,
  muscles:  false,
  nerves:   true,
  organs:   true,
  skeleton: true,
  skin:     false,
  vessels:  true,
};

type LayerKey = keyof typeof DEFAULT_LAYERS;

// ================================================================
//  Info panel (shared by desktop floating callout & mobile bottom sheet)
// ================================================================
function InfoContent({
  structure,
  selected,
  onDeselect,
  headerAction,
}: {
  structure: AnatomyStructure;
  selected: string | null;
  onDeselect: () => void;
  headerAction?: ReactNode;
}) {
  const clinical = selected ? CLINICAL_DATA[selected] ?? null : null;
  const sysMeta = SYSTEM_META[structure.system] ?? null;

  return (
    <div className="hbe-info-card">
      <div className="hbe-info-card-head">
        {sysMeta ? (
          <div
            className="hbe-info-system-tag"
            style={{ background: sysMeta.color + '1c', color: sysMeta.color, border: `1px solid ${sysMeta.color}40` }}
          >
            <SystemIcon system={structure.system} size={12} />
            <span>{sysMeta.label} System</span>
          </div>
        ) : <span />}
        {headerAction}
      </div>

      <h2 className="hbe-info-name">{structure.label}</h2>
      <p className="hbe-info-latin">
        {clinical?.latin ?? structure.category}
      </p>

      {clinical ? (
        <>
          <div className="hbe-info-divider" />
          <p className="hbe-info-section-label">Overview</p>
          <p className="hbe-info-desc">{clinical.description}</p>

          <div className="hbe-info-stats">
            {clinical.stats.map((s) => (
              <div key={s.label} className="hbe-stat">
                <span className="hbe-stat-value" style={{ color: sysMeta?.color ?? '#38bdf8' }}>
                  {s.value}
                </span>
                <div className="hbe-stat-label">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="hbe-info-divider" />
          <p className="hbe-info-section-label">Key Clinical Facts</p>
          <ul className="hbe-info-facts">
            {clinical.facts.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        </>
      ) : (
        <>
          <div className="hbe-info-divider" />
          <div className="hbe-info-meta-grid">
            <div className="hbe-meta-chip">
              <span>Category</span>
              <strong>{structure.category}</strong>
            </div>
            <div className="hbe-meta-chip">
              <span>System</span>
              <strong style={{ textTransform: 'capitalize' }}>{structure.system}</strong>
            </div>
          </div>
        </>
      )}

      <button type="button" className="hbe-info-deselect" onClick={onDeselect}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
        <span>Clear selection</span>
      </button>
    </div>
  );
}

// ================================================================
//  HumanBodyExplorer
// ================================================================
export function HumanBodyExplorer() {
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedStructure, setSelectedStructure] = useState<AnatomyStructure | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMobileLayers, setShowMobileLayers] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [isMobileView, setIsMobileView] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
  );
  const [clickAnchor, setClickAnchor] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const viewerWrapRef = useRef<HTMLDivElement>(null);
  const pointerTrackerRef = useRef<{ x: number; y: number; hitStructure: boolean }>({
    x: 0,
    y: 0,
    hitStructure: false,
  });

  useEffect(() => {
    const onResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const capturePointerPosition = useCallback((clientX: number, clientY: number) => {
    pointerTrackerRef.current = { x: clientX, y: clientY, hitStructure: false };
    const rect = viewerWrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    setClickAnchor({
      x: clientX - rect.left,
      y: clientY - rect.top,
      w: rect.width,
      h: rect.height,
    });
  }, []);

  const handleViewerPointerUp = useCallback((clientX: number, clientY: number) => {
    const start = pointerTrackerRef.current;
    const dx = clientX - start.x;
    const dy = clientY - start.y;
    const isClick = Math.hypot(dx, dy) < 6;
    if (!isClick) return;

    // Wait briefly so AnatomyViewer's onStructureClick can run and mark hitStructure = true
    window.setTimeout(() => {
      if (!pointerTrackerRef.current.hitStructure) {
        setSelectedKey(null);
        setSelectedStructure(null);
        setShowInfo(false);
      }
    }, 60);
  }, []);

  const handleStructureClick = useCallback((key: string, structure: AnatomyStructure) => {
    pointerTrackerRef.current.hitStructure = true;
    setSelectedKey((prev) => {
      const next = prev === key ? null : key;
      setShowInfo(Boolean(next));
      return next;
    });
    setSelectedStructure((prev) => (prev?.key === key ? null : structure));
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedKey(null);
    setSelectedStructure(null);
    setShowInfo(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    setShowMobileLayers(false);

    // Best-effort native Fullscreen API (falls back smoothly to CSS fixed overlay on iOS Safari)
    try {
      if (next && pageRef.current?.requestFullscreen) {
        await pageRef.current.requestFullscreen();
      } else if (!next && document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // CSS fullscreen overlay still works reliably
    }
  }, [isFullscreen]);

  // Sync state if user exits native fullscreen via browser/hardware back button
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showInfo) {
          setShowInfo(false);
        } else if (showMobileLayers) {
          setShowMobileLayers(false);
        } else if (isFullscreen) {
          setIsFullscreen(false);
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen, showInfo, showMobileLayers]);

  // Lock background page scroll while fullscreen overlay is active
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  const toggleLayer = (key: LayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const layerSystems = Object.keys(DEFAULT_LAYERS) as LayerKey[];

  // Compute clamped desktop floating callout position next to the clicked point
  const getCalloutStyle = () => {
    const cardW = 300;
    const cardMaxH = 420;
    const pad = 16;
    const offset = 18;

    if (!clickAnchor) {
      return { top: 24, right: 20, maxHeight: 'calc(100% - 48px)' };
    }

    const { x, y, w, h } = clickAnchor;
    let left = x + offset;
    if (left + cardW > w - pad) {
      left = x - cardW - offset;
    }
    left = Math.max(pad, Math.min(left, w - cardW - pad));

    const maxAllowedH = Math.min(cardMaxH, Math.max(220, h - pad * 2));
    let top = y - 36;
    top = Math.max(pad, Math.min(top, h - maxAllowedH - pad));

    return {
      left: `${Math.round(left)}px`,
      top: `${Math.round(top)}px`,
      maxHeight: `${Math.round(maxAllowedH)}px`,
    };
  };

  const useSheetMode = isMobileView || (isFullscreen && isMobileView);

  return (
    <div ref={pageRef} className={`hbe-page ${isFullscreen ? 'is-fullscreen' : ''}`}>
      {/* Top bar */}
      <div className="hbe-topbar">
        <div className="hbe-topbar-title">
          <h1>Interactive 3D Body Atlas</h1>
          <p>147 structures · Tap any part for clinical details</p>
        </div>

        <div className="hbe-topbar-controls">
          <div className="hbe-segmented" role="group" aria-label="Body model">
            <button
              type="button"
              className={`hbe-seg-btn ${sex === 'male' ? 'active' : ''}`}
              onClick={() => setSex('male')}
            >
              Male
            </button>
            <button
              type="button"
              className={`hbe-seg-btn ${sex === 'female' ? 'active' : ''}`}
              onClick={() => setSex('female')}
            >
              Female
            </button>
          </div>

          <button
            type="button"
            className={`hbe-ctrl-btn hbe-layers-toggle-btn ${showMobileLayers ? 'active' : ''}`}
            onClick={() => setShowMobileLayers((prev) => !prev)}
            aria-label="Toggle body systems"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
            <span>Systems</span>
          </button>

          <button
            type="button"
            className={`hbe-ctrl-btn hbe-fullscreen-btn ${isFullscreen ? 'active' : ''}`}
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
          >
            {isFullscreen ? (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                </svg>
                <span>Exit</span>
              </>
            ) : (
              <>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                </svg>
                <span>Full Screen</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main layout */}
      <div className="hbe-main">
        {/* Dimmed backdrop when mobile/fullscreen systems drawer is open */}
        {showMobileLayers && (
          <div
            className="hbe-drawer-backdrop"
            onClick={() => setShowMobileLayers(false)}
            aria-hidden="true"
          />
        )}

        {/* Left: layer toggles (static sidebar on desktop, sleek slide-over drawer on mobile/fullscreen) */}
        <aside className={`hbe-sidebar ${showMobileLayers ? 'drawer-open' : ''}`}>
          <div className="hbe-sidebar-header-mobile">
            <span className="hbe-sidebar-label">Body Systems</span>
            <button
              type="button"
              className="hbe-drawer-close"
              onClick={() => setShowMobileLayers(false)}
              aria-label="Close systems panel"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="hbe-sidebar-label desktop-only">Body Systems</div>

          <div className="hbe-sys-list">
            {layerSystems.map((sys) => {
              const meta = SYSTEM_META[sys];
              if (!meta) return null;
              const active = layers[sys];
              return (
                <button
                  key={sys}
                  type="button"
                  className={`hbe-sys-btn ${active ? 'active' : ''}`}
                  style={
                    active
                      ? { borderColor: meta.color + '55', color: meta.color, background: meta.color + '14' }
                      : {}
                  }
                  onClick={() => toggleLayer(sys)}
                >
                  <SystemIcon system={sys} size={15} />
                  <span className="hbe-sys-label">{meta.label}</span>
                  <span
                    className="hbe-sys-dot"
                    style={{ background: active ? meta.color : 'rgba(255,255,255,0.12)' }}
                  />
                </button>
              );
            })}
          </div>

          {selectedKey && (
            <>
              <div className="hbe-sidebar-sep" />
              <button
                type="button"
                className="hbe-clear-btn"
                onClick={clearSelection}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
                <span>Clear selection</span>
              </button>
            </>
          )}
        </aside>

        {/* Centre: full-width 3D viewer */}
        <div
          ref={viewerWrapRef}
          className="hbe-viewer-wrap"
          onPointerDownCapture={(e) => capturePointerPosition(e.clientX, e.clientY)}
          onPointerUpCapture={(e) => handleViewerPointerUp(e.clientX, e.clientY)}
        >
          <AnatomyViewer
            sex={sex}
            layers={layers}
            highlightedKeys={selectedKey ? [selectedKey] : []}
            onStructureClick={handleStructureClick}
            showSexToggle={false}
            showLayerToggles={false}
            showRotateControl={true}
            showZoomControls={true}
            hoverColor="#0284c7"
            highlightColor="#f59e0b"
            className="hbe-viewer-inner"
            style={{ width: '100%', height: '100%', background: '#ffffff' }}
          />

          {/* Subtle anchor pulse dot at the clicked spot on desktop */}
          {!useSheetMode && selectedStructure && showInfo && clickAnchor && (
            <span
              className="hbe-click-anchor-dot"
              style={{ left: `${clickAnchor.x}px`, top: `${clickAnchor.y}px` }}
              aria-hidden="true"
            />
          )}

          {/* Desktop floating callout card positioned near the clicked structure */}
          {!useSheetMode && selectedStructure && showInfo && (
            <div
              className="hbe-floating-callout"
              style={getCalloutStyle()}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label={`${selectedStructure.label} details`}
            >
              <InfoContent
                structure={selectedStructure}
                selected={selectedKey}
                onDeselect={clearSelection}
                headerAction={
                  <button
                    type="button"
                    className="hbe-callout-close"
                    onClick={() => setShowInfo(false)}
                    aria-label="Close details"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                }
              />
            </div>
          )}

          {/* Floating quick Full Screen button on mobile when not fullscreen */}
          {!isFullscreen && (
            <button
              type="button"
              className="hbe-floating-fs-btn"
              onClick={toggleFullscreen}
              aria-label="Open 3D Atlas in full screen"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
              </svg>
              <span>Full Screen</span>
            </button>
          )}

          {/* Subtle bottom hint when nothing is selected */}
          {!selectedStructure && (
            <div className="hbe-fs-hint">
              {isMobileView
                ? 'Pinch to zoom · Drag to rotate · Tap any part'
                : 'Click any structure for details · Drag to rotate · Scroll to zoom'}
            </div>
          )}

          {/* Quick pill to reopen info if dismissed while a part is still selected */}
          {selectedStructure && !showInfo && (
            <button
              type="button"
              className="hbe-reopen-info-btn"
              onClick={() => setShowInfo(true)}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
              <span>{selectedStructure.label}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet Popup for selected structure info */}
      {useSheetMode && selectedStructure && showInfo && (
        <div
          className="hbe-popup-backdrop"
          onClick={() => setShowInfo(false)}
          role="presentation"
        >
          <div
            className="hbe-popup-sheet"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedStructure.label} details`}
          >
            <div className="hbe-popup-handle" aria-hidden="true" />
            <div className="hbe-popup-scroll">
              <InfoContent
                structure={selectedStructure}
                selected={selectedKey}
                onDeselect={clearSelection}
                headerAction={
                  <button
                    type="button"
                    className="hbe-callout-close"
                    onClick={() => setShowInfo(false)}
                    aria-label="Close details"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* Attribution required by CC BY 4.0 */}
      {!isFullscreen && (
        <div className="hbe-attribution">
          Anatomy: BodyParts3D © The Database Center for Life Science (CC BY 4.0); female organs: Human Reference Atlas, HuBMAP (CC BY 4.0);
          female body: MakeHuman (CC0). Adapted by open-anatomy-3d (MIT). Educational use only — not a clinical diagnostic tool.
        </div>
      )}
    </div>
  );
}
