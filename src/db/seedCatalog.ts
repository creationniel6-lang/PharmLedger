import { count, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { inventoryMovements, medications, reorderRequests } from './schema.ts';

interface BaseDrugTemplate {
  generic: string;
  brand: string;
  category: string;
  variants: Array<{ form: string; strength: string; rx: boolean; unitCents: number; costCents: number }>;
}

const MANUFACTURERS = [
  'Novartis Pharma',
  'Pfizer Laboratories',
  'Sanofi Aventis',
  'GSK Consumer',
  'AstraZeneca',
  'Merck Sharp & Dohme',
  'Roche Diagnostics',
  'Bayer Healthcare',
  'Abbott Laboratories',
  'Sandoz Generics',
  'Teva Pharmaceuticals',
  'Boehringer Ingelheim',
  'Takeda Pharma',
  'Johnson & Johnson',
  'Baxter Medical',
];

const BASE_DRUGS: BaseDrugTemplate[] = [
  // Antibiotics (10 drugs x 5 variants = 50)
  {
    generic: 'Amoxicillin',
    brand: 'Amoxil',
    category: 'Antibiotics',
    variants: [
      { form: 'Capsule', strength: '250mg (21s)', rx: true, unitCents: 650, costCents: 380 },
      { form: 'Capsule', strength: '500mg (21s)', rx: true, unitCents: 980, costCents: 560 },
      { form: 'Oral Suspension', strength: '125mg/5mL (100mL)', rx: true, unitCents: 1120, costCents: 640 },
      { form: 'Oral Suspension', strength: '250mg/5mL (100mL)', rx: true, unitCents: 1450, costCents: 840 },
      { form: 'Dispersible Tablet', strength: '500mg (14s)', rx: true, unitCents: 890, costCents: 510 },
    ],
  },
  {
    generic: 'Amoxicillin / Clavulanate',
    brand: 'Augmentin',
    category: 'Antibiotics',
    variants: [
      { form: 'Film Tablet', strength: '625mg (14s)', rx: true, unitCents: 1850, costCents: 1120 },
      { form: 'Film Tablet', strength: '1000mg (14s)', rx: true, unitCents: 2450, costCents: 1490 },
      { form: 'Oral Suspension', strength: '228.5mg/5mL (70mL)', rx: true, unitCents: 1620, costCents: 960 },
      { form: 'Oral Suspension', strength: '457mg/5mL (70mL)', rx: true, unitCents: 2150, costCents: 1290 },
      { form: 'IV Vial', strength: '1.2g Single Vial', rx: true, unitCents: 1480, costCents: 880 },
    ],
  },
  {
    generic: 'Azithromycin',
    brand: 'Zithromax',
    category: 'Antibiotics',
    variants: [
      { form: 'Film Tablet', strength: '250mg (6s)', rx: true, unitCents: 1420, costCents: 820 },
      { form: 'Film Tablet', strength: '500mg (3s)', rx: true, unitCents: 1580, costCents: 910 },
      { form: 'Oral Suspension', strength: '200mg/5mL (15mL)', rx: true, unitCents: 1340, costCents: 780 },
      { form: 'Oral Suspension', strength: '200mg/5mL (30mL)', rx: true, unitCents: 1920, costCents: 1140 },
      { form: 'Capsule', strength: '250mg (10s)', rx: true, unitCents: 1750, costCents: 1020 },
    ],
  },
  {
    generic: 'Ciprofloxacin',
    brand: 'Cipro',
    category: 'Antibiotics',
    variants: [
      { form: 'Film Tablet', strength: '250mg (10s)', rx: true, unitCents: 940, costCents: 520 },
      { form: 'Film Tablet', strength: '500mg (10s)', rx: true, unitCents: 1280, costCents: 710 },
      { form: 'Film Tablet', strength: '750mg (10s)', rx: true, unitCents: 1690, costCents: 980 },
      { form: 'IV Infusion', strength: '200mg/100mL', rx: true, unitCents: 1150, costCents: 640 },
      { form: 'Extended Release', strength: '1000mg (7s)', rx: true, unitCents: 1980, costCents: 1150 },
    ],
  },
  {
    generic: 'Cefuroxime Axetil',
    brand: 'Zinnat',
    category: 'Antibiotics',
    variants: [
      { form: 'Film Tablet', strength: '250mg (10s)', rx: true, unitCents: 1520, costCents: 890 },
      { form: 'Film Tablet', strength: '500mg (10s)', rx: true, unitCents: 2240, costCents: 1340 },
      { form: 'Oral Suspension', strength: '125mg/5mL (50mL)', rx: true, unitCents: 1680, costCents: 990 },
      { form: 'Oral Suspension', strength: '250mg/5mL (50mL)', rx: true, unitCents: 2190, costCents: 1280 },
      { form: 'IV Vial', strength: '750mg Powder Vial', rx: true, unitCents: 1290, costCents: 740 },
    ],
  },
  {
    generic: 'Doxycycline Hyclate',
    brand: 'Vibramycin',
    category: 'Antibiotics',
    variants: [
      { form: 'Capsule', strength: '100mg (10s)', rx: true, unitCents: 760, costCents: 410 },
      { form: 'Capsule', strength: '100mg (30s)', rx: true, unitCents: 1640, costCents: 920 },
      { form: 'Film Tablet', strength: '100mg (14s)', rx: true, unitCents: 980, costCents: 550 },
      { form: 'Delayed Release', strength: '40mg (30s)', rx: true, unitCents: 2850, costCents: 1720 },
      { form: 'Dispersible Tablet', strength: '100mg (10s)', rx: true, unitCents: 840, costCents: 460 },
    ],
  },
  {
    generic: 'Cephalexin',
    brand: 'Keflex',
    category: 'Antibiotics',
    variants: [
      { form: 'Capsule', strength: '250mg (20s)', rx: true, unitCents: 820, costCents: 450 },
      { form: 'Capsule', strength: '500mg (20s)', rx: true, unitCents: 1240, costCents: 690 },
      { form: 'Oral Suspension', strength: '125mg/5mL (100mL)', rx: true, unitCents: 1180, costCents: 670 },
      { form: 'Oral Suspension', strength: '250mg/5mL (100mL)', rx: true, unitCents: 1560, costCents: 890 },
      { form: 'Capsule', strength: '500mg (100s)', rx: true, unitCents: 4400, costCents: 2650 },
    ],
  },
  {
    generic: 'Levofloxacin',
    brand: 'Levaquin',
    category: 'Antibiotics',
    variants: [
      { form: 'Film Tablet', strength: '250mg (10s)', rx: true, unitCents: 1450, costCents: 840 },
      { form: 'Film Tablet', strength: '500mg (7s)', rx: true, unitCents: 1780, costCents: 1020 },
      { form: 'Film Tablet', strength: '750mg (5s)', rx: true, unitCents: 1990, costCents: 1160 },
      { form: 'IV Bag', strength: '500mg/100mL', rx: true, unitCents: 1850, costCents: 1090 },
      { form: 'Oral Solution', strength: '25mg/mL (100mL)', rx: true, unitCents: 2290, costCents: 1350 },
    ],
  },
  {
    generic: 'Metronidazole',
    brand: 'Flagyl',
    category: 'Antibiotics',
    variants: [
      { form: 'Tablet', strength: '250mg (20s)', rx: true, unitCents: 590, costCents: 310 },
      { form: 'Tablet', strength: '500mg (14s)', rx: true, unitCents: 780, costCents: 420 },
      { form: 'Oral Suspension', strength: '200mg/5mL (100mL)', rx: true, unitCents: 990, costCents: 540 },
      { form: 'IV Infusion', strength: '500mg/100mL', rx: true, unitCents: 890, costCents: 480 },
      { form: 'Topical Gel', strength: '0.75% (30g)', rx: true, unitCents: 1650, costCents: 970 },
    ],
  },
  {
    generic: 'Clindamycin HCl',
    brand: 'Cleocin',
    category: 'Antibiotics',
    variants: [
      { form: 'Capsule', strength: '150mg (16s)', rx: true, unitCents: 1120, costCents: 630 },
      { form: 'Capsule', strength: '300mg (16s)', rx: true, unitCents: 1680, costCents: 960 },
      { form: 'Topical Solution', strength: '1% (30mL)', rx: true, unitCents: 1540, costCents: 890 },
      { form: 'Vaginal Cream', strength: '2% (40g)', rx: true, unitCents: 2150, costCents: 1280 },
      { form: 'Oral Solution', strength: '75mg/5mL (100mL)', rx: true, unitCents: 1890, costCents: 1120 },
    ],
  },

  // Analgesics & Anti-inflammatory (10 drugs x 5 = 50)
  {
    generic: 'Paracetamol',
    brand: 'Panadol',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Tablet', strength: '500mg (24s)', rx: false, unitCents: 450, costCents: 230 },
      { form: 'Caplet', strength: '500mg (100s)', rx: false, unitCents: 1290, costCents: 710 },
      { form: 'Extended Release', strength: '665mg (24s)', rx: false, unitCents: 890, costCents: 490 },
      { form: 'Pediatric Syrup', strength: '120mg/5mL (100mL)', rx: false, unitCents: 690, costCents: 370 },
      { form: 'Infant Drops', strength: '100mg/mL (30mL)', rx: false, unitCents: 640, costCents: 340 },
    ],
  },
  {
    generic: 'Ibuprofen',
    brand: 'Advil',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Coated Tablet', strength: '200mg (24s)', rx: false, unitCents: 580, costCents: 310 },
      { form: 'Liquid Capsule', strength: '400mg (20s)', rx: false, unitCents: 920, costCents: 520 },
      { form: 'Film Tablet', strength: '600mg (30s)', rx: true, unitCents: 1180, costCents: 660 },
      { form: 'Pediatric Suspension', strength: '100mg/5mL (120mL)', rx: false, unitCents: 840, costCents: 460 },
      { form: 'Topical Gel', strength: '5% (50g)', rx: false, unitCents: 1090, costCents: 610 },
    ],
  },
  {
    generic: 'Naproxen Sodium',
    brand: 'Aleve',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Tablet', strength: '220mg (24s)', rx: false, unitCents: 790, costCents: 430 },
      { form: 'Film Tablet', strength: '550mg (20s)', rx: true, unitCents: 1320, costCents: 750 },
      { form: 'Tablet', strength: '275mg (20s)', rx: true, unitCents: 960, costCents: 540 },
      { form: 'Extended Release', strength: '500mg (14s)', rx: true, unitCents: 1480, costCents: 860 },
      { form: 'Oral Suspension', strength: '125mg/5mL (100mL)', rx: true, unitCents: 1620, costCents: 940 },
    ],
  },
  {
    generic: 'Diclofenac Sodium',
    brand: 'Voltaren',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Enteric Tablet', strength: '50mg (20s)', rx: true, unitCents: 890, costCents: 480 },
      { form: 'Extended Release', strength: '100mg (10s)', rx: true, unitCents: 1140, costCents: 640 },
      { form: 'Emulgel', strength: '1% (50g)', rx: false, unitCents: 1290, costCents: 740 },
      { form: 'Emulgel Forte', strength: '2.32% (50g)', rx: false, unitCents: 1680, costCents: 980 },
      { form: 'Suppository', strength: '100mg (5s)', rx: true, unitCents: 1020, costCents: 580 },
    ],
  },
  {
    generic: 'Celecoxib',
    brand: 'Celebrex',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Capsule', strength: '100mg (30s)', rx: true, unitCents: 2150, costCents: 1280 },
      { form: 'Capsule', strength: '200mg (30s)', rx: true, unitCents: 2980, costCents: 1790 },
      { form: 'Capsule', strength: '200mg (10s)', rx: true, unitCents: 1180, costCents: 690 },
      { form: 'Capsule', strength: '400mg (10s)', rx: true, unitCents: 1890, costCents: 1120 },
      { form: 'Oral Solution', strength: '120mg/4.8mL', rx: true, unitCents: 2540, costCents: 1520 },
    ],
  },
  {
    generic: 'Meloxicam',
    brand: 'Mobic',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Tablet', strength: '7.5mg (30s)', rx: true, unitCents: 1120, costCents: 620 },
      { form: 'Tablet', strength: '15mg (30s)', rx: true, unitCents: 1540, costCents: 880 },
      { form: 'Capsule', strength: '5mg (30s)', rx: true, unitCents: 1290, costCents: 740 },
      { form: 'Capsule', strength: '10mg (30s)', rx: true, unitCents: 1650, costCents: 960 },
      { form: 'Oral Suspension', strength: '7.5mg/5mL (100mL)', rx: true, unitCents: 1490, costCents: 860 },
    ],
  },
  {
    generic: 'Etoricoxib',
    brand: 'Arcoxia',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Film Tablet', strength: '30mg (14s)', rx: true, unitCents: 1560, costCents: 920 },
      { form: 'Film Tablet', strength: '60mg (14s)', rx: true, unitCents: 1940, costCents: 1150 },
      { form: 'Film Tablet', strength: '90mg (14s)', rx: true, unitCents: 2290, costCents: 1380 },
      { form: 'Film Tablet', strength: '120mg (7s)', rx: true, unitCents: 1850, costCents: 1090 },
      { form: 'Film Tablet', strength: '90mg (28s)', rx: true, unitCents: 4120, costCents: 2490 },
    ],
  },
  {
    generic: 'Mefenamic Acid',
    brand: 'Ponstan',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Capsule', strength: '250mg (20s)', rx: true, unitCents: 740, costCents: 410 },
      { form: 'Film Tablet', strength: '500mg (10s)', rx: true, unitCents: 680, costCents: 370 },
      { form: 'Film Tablet', strength: '500mg (30s)', rx: true, unitCents: 1620, costCents: 920 },
      { form: 'Oral Suspension', strength: '50mg/5mL (60mL)', rx: true, unitCents: 890, costCents: 490 },
      { form: 'Capsule', strength: '250mg (100s)', rx: true, unitCents: 2890, costCents: 1680 },
    ],
  },
  {
    generic: 'Tramadol / Paracetamol',
    brand: 'Ultracet',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Film Tablet', strength: '37.5mg/325mg (10s)', rx: true, unitCents: 1380, costCents: 790 },
      { form: 'Film Tablet', strength: '37.5mg/325mg (30s)', rx: true, unitCents: 3450, costCents: 2050 },
      { form: 'Capsule', strength: 'Tramadol 50mg (10s)', rx: true, unitCents: 1120, costCents: 630 },
      { form: 'Extended Release', strength: 'Tramadol 100mg (10s)', rx: true, unitCents: 1640, costCents: 950 },
      { form: 'Oral Drops', strength: '100mg/mL (10mL)', rx: true, unitCents: 1520, costCents: 890 },
    ],
  },
  {
    generic: 'Aspirin Low-Dose',
    brand: 'Bayer Aspirin',
    category: 'Analgesics & Anti-inflammatory',
    variants: [
      { form: 'Enteric Tablet', strength: '81mg (30s)', rx: false, unitCents: 520, costCents: 270 },
      { form: 'Enteric Tablet', strength: '100mg (30s)', rx: false, unitCents: 560, costCents: 290 },
      { form: 'Chewable Tablet', strength: '81mg (36s)', rx: false, unitCents: 610, costCents: 320 },
      { form: 'Enteric Tablet', strength: '325mg (24s)', rx: false, unitCents: 690, costCents: 360 },
      { form: 'Enteric Tablet', strength: '100mg (100s)', rx: false, unitCents: 1340, costCents: 720 },
    ],
  },

  // Cardiovascular (10 drugs x 5 = 50)
  {
    generic: 'Amlodipine Besylate',
    brand: 'Norvasc',
    category: 'Cardiovascular',
    variants: [
      { form: 'Tablet', strength: '5mg (30s)', rx: true, unitCents: 980, costCents: 520 },
      { form: 'Tablet', strength: '10mg (30s)', rx: true, unitCents: 1340, costCents: 740 },
      { form: 'Tablet', strength: '2.5mg (30s)', rx: true, unitCents: 840, costCents: 450 },
      { form: 'Tablet', strength: '5mg (90s)', rx: true, unitCents: 2590, costCents: 1420 },
      { form: 'Oral Suspension', strength: '1mg/mL (150mL)', rx: true, unitCents: 2890, costCents: 1690 },
    ],
  },
  {
    generic: 'Losartan Potassium',
    brand: 'Cozaar',
    category: 'Cardiovascular',
    variants: [
      { form: 'Film Tablet', strength: '25mg (30s)', rx: true, unitCents: 1020, costCents: 560 },
      { form: 'Film Tablet', strength: '50mg (30s)', rx: true, unitCents: 1380, costCents: 770 },
      { form: 'Film Tablet', strength: '100mg (30s)', rx: true, unitCents: 1840, costCents: 1040 },
      { form: 'Combo + HCTZ', strength: '50mg/12.5mg (30s)', rx: true, unitCents: 1690, costCents: 960 },
      { form: 'Combo + HCTZ', strength: '100mg/25mg (30s)', rx: true, unitCents: 2180, costCents: 1260 },
    ],
  },
  {
    generic: 'Atorvastatin Calcium',
    brand: 'Lipitor',
    category: 'Cardiovascular',
    variants: [
      { form: 'Film Tablet', strength: '10mg (30s)', rx: true, unitCents: 1240, costCents: 680 },
      { form: 'Film Tablet', strength: '20mg (30s)', rx: true, unitCents: 1690, costCents: 940 },
      { form: 'Film Tablet', strength: '40mg (30s)', rx: true, unitCents: 2240, costCents: 1280 },
      { form: 'Film Tablet', strength: '80mg (30s)', rx: true, unitCents: 2950, costCents: 1710 },
      { form: 'Film Tablet', strength: '20mg (90s)', rx: true, unitCents: 4480, costCents: 2590 },
    ],
  },
  {
    generic: 'Rosuvastatin Calcium',
    brand: 'Crestor',
    category: 'Cardiovascular',
    variants: [
      { form: 'Film Tablet', strength: '5mg (30s)', rx: true, unitCents: 1480, costCents: 840 },
      { form: 'Film Tablet', strength: '10mg (30s)', rx: true, unitCents: 1960, costCents: 1120 },
      { form: 'Film Tablet', strength: '20mg (30s)', rx: true, unitCents: 2640, costCents: 1540 },
      { form: 'Film Tablet', strength: '40mg (30s)', rx: true, unitCents: 3390, costCents: 1980 },
      { form: 'Film Tablet', strength: '10mg (90s)', rx: true, unitCents: 5190, costCents: 2980 },
    ],
  },
  {
    generic: 'Metoprolol Succinate',
    brand: 'Toprol-XL',
    category: 'Cardiovascular',
    variants: [
      { form: 'Extended Release', strength: '25mg (30s)', rx: true, unitCents: 1090, costCents: 610 },
      { form: 'Extended Release', strength: '50mg (30s)', rx: true, unitCents: 1380, costCents: 780 },
      { form: 'Extended Release', strength: '100mg (30s)', rx: true, unitCents: 1790, costCents: 1020 },
      { form: 'Extended Release', strength: '200mg (30s)', rx: true, unitCents: 2390, costCents: 1390 },
      { form: 'Tartrate Tablet', strength: '50mg (30s)', rx: true, unitCents: 890, costCents: 480 },
    ],
  },
  {
    generic: 'Lisinopril',
    brand: 'Prinivil',
    category: 'Cardiovascular',
    variants: [
      { form: 'Tablet', strength: '5mg (30s)', rx: true, unitCents: 760, costCents: 410 },
      { form: 'Tablet', strength: '10mg (30s)', rx: true, unitCents: 940, costCents: 510 },
      { form: 'Tablet', strength: '20mg (30s)', rx: true, unitCents: 1180, costCents: 650 },
      { form: 'Tablet', strength: '40mg (30s)', rx: true, unitCents: 1520, costCents: 850 },
      { form: 'Combo + HCTZ', strength: '20mg/12.5mg (30s)', rx: true, unitCents: 1390, costCents: 770 },
    ],
  },
  {
    generic: 'Clopidogrel Bisulfate',
    brand: 'Plavix',
    category: 'Cardiovascular',
    variants: [
      { form: 'Film Tablet', strength: '75mg (28s)', rx: true, unitCents: 1980, costCents: 1140 },
      { form: 'Film Tablet', strength: '75mg (90s)', rx: true, unitCents: 5490, costCents: 3250 },
      { form: 'Film Tablet', strength: '300mg Loading (4s)', rx: true, unitCents: 1450, costCents: 840 },
      { form: 'Combo + Aspirin', strength: '75mg/100mg (30s)', rx: true, unitCents: 2380, costCents: 1390 },
      { form: 'Film Tablet', strength: '75mg (14s)', rx: true, unitCents: 1090, costCents: 620 },
    ],
  },
  {
    generic: 'Valsartan',
    brand: 'Diovan',
    category: 'Cardiovascular',
    variants: [
      { form: 'Film Tablet', strength: '40mg (28s)', rx: true, unitCents: 1390, costCents: 790 },
      { form: 'Film Tablet', strength: '80mg (28s)', rx: true, unitCents: 1780, costCents: 1030 },
      { form: 'Film Tablet', strength: '160mg (28s)', rx: true, unitCents: 2340, costCents: 1360 },
      { form: 'Combo + Amlodipine', strength: '160mg/5mg (28s)', rx: true, unitCents: 2980, costCents: 1760 },
      { form: 'Combo + HCTZ', strength: '160mg/12.5mg (28s)', rx: true, unitCents: 2650, costCents: 1550 },
    ],
  },
  {
    generic: 'Furosemide',
    brand: 'Lasix',
    category: 'Cardiovascular',
    variants: [
      { form: 'Tablet', strength: '20mg (30s)', rx: true, unitCents: 540, costCents: 280 },
      { form: 'Tablet', strength: '40mg (30s)', rx: true, unitCents: 680, costCents: 360 },
      { form: 'Tablet', strength: '80mg (30s)', rx: true, unitCents: 940, costCents: 510 },
      { form: 'Oral Solution', strength: '10mg/mL (60mL)', rx: true, unitCents: 1120, costCents: 630 },
      { form: 'IV Ampoule', strength: '20mg/2mL (10s)', rx: true, unitCents: 1450, costCents: 820 },
    ],
  },
  {
    generic: 'Telmisartan',
    brand: 'Micardis',
    category: 'Cardiovascular',
    variants: [
      { form: 'Tablet', strength: '20mg (28s)', rx: true, unitCents: 1420, costCents: 810 },
      { form: 'Tablet', strength: '40mg (28s)', rx: true, unitCents: 1850, costCents: 1070 },
      { form: 'Tablet', strength: '80mg (28s)', rx: true, unitCents: 2420, costCents: 1410 },
      { form: 'Combo + Amlodipine', strength: '80mg/5mg (28s)', rx: true, unitCents: 3120, costCents: 1840 },
      { form: 'Combo + HCTZ', strength: '80mg/12.5mg (28s)', rx: true, unitCents: 2790, costCents: 1640 },
    ],
  },

  // Endocrine & Diabetes (8 drugs x 5 = 40)
  {
    generic: 'Metformin HCl',
    brand: 'Glucophage',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Film Tablet', strength: '500mg (30s)', rx: true, unitCents: 640, costCents: 340 },
      { form: 'Film Tablet', strength: '850mg (30s)', rx: true, unitCents: 890, costCents: 480 },
      { form: 'Film Tablet', strength: '1000mg (30s)', rx: true, unitCents: 1040, costCents: 560 },
      { form: 'Extended Release', strength: '500mg XR (30s)', rx: true, unitCents: 980, costCents: 530 },
      { form: 'Extended Release', strength: '1000mg XR (30s)', rx: true, unitCents: 1480, costCents: 820 },
    ],
  },
  {
    generic: 'Glimepiride',
    brand: 'Amaryl',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Tablet', strength: '1mg (30s)', rx: true, unitCents: 920, costCents: 510 },
      { form: 'Tablet', strength: '2mg (30s)', rx: true, unitCents: 1240, costCents: 690 },
      { form: 'Tablet', strength: '3mg (30s)', rx: true, unitCents: 1580, costCents: 890 },
      { form: 'Tablet', strength: '4mg (30s)', rx: true, unitCents: 1890, costCents: 1080 },
      { form: 'Combo + Metformin', strength: '2mg/500mg (30s)', rx: true, unitCents: 1750, costCents: 990 },
    ],
  },
  {
    generic: 'Sitagliptin Phosphate',
    brand: 'Januvia',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Film Tablet', strength: '25mg (28s)', rx: true, unitCents: 3650, costCents: 2240 },
      { form: 'Film Tablet', strength: '50mg (28s)', rx: true, unitCents: 4280, costCents: 2650 },
      { form: 'Film Tablet', strength: '100mg (28s)', rx: true, unitCents: 4890, costCents: 3040 },
      { form: 'Combo + Metformin', strength: '50mg/500mg (28s)', rx: true, unitCents: 4520, costCents: 2810 },
      { form: 'Combo + Metformin', strength: '50mg/1000mg (28s)', rx: true, unitCents: 4950, costCents: 3090 },
    ],
  },
  {
    generic: 'Empagliflozin',
    brand: 'Jardiance',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Film Tablet', strength: '10mg (30s)', rx: true, unitCents: 5400, costCents: 3380 },
      { form: 'Film Tablet', strength: '25mg (30s)', rx: true, unitCents: 5890, costCents: 3690 },
      { form: 'Combo + Metformin', strength: '12.5mg/500mg (30s)', rx: true, unitCents: 5620, costCents: 3520 },
      { form: 'Combo + Metformin', strength: '12.5mg/1000mg (30s)', rx: true, unitCents: 5980, costCents: 3740 },
      { form: 'Combo + Linagliptin', strength: '25mg/5mg (30s)', rx: true, unitCents: 6450, costCents: 4050 },
    ],
  },
  {
    generic: 'Insulin Glargine',
    brand: 'Lantus',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Pre-filled Pen', strength: '100 U/mL (3mL Pen)', rx: true, unitCents: 3450, costCents: 2140 },
      { form: 'SoloStar Pack', strength: '100 U/mL (5x3mL)', rx: true, unitCents: 15800, costCents: 9950 },
      { form: 'Vial', strength: '100 U/mL (10mL)', rx: true, unitCents: 8900, costCents: 5600 },
      { form: 'Toujeo Pen', strength: '300 U/mL (1.5mL)', rx: true, unitCents: 4650, costCents: 2920 },
      { form: 'Toujeo Pack', strength: '300 U/mL (3x1.5mL)', rx: true, unitCents: 13200, costCents: 8300 },
    ],
  },
  {
    generic: 'Insulin Aspart',
    brand: 'NovoRapid',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'FlexPen', strength: '100 U/mL (3mL Pen)', rx: true, unitCents: 3120, costCents: 1940 },
      { form: 'FlexPen Pack', strength: '100 U/mL (5x3mL)', rx: true, unitCents: 14500, costCents: 9100 },
      { form: 'Penfill Cartridge', strength: '100 U/mL (5x3mL)', rx: true, unitCents: 13800, costCents: 8650 },
      { form: 'Vial', strength: '100 U/mL (10mL)', rx: true, unitCents: 8200, costCents: 5150 },
      { form: 'Mix 30/70 Pen', strength: '100 U/mL (3mL)', rx: true, unitCents: 3350, costCents: 2090 },
    ],
  },
  {
    generic: 'Levothyroxine Sodium',
    brand: 'Synthroid',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Tablet', strength: '25mcg (30s)', rx: true, unitCents: 820, costCents: 450 },
      { form: 'Tablet', strength: '50mcg (30s)', rx: true, unitCents: 940, costCents: 520 },
      { form: 'Tablet', strength: '75mcg (30s)', rx: true, unitCents: 1060, costCents: 590 },
      { form: 'Tablet', strength: '100mcg (30s)', rx: true, unitCents: 1180, costCents: 660 },
      { form: 'Tablet', strength: '125mcg (30s)', rx: true, unitCents: 1290, costCents: 720 },
    ],
  },
  {
    generic: 'Prednisone',
    brand: 'Deltasone',
    category: 'Endocrine & Diabetes',
    variants: [
      { form: 'Tablet', strength: '5mg (30s)', rx: true, unitCents: 590, costCents: 310 },
      { form: 'Tablet', strength: '10mg (30s)', rx: true, unitCents: 740, costCents: 390 },
      { form: 'Tablet', strength: '20mg (30s)', rx: true, unitCents: 980, costCents: 530 },
      { form: 'Oral Solution', strength: '5mg/5mL (120mL)', rx: true, unitCents: 1290, costCents: 720 },
      { form: 'Dose Pack', strength: '10mg Taper (21s)', rx: true, unitCents: 1150, costCents: 640 },
    ],
  },

  // Respiratory (8 drugs x 5 = 40)
  {
    generic: 'Salbutamol Sulfate',
    brand: 'Ventolin',
    category: 'Respiratory',
    variants: [
      { form: 'HFA Inhaler', strength: '100mcg/act (200 Doses)', rx: true, unitCents: 1450, costCents: 840 },
      { form: 'Nebule', strength: '2.5mg/2.5mL (20s)', rx: true, unitCents: 1680, costCents: 960 },
      { form: 'Nebulizer Solution', strength: '5mg/mL (20mL)', rx: true, unitCents: 1320, costCents: 750 },
      { form: 'Oral Syrup', strength: '2mg/5mL (100mL)', rx: true, unitCents: 780, costCents: 420 },
      { form: 'Tablet', strength: '4mg (30s)', rx: true, unitCents: 650, costCents: 350 },
    ],
  },
  {
    generic: 'Budesonide / Formoterol',
    brand: 'Symbicort',
    category: 'Respiratory',
    variants: [
      { form: 'Turbuhaler', strength: '160/4.5mcg (60 Doses)', rx: true, unitCents: 4250, costCents: 2620 },
      { form: 'Turbuhaler', strength: '160/4.5mcg (120 Doses)', rx: true, unitCents: 6890, costCents: 4280 },
      { form: 'Turbuhaler', strength: '320/9mcg (60 Doses)', rx: true, unitCents: 5640, costCents: 3490 },
      { form: 'HFA Inhaler', strength: '80/4.5mcg (120 Doses)', rx: true, unitCents: 4980, costCents: 3090 },
      { form: 'Respules', strength: 'Budesonide 0.5mg/2mL (20s)', rx: true, unitCents: 2940, costCents: 1790 },
    ],
  },
  {
    generic: 'Fluticasone Propionate',
    brand: 'Flixonase',
    category: 'Respiratory',
    variants: [
      { form: 'Nasal Spray', strength: '50mcg/spray (120 Doses)', rx: false, unitCents: 1890, costCents: 1090 },
      { form: 'Diskus Inhaler', strength: '100mcg (60 Doses)', rx: true, unitCents: 3150, costCents: 1890 },
      { form: 'Diskus Inhaler', strength: '250mcg (60 Doses)', rx: true, unitCents: 3980, costCents: 2420 },
      { form: 'HFA Inhaler', strength: '125mcg (120 Doses)', rx: true, unitCents: 3420, costCents: 2050 },
      { form: 'Combo + Salmeterol', strength: '250/50mcg Diskus', rx: true, unitCents: 5250, costCents: 3240 },
    ],
  },
  {
    generic: 'Montelukast Sodium',
    brand: 'Singulair',
    category: 'Respiratory',
    variants: [
      { form: 'Film Tablet', strength: '10mg (30s)', rx: true, unitCents: 1980, costCents: 1140 },
      { form: 'Chewable Tablet', strength: '5mg (30s)', rx: true, unitCents: 1740, costCents: 990 },
      { form: 'Chewable Tablet', strength: '4mg (30s)', rx: true, unitCents: 1620, costCents: 920 },
      { form: 'Oral Granules', strength: '4mg Sachet (28s)', rx: true, unitCents: 2150, costCents: 1260 },
      { form: 'Combo + Levocetirizine', strength: '10mg/5mg (30s)', rx: true, unitCents: 2340, costCents: 1380 },
    ],
  },
  {
    generic: 'Tiotropium Bromide',
    brand: 'Spiriva',
    category: 'Respiratory',
    variants: [
      { form: 'HandiHaler Kit', strength: '18mcg (30 Caps)', rx: true, unitCents: 5890, costCents: 3680 },
      { form: 'Respimat Inhaler', strength: '2.5mcg (60 Puffs)', rx: true, unitCents: 6150, costCents: 3840 },
      { form: 'Respimat Refill', strength: '2.5mcg (60 Puffs)', rx: true, unitCents: 5490, costCents: 3420 },
      { form: 'HandiHaler Refill', strength: '18mcg (30 Caps)', rx: true, unitCents: 5240, costCents: 3260 },
      { form: 'Combo + Olodaterol', strength: '2.5/2.5mcg Respimat', rx: true, unitCents: 6980, costCents: 4380 },
    ],
  },
  {
    generic: 'Acetylcysteine (NAC)',
    brand: 'Fluimucil',
    category: 'Respiratory',
    variants: [
      { form: 'Effervescent Tablet', strength: '600mg (10s)', rx: false, unitCents: 1240, costCents: 710 },
      { form: 'Oral Granules', strength: '200mg Sachet (30s)', rx: false, unitCents: 1490, costCents: 860 },
      { form: 'Oral Granules', strength: '600mg Sachet (20s)', rx: false, unitCents: 2180, costCents: 1280 },
      { form: 'Oral Syrup', strength: '100mg/5mL (150mL)', rx: false, unitCents: 1340, costCents: 770 },
      { form: 'Inhalation Solution', strength: '20% (10mL Vial)', rx: true, unitCents: 1120, costCents: 640 },
    ],
  },
  {
    generic: 'Ambroxol HCl',
    brand: 'Mucosolvan',
    category: 'Respiratory',
    variants: [
      { form: 'Tablet', strength: '30mg (20s)', rx: false, unitCents: 790, costCents: 430 },
      { form: 'Retard Capsule', strength: '75mg (20s)', rx: false, unitCents: 1280, costCents: 720 },
      { form: 'Adult Syrup', strength: '30mg/5mL (100mL)', rx: false, unitCents: 980, costCents: 540 },
      { form: 'Pediatric Syrup', strength: '15mg/5mL (100mL)', rx: false, unitCents: 840, costCents: 460 },
      { form: 'Oral Drops', strength: '7.5mg/mL (50mL)', rx: false, unitCents: 920, costCents: 510 },
    ],
  },
  {
    generic: 'Dextromethorphan HBr',
    brand: 'Robitussin DM',
    category: 'Respiratory',
    variants: [
      { form: 'Cough Syrup', strength: '15mg/5mL (120mL)', rx: false, unitCents: 890, costCents: 480 },
      { form: 'Softgel', strength: '15mg (20s)', rx: false, unitCents: 780, costCents: 420 },
      { form: 'Extended Suspension', strength: '30mg/5mL (89mL)', rx: false, unitCents: 1240, costCents: 690 },
      { form: 'DM Max Syrup', strength: '20mg/400mg (120mL)', rx: false, unitCents: 1150, costCents: 640 },
      { form: 'Throat Lozenges', strength: '7.5mg Honey (18s)', rx: false, unitCents: 640, costCents: 350 },
    ],
  },

  // Gastrointestinal (8 drugs x 5 = 40)
  {
    generic: 'Omeprazole',
    brand: 'Prilosec',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Delayed Capsule', strength: '20mg (14s)', rx: false, unitCents: 940, costCents: 510 },
      { form: 'Delayed Capsule', strength: '20mg (28s)', rx: false, unitCents: 1620, costCents: 890 },
      { form: 'Delayed Capsule', strength: '40mg (28s)', rx: true, unitCents: 2140, costCents: 1210 },
      { form: 'MUPS Tablet', strength: '20mg (14s)', rx: true, unitCents: 1380, costCents: 780 },
      { form: 'IV Vial', strength: '40mg Lyophilized', rx: true, unitCents: 1290, costCents: 720 },
    ],
  },
  {
    generic: 'Esomeprazole Magnesium',
    brand: 'Nexium',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Delayed Tablet', strength: '20mg (14s)', rx: false, unitCents: 1480, costCents: 840 },
      { form: 'Delayed Tablet', strength: '40mg (14s)', rx: true, unitCents: 1980, costCents: 1150 },
      { form: 'Delayed Tablet', strength: '40mg (28s)', rx: true, unitCents: 3590, costCents: 2120 },
      { form: 'Oral Suspension', strength: '10mg Packet (30s)', rx: true, unitCents: 3840, costCents: 2290 },
      { form: 'IV Vial', strength: '40mg Infusion', rx: true, unitCents: 1650, costCents: 940 },
    ],
  },
  {
    generic: 'Pantoprazole Sodium',
    brand: 'Protonix',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Enteric Tablet', strength: '20mg (28s)', rx: true, unitCents: 1340, costCents: 750 },
      { form: 'Enteric Tablet', strength: '40mg (28s)', rx: true, unitCents: 1790, costCents: 1020 },
      { form: 'Enteric Tablet', strength: '40mg (90s)', rx: true, unitCents: 4680, costCents: 2740 },
      { form: 'Oral Granules', strength: '40mg Packet (30s)', rx: true, unitCents: 2890, costCents: 1690 },
      { form: 'IV Vial', strength: '40mg Single Vial', rx: true, unitCents: 1420, costCents: 810 },
    ],
  },
  {
    generic: 'Loperamide HCl',
    brand: 'Imodium',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Capsule', strength: '2mg (12s)', rx: false, unitCents: 640, costCents: 340 },
      { form: 'Caplet', strength: '2mg (24s)', rx: false, unitCents: 1080, costCents: 580 },
      { form: 'Instants Melt', strength: '2mg (12s)', rx: false, unitCents: 890, costCents: 480 },
      { form: 'Combo + Simethicone', strength: '2mg/125mg (12s)', rx: false, unitCents: 980, costCents: 530 },
      { form: 'Oral Solution', strength: '1mg/5mL (120mL)', rx: false, unitCents: 940, costCents: 510 },
    ],
  },
  {
    generic: 'Ondansetron HCl',
    brand: 'Zofran',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Film Tablet', strength: '4mg (10s)', rx: true, unitCents: 1290, costCents: 720 },
      { form: 'Film Tablet', strength: '8mg (10s)', rx: true, unitCents: 1840, costCents: 1050 },
      { form: 'ODT Melt Tablet', strength: '4mg (10s)', rx: true, unitCents: 1480, costCents: 840 },
      { form: 'ODT Melt Tablet', strength: '8mg (10s)', rx: true, unitCents: 2120, costCents: 1220 },
      { form: 'Oral Solution', strength: '4mg/5mL (50mL)', rx: true, unitCents: 1960, costCents: 1140 },
    ],
  },
  {
    generic: 'Domperidone',
    brand: 'Motilium',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Film Tablet', strength: '10mg (30s)', rx: true, unitCents: 980, costCents: 530 },
      { form: 'Orodispersible', strength: '10mg (20s)', rx: true, unitCents: 1120, costCents: 620 },
      { form: 'Oral Suspension', strength: '1mg/mL (100mL)', rx: true, unitCents: 1090, costCents: 610 },
      { form: 'Film Tablet', strength: '10mg (100s)', rx: true, unitCents: 2790, costCents: 1580 },
      { form: 'Suppository', strength: '30mg (6s)', rx: true, unitCents: 1180, costCents: 660 },
    ],
  },
  {
    generic: 'Lactulose',
    brand: 'Duphalac',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Oral Solution', strength: '3.3g/5mL (200mL)', rx: false, unitCents: 1180, costCents: 650 },
      { form: 'Oral Solution', strength: '3.3g/5mL (500mL)', rx: false, unitCents: 2290, costCents: 1320 },
      { form: 'Sachet', strength: '15mL (20s)', rx: false, unitCents: 1640, costCents: 940 },
      { form: 'Fruit Flavor Solution', strength: '3.3g/5mL (300mL)', rx: false, unitCents: 1520, costCents: 860 },
      { form: 'Oral Solution', strength: '1000mL Clinical', rx: false, unitCents: 3890, costCents: 2280 },
    ],
  },
  {
    generic: 'Alginate / Antacid',
    brand: 'Gaviscon',
    category: 'Gastrointestinal',
    variants: [
      { form: 'Liquid Peppermint', strength: '150mL Bottle', rx: false, unitCents: 960, costCents: 530 },
      { form: 'Double Action Liquid', strength: '300mL Bottle', rx: false, unitCents: 1590, costCents: 890 },
      { form: 'Chewable Tablet', strength: 'Mint (24s)', rx: false, unitCents: 880, costCents: 480 },
      { form: 'Liquid Sachet', strength: '10mL (12s)', rx: false, unitCents: 1140, costCents: 630 },
      { form: 'Advance Aniseed', strength: '250mL Bottle', rx: false, unitCents: 1480, costCents: 840 },
    ],
  },

  // Dermatological (8 drugs x 5 = 40)
  {
    generic: 'Hydrocortisone',
    brand: 'Cortizone-10',
    category: 'Dermatological',
    variants: [
      { form: 'Cream', strength: '1% (30g)', rx: false, unitCents: 790, costCents: 420 },
      { form: 'Ointment', strength: '1% (30g)', rx: false, unitCents: 820, costCents: 440 },
      { form: 'Cream', strength: '2.5% (30g)', rx: true, unitCents: 1180, costCents: 660 },
      { form: 'Scalp Lotion', strength: '1% (50mL)', rx: true, unitCents: 1340, costCents: 760 },
      { form: 'Soothing Aloe Cream', strength: '1% (56g)', rx: false, unitCents: 1190, costCents: 670 },
    ],
  },
  {
    generic: 'Mupirocin',
    brand: 'Bactroban',
    category: 'Dermatological',
    variants: [
      { form: 'Ointment', strength: '2% (15g)', rx: true, unitCents: 1390, costCents: 780 },
      { form: 'Ointment', strength: '2% (30g)', rx: true, unitCents: 2150, costCents: 1240 },
      { form: 'Cream', strength: '2% (15g)', rx: true, unitCents: 1420, costCents: 810 },
      { form: 'Nasal Ointment', strength: '2% (3g)', rx: true, unitCents: 1580, costCents: 910 },
      { form: 'Ointment', strength: '2% (5g)', rx: true, unitCents: 780, costCents: 430 },
    ],
  },
  {
    generic: 'Clotrimazole',
    brand: 'Canesten',
    category: 'Dermatological',
    variants: [
      { form: 'Topical Cream', strength: '1% (20g)', rx: false, unitCents: 840, costCents: 460 },
      { form: 'Topical Cream', strength: '1% (50g)', rx: false, unitCents: 1380, costCents: 770 },
      { form: 'Dermal Solution', strength: '1% (30mL)', rx: false, unitCents: 1120, costCents: 620 },
      { form: 'Vaginal Tablet', strength: '500mg Single', rx: false, unitCents: 1450, costCents: 820 },
      { form: 'Combo + Hydrocortisone', strength: '1%/1% (30g)', rx: true, unitCents: 1590, costCents: 910 },
    ],
  },
  {
    generic: 'Terbinafine HCl',
    brand: 'Lamisil',
    category: 'Dermatological',
    variants: [
      { form: 'Cream', strength: '1% (15g)', rx: false, unitCents: 1180, costCents: 650 },
      { form: 'Cream', strength: '1% (30g)', rx: false, unitCents: 1790, costCents: 1020 },
      { form: 'Dermal Spray', strength: '1% (30mL)', rx: false, unitCents: 1540, costCents: 870 },
      { form: 'Once Gel', strength: '1% (4g)', rx: false, unitCents: 1690, costCents: 960 },
      { form: 'Oral Tablet', strength: '250mg (14s)', rx: true, unitCents: 2240, costCents: 1310 },
    ],
  },
  {
    generic: 'Betamethasone Valerate',
    brand: 'Betnovate',
    category: 'Dermatological',
    variants: [
      { form: 'Cream', strength: '0.1% (15g)', rx: true, unitCents: 960, costCents: 530 },
      { form: 'Ointment', strength: '0.1% (30g)', rx: true, unitCents: 1380, costCents: 780 },
      { form: 'Scalp Application', strength: '0.1% (100mL)', rx: true, unitCents: 1890, costCents: 1090 },
      { form: 'Combo + Fusidic Acid', strength: '0.1%/2% (15g)', rx: true, unitCents: 1750, costCents: 1010 },
      { form: 'Combo + Neomycin', strength: '0.1%/0.5% (30g)', rx: true, unitCents: 1490, costCents: 850 },
    ],
  },
  {
    generic: 'Ketoconazole',
    brand: 'Nizoral',
    category: 'Dermatological',
    variants: [
      { form: 'Medicated Shampoo', strength: '2% (100mL)', rx: false, unitCents: 1680, costCents: 960 },
      { form: 'Medicated Shampoo', strength: '2% (200mL)', rx: false, unitCents: 2650, costCents: 1540 },
      { form: 'Topical Cream', strength: '2% (30g)', rx: true, unitCents: 1190, costCents: 670 },
      { form: 'Shampoo Sachet', strength: '2% (12x6mL)', rx: false, unitCents: 1420, costCents: 810 },
      { form: 'Oral Tablet', strength: '200mg (10s)', rx: true, unitCents: 1340, costCents: 760 },
    ],
  },
  {
    generic: 'Tretinoin',
    brand: 'Retin-A',
    category: 'Dermatological',
    variants: [
      { form: 'Cream', strength: '0.025% (20g)', rx: true, unitCents: 1850, costCents: 1070 },
      { form: 'Cream', strength: '0.05% (20g)', rx: true, unitCents: 2140, costCents: 1250 },
      { form: 'Gel', strength: '0.025% (20g)', rx: true, unitCents: 1980, costCents: 1150 },
      { form: 'Microsphere Gel', strength: '0.04% (45g)', rx: true, unitCents: 3890, costCents: 2340 },
      { form: 'Cream', strength: '0.1% (20g)', rx: true, unitCents: 2490, costCents: 1460 },
    ],
  },
  {
    generic: 'Adapalene',
    brand: 'Differin',
    category: 'Dermatological',
    variants: [
      { form: 'Gel', strength: '0.1% (15g)', rx: false, unitCents: 1590, costCents: 910 },
      { form: 'Gel', strength: '0.1% (45g)', rx: false, unitCents: 2980, costCents: 1760 },
      { form: 'Gel', strength: '0.3% (45g)', rx: true, unitCents: 3940, costCents: 2360 },
      { form: 'Combo + Benzoyl Peroxide', strength: '0.1%/2.5% (30g)', rx: true, unitCents: 3450, costCents: 2050 },
      { form: 'Cream', strength: '0.1% (45g)', rx: true, unitCents: 2840, costCents: 1680 },
    ],
  },

  // Ophthalmic & Otic (6 drugs x 5 = 30)
  {
    generic: 'Artificial Tears (CMC)',
    brand: 'Refresh Tears',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Eye Drops', strength: '0.5% (15mL)', rx: false, unitCents: 1180, costCents: 660 },
      { form: 'Preservative-Free Vials', strength: '0.5% (30x0.4mL)', rx: false, unitCents: 1890, costCents: 1090 },
      { form: 'Liquigel', strength: '1% (15mL)', rx: false, unitCents: 1390, costCents: 790 },
      { form: 'Nighttime Ointment', strength: '3.5g Tube', rx: false, unitCents: 1240, costCents: 700 },
      { form: 'Dual Pack', strength: '0.5% (2x15mL)', rx: false, unitCents: 2150, costCents: 1240 },
    ],
  },
  {
    generic: 'Tobramycin / Dexamethasone',
    brand: 'TobraDex',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Eye Drops', strength: '0.3%/0.1% (5mL)', rx: true, unitCents: 2140, costCents: 1260 },
      { form: 'Eye Ointment', strength: '0.3%/0.1% (3.5g)', rx: true, unitCents: 2290, costCents: 1350 },
      { form: 'Tobramycin Plain Drops', strength: '0.3% (5mL)', rx: true, unitCents: 1480, costCents: 850 },
      { form: 'ST Suspension', strength: '0.3%/0.05% (5mL)', rx: true, unitCents: 2450, costCents: 1460 },
      { form: 'Tobramycin Plain Ointment', strength: '0.3% (3.5g)', rx: true, unitCents: 1590, costCents: 920 },
    ],
  },
  {
    generic: 'Moxifloxacin Ophthalmic',
    brand: 'Vigamox',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Eye Drops', strength: '0.5% (5mL)', rx: true, unitCents: 2490, costCents: 1480 },
      { form: 'Eye Drops', strength: '0.5% (3mL)', rx: true, unitCents: 1780, costCents: 1040 },
      { form: 'Single-Dose Vials', strength: '0.5% (20x0.5mL)', rx: true, unitCents: 3120, costCents: 1860 },
      { form: 'Combo + Dexamethasone', strength: '0.5%/0.1% (5mL)', rx: true, unitCents: 2890, costCents: 1720 },
      { form: 'Eye Ointment', strength: '0.5% (3.5g)', rx: true, unitCents: 2340, costCents: 1390 },
    ],
  },
  {
    generic: 'Latanoprost',
    brand: 'Xalatan',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Eye Drops', strength: '0.005% (2.5mL)', rx: true, unitCents: 2890, costCents: 1720 },
      { form: 'Combo + Timolol', strength: '0.005%/0.5% (2.5mL)', rx: true, unitCents: 3450, costCents: 2080 },
      { form: 'Preservative-Free', strength: '0.005% (30 Vials)', rx: true, unitCents: 3980, costCents: 2410 },
      { form: '3-Month Pack', strength: '0.005% (3x2.5mL)', rx: true, unitCents: 7890, costCents: 4780 },
      { form: 'Travoprost Alt Drops', strength: '0.004% (2.5mL)', rx: true, unitCents: 3120, costCents: 1870 },
    ],
  },
  {
    generic: 'Olopatadine HCl',
    brand: 'Patanol',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Eye Drops', strength: '0.1% (5mL)', rx: false, unitCents: 1980, costCents: 1150 },
      { form: 'Once Daily Drops', strength: '0.2% (2.5mL)', rx: false, unitCents: 2340, costCents: 1380 },
      { form: 'Extra Strength Drops', strength: '0.7% (2.5mL)', rx: false, unitCents: 2890, costCents: 1720 },
      { form: 'Nasal Spray', strength: '665mcg (30.5g)', rx: true, unitCents: 3150, costCents: 1890 },
      { form: 'Single-Dose Vials', strength: '0.1% (20s)', rx: true, unitCents: 2640, costCents: 1560 },
    ],
  },
  {
    generic: 'Ciprofloxacin / Dexamethasone Otic',
    brand: 'Ciprodex',
    category: 'Ophthalmic & Otic',
    variants: [
      { form: 'Ear Drops', strength: '0.3%/0.1% (7.5mL)', rx: true, unitCents: 2650, costCents: 1580 },
      { form: 'Plain Ciprofloxacin Otic', strength: '0.2% (15 Vials)', rx: true, unitCents: 2140, costCents: 1260 },
      { form: 'Polymyxin B / Hydrocortisone', strength: '10mL Ear Drops', rx: true, unitCents: 1580, costCents: 910 },
      { form: 'Carbamide Peroxide Ear Wax', strength: '6.5% (15mL)', rx: false, unitCents: 790, costCents: 420 },
      { form: 'Ofloxacin Otic', strength: '0.3% (10mL)', rx: true, unitCents: 1890, costCents: 1110 },
    ],
  },

  // Neurological (8 drugs x 5 = 40)
  {
    generic: 'Sertraline HCl',
    brand: 'Zoloft',
    category: 'Neurological',
    variants: [
      { form: 'Film Tablet', strength: '25mg (30s)', rx: true, unitCents: 1240, costCents: 690 },
      { form: 'Film Tablet', strength: '50mg (30s)', rx: true, unitCents: 1580, costCents: 890 },
      { form: 'Film Tablet', strength: '100mg (30s)', rx: true, unitCents: 1940, costCents: 1120 },
      { form: 'Oral Concentrate', strength: '20mg/mL (60mL)', rx: true, unitCents: 2450, costCents: 1450 },
      { form: 'Film Tablet', strength: '50mg (90s)', rx: true, unitCents: 4120, costCents: 2390 },
    ],
  },
  {
    generic: 'Escitalopram Oxalate',
    brand: 'Lexapro',
    category: 'Neurological',
    variants: [
      { form: 'Film Tablet', strength: '5mg (28s)', rx: true, unitCents: 1620, costCents: 930 },
      { form: 'Film Tablet', strength: '10mg (28s)', rx: true, unitCents: 2140, costCents: 1250 },
      { form: 'Film Tablet', strength: '20mg (28s)', rx: true, unitCents: 2790, costCents: 1650 },
      { form: 'Oral Solution', strength: '5mg/5mL (240mL)', rx: true, unitCents: 3250, costCents: 1940 },
      { form: 'ODT Melt Tablet', strength: '10mg (28s)', rx: true, unitCents: 2490, costCents: 1470 },
    ],
  },
  {
    generic: 'Gabapentin',
    brand: 'Neurontin',
    category: 'Neurological',
    variants: [
      { form: 'Capsule', strength: '100mg (30s)', rx: true, unitCents: 980, costCents: 540 },
      { form: 'Capsule', strength: '300mg (30s)', rx: true, unitCents: 1450, costCents: 820 },
      { form: 'Capsule', strength: '400mg (30s)', rx: true, unitCents: 1780, costCents: 1020 },
      { form: 'Film Tablet', strength: '600mg (30s)', rx: true, unitCents: 2340, costCents: 1360 },
      { form: 'Film Tablet', strength: '800mg (30s)', rx: true, unitCents: 2890, costCents: 1690 },
    ],
  },
  {
    generic: 'Pregabalin',
    brand: 'Lyrica',
    category: 'Neurological',
    variants: [
      { form: 'Capsule', strength: '25mg (56s)', rx: true, unitCents: 2450, costCents: 1440 },
      { form: 'Capsule', strength: '50mg (56s)', rx: true, unitCents: 2980, costCents: 1760 },
      { form: 'Capsule', strength: '75mg (56s)', rx: true, unitCents: 3540, costCents: 2120 },
      { form: 'Capsule', strength: '150mg (56s)', rx: true, unitCents: 4490, costCents: 2710 },
      { form: 'Capsule', strength: '300mg (56s)', rx: true, unitCents: 5620, costCents: 3420 },
    ],
  },
  {
    generic: 'Levetiracetam',
    brand: 'Keppra',
    category: 'Neurological',
    variants: [
      { form: 'Film Tablet', strength: '250mg (60s)', rx: true, unitCents: 2890, costCents: 1710 },
      { form: 'Film Tablet', strength: '500mg (60s)', rx: true, unitCents: 3980, costCents: 2380 },
      { form: 'Film Tablet', strength: '750mg (60s)', rx: true, unitCents: 4950, costCents: 2990 },
      { form: 'Film Tablet', strength: '1000mg (60s)', rx: true, unitCents: 5890, costCents: 3580 },
      { form: 'Oral Solution', strength: '100mg/mL (300mL)', rx: true, unitCents: 4650, costCents: 2810 },
    ],
  },
  {
    generic: 'Sumatriptan Succinate',
    brand: 'Imitrex',
    category: 'Neurological',
    variants: [
      { form: 'Tablet', strength: '50mg (6s)', rx: true, unitCents: 1980, costCents: 1150 },
      { form: 'Tablet', strength: '100mg (6s)', rx: true, unitCents: 2450, costCents: 1450 },
      { form: 'Nasal Spray', strength: '20mg (6 Units)', rx: true, unitCents: 4890, costCents: 2960 },
      { form: 'Auto-Injector', strength: '6mg/0.5mL (2s)', rx: true, unitCents: 6450, costCents: 3940 },
      { form: 'Tablet', strength: '50mg (18s)', rx: true, unitCents: 5120, costCents: 3090 },
    ],
  },
  {
    generic: 'Betahistine Dihydrochloride',
    brand: 'Serc',
    category: 'Neurological',
    variants: [
      { form: 'Tablet', strength: '8mg (30s)', rx: true, unitCents: 1090, costCents: 610 },
      { form: 'Tablet', strength: '16mg (30s)', rx: true, unitCents: 1640, costCents: 940 },
      { form: 'Tablet', strength: '24mg (30s)', rx: true, unitCents: 2180, costCents: 1270 },
      { form: 'Tablet', strength: '16mg (60s)', rx: true, unitCents: 2950, costCents: 1720 },
      { form: 'Oral Solution', strength: '8mg/mL (60mL)', rx: true, unitCents: 1840, costCents: 1060 },
    ],
  },
  {
    generic: 'Donepezil HCl',
    brand: 'Aricept',
    category: 'Neurological',
    variants: [
      { form: 'Film Tablet', strength: '5mg (28s)', rx: true, unitCents: 2650, costCents: 1580 },
      { form: 'Film Tablet', strength: '10mg (28s)', rx: true, unitCents: 3420, costCents: 2050 },
      { form: 'ODT Melt Tablet', strength: '5mg (28s)', rx: true, unitCents: 2890, costCents: 1730 },
      { form: 'ODT Melt Tablet', strength: '10mg (28s)', rx: true, unitCents: 3690, costCents: 2220 },
      { form: 'Film Tablet', strength: '23mg (30s)', rx: true, unitCents: 4980, costCents: 3020 },
    ],
  },

  // Antihistamines & Allergy (8 drugs x 5 = 40)
  {
    generic: 'Cetirizine Dihydrochloride',
    brand: 'Zyrtec',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Film Tablet', strength: '10mg (10s)', rx: false, unitCents: 490, costCents: 250 },
      { form: 'Film Tablet', strength: '10mg (30s)', rx: false, unitCents: 1090, costCents: 580 },
      { form: 'Oral Syrup', strength: '5mg/5mL (60mL)', rx: false, unitCents: 780, costCents: 420 },
      { form: 'Oral Drops', strength: '10mg/mL (20mL)', rx: false, unitCents: 840, costCents: 460 },
      { form: 'Combo + Pseudoephedrine', strength: '5mg/120mg (12s)', rx: false, unitCents: 1180, costCents: 650 },
    ],
  },
  {
    generic: 'Loratadine',
    brand: 'Claritin',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Tablet', strength: '10mg (10s)', rx: false, unitCents: 520, costCents: 270 },
      { form: 'Tablet', strength: '10mg (30s)', rx: false, unitCents: 1140, costCents: 610 },
      { form: 'RediTabs Melt', strength: '10mg (20s)', rx: false, unitCents: 1290, costCents: 700 },
      { form: 'Pediatric Syrup', strength: '5mg/5mL (120mL)', rx: false, unitCents: 980, costCents: 530 },
      { form: 'Claritin-D 24Hr', strength: '10mg/240mg (10s)', rx: false, unitCents: 1450, costCents: 810 },
    ],
  },
  {
    generic: 'Fexofenadine HCl',
    brand: 'Allegra',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Film Tablet', strength: '60mg (20s)', rx: false, unitCents: 1120, costCents: 610 },
      { form: 'Film Tablet', strength: '120mg (15s)', rx: false, unitCents: 1290, costCents: 710 },
      { form: 'Film Tablet', strength: '180mg (30s)', rx: false, unitCents: 2150, costCents: 1220 },
      { form: 'Oral Suspension', strength: '30mg/5mL (120mL)', rx: false, unitCents: 1480, costCents: 830 },
      { form: 'Allegra-D 12Hr', strength: '60mg/120mg (20s)', rx: false, unitCents: 1890, costCents: 1080 },
    ],
  },
  {
    generic: 'Levocetirizine',
    brand: 'Xyzal',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Film Tablet', strength: '5mg (10s)', rx: false, unitCents: 780, costCents: 420 },
      { form: 'Film Tablet', strength: '5mg (30s)', rx: false, unitCents: 1690, costCents: 950 },
      { form: 'Oral Solution', strength: '2.5mg/5mL (150mL)', rx: false, unitCents: 1420, costCents: 790 },
      { form: 'Film Tablet', strength: '5mg (60s)', rx: false, unitCents: 2980, costCents: 1710 },
      { form: 'ODT Melt', strength: '5mg (20s)', rx: false, unitCents: 1450, costCents: 810 },
    ],
  },
  {
    generic: 'Desloratadine',
    brand: 'Aerius',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Film Tablet', strength: '5mg (10s)', rx: false, unitCents: 890, costCents: 490 },
      { form: 'Film Tablet', strength: '5mg (30s)', rx: false, unitCents: 1940, costCents: 1110 },
      { form: 'Oral Syrup', strength: '2.5mg/5mL (120mL)', rx: false, unitCents: 1380, costCents: 780 },
      { form: 'ODT Melt', strength: '5mg (20s)', rx: false, unitCents: 1620, costCents: 920 },
      { form: 'Combo + Pseudoephedrine', strength: '2.5mg/120mg (14s)', rx: false, unitCents: 1540, costCents: 870 },
    ],
  },
  {
    generic: 'Diphenhydramine HCl',
    brand: 'Benadryl',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Capsule', strength: '25mg (24s)', rx: false, unitCents: 580, costCents: 310 },
      { form: 'Capsule', strength: '50mg (24s)', rx: false, unitCents: 740, costCents: 390 },
      { form: 'Allergy Liquid', strength: '12.5mg/5mL (120mL)', rx: false, unitCents: 790, costCents: 420 },
      { form: 'Topical Anti-Itch Cream', strength: '2% (28g)', rx: false, unitCents: 860, costCents: 470 },
      { form: 'IV Ampoule', strength: '50mg/mL (10s)', rx: true, unitCents: 1680, costCents: 960 },
    ],
  },
  {
    generic: 'Mometasone Furoate',
    brand: 'Nasonex',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Nasal Spray', strength: '50mcg (140 Sprays)', rx: false, unitCents: 2150, costCents: 1240 },
      { form: 'Nasal Spray', strength: '50mcg (60 Sprays)', rx: false, unitCents: 1380, costCents: 780 },
      { form: 'Topical Cream', strength: '0.1% (15g)', rx: true, unitCents: 1290, costCents: 730 },
      { form: 'Topical Ointment', strength: '0.1% (30g)', rx: true, unitCents: 1840, costCents: 1060 },
      { form: 'Scalp Lotion', strength: '0.1% (30mL)', rx: true, unitCents: 1680, costCents: 960 },
    ],
  },
  {
    generic: 'Oxymetazoline HCl',
    brand: 'Afrin',
    category: 'Antihistamines & Allergy',
    variants: [
      { form: 'Nasal Spray', strength: '0.05% (15mL)', rx: false, unitCents: 780, costCents: 420 },
      { form: 'No-Drip Mist', strength: '0.05% (15mL)', rx: false, unitCents: 890, costCents: 480 },
      { form: 'Extra Moisturizing', strength: '0.05% (15mL)', rx: false, unitCents: 940, costCents: 510 },
      { form: 'Pediatric Drops', strength: '0.025% (15mL)', rx: false, unitCents: 760, costCents: 410 },
      { form: 'Menthol Relief Spray', strength: '0.05% (15mL)', rx: false, unitCents: 920, costCents: 500 },
    ],
  },

  // Vitamins & Supplements (13 drugs x 5 = 65)
  {
    generic: 'Ascorbic Acid (Vitamin C)',
    brand: 'Redoxon',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Chewable Tablet', strength: '500mg (60s)', rx: false, unitCents: 980, costCents: 520 },
      { form: 'Effervescent Tablet', strength: '1000mg Orange (15s)', rx: false, unitCents: 1120, costCents: 610 },
      { form: 'Effervescent + Zinc', strength: '1000mg/10mg (30s)', rx: false, unitCents: 1890, costCents: 1080 },
      { form: 'Non-Acidic Capsule', strength: '500mg (100s)', rx: false, unitCents: 1450, costCents: 810 },
      { form: 'Pediatric Syrup', strength: '100mg/5mL (120mL)', rx: false, unitCents: 760, costCents: 410 },
    ],
  },
  {
    generic: 'Cholecalciferol (Vitamin D3)',
    brand: 'D-Cure',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Softgel', strength: '1000 IU (60s)', rx: false, unitCents: 890, costCents: 470 },
      { form: 'Softgel', strength: '2000 IU (90s)', rx: false, unitCents: 1290, costCents: 710 },
      { form: 'Softgel', strength: '5000 IU (60s)', rx: false, unitCents: 1480, costCents: 820 },
      { form: 'High-Dose Capsule', strength: '50000 IU (12s)', rx: true, unitCents: 1980, costCents: 1140 },
      { form: 'Oral Drops', strength: '400 IU/drop (30mL)', rx: false, unitCents: 1150, costCents: 630 },
    ],
  },
  {
    generic: 'Neurotropic B-Complex (B1+B6+B12)',
    brand: 'Neurobion',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Coated Tablet', strength: '100/200/0.2mg (30s)', rx: false, unitCents: 1340, costCents: 740 },
      { form: 'Coated Tablet', strength: '100/200/0.2mg (60s)', rx: false, unitCents: 2390, costCents: 1360 },
      { form: 'Forte Tablet', strength: '100/100/5mg (30s)', rx: false, unitCents: 1780, costCents: 1010 },
      { form: 'IM Ampoule', strength: '3mL (3 Ampoules)', rx: true, unitCents: 1490, costCents: 840 },
      { form: 'Methylcobalamin Tab', strength: '500mcg (30s)', rx: false, unitCents: 1560, costCents: 880 },
    ],
  },
  {
    generic: 'Calcium Carbonate + Vitamin D3',
    brand: 'Caltrate',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Film Tablet', strength: '600mg/400IU (60s)', rx: false, unitCents: 1240, costCents: 680 },
      { form: 'Plus Minerals Tab', strength: '600mg/800IU (60s)', rx: false, unitCents: 1580, costCents: 890 },
      { form: 'Chewable Tablet', strength: '600mg/400IU (60s)', rx: false, unitCents: 1390, costCents: 770 },
      { form: 'Calcium Citrate + D3', strength: '315mg/250IU (100s)', rx: false, unitCents: 1750, costCents: 990 },
      { form: 'Bone Health Soft Chew', strength: '500mg/400IU (60s)', rx: false, unitCents: 1620, costCents: 910 },
    ],
  },
  {
    generic: 'Ferrous Sulfate + Folic Acid',
    brand: 'Feroglobin',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Sustained Capsule', strength: '150mg/0.5mg (30s)', rx: false, unitCents: 980, costCents: 530 },
      { form: 'Film Tablet', strength: '325mg Iron (60s)', rx: false, unitCents: 840, costCents: 450 },
      { form: 'Liquid Iron + B12', strength: '200mL Bottle', rx: false, unitCents: 1340, costCents: 750 },
      { form: 'Slow-Release Tablet', strength: '160mg (30s)', rx: false, unitCents: 1120, costCents: 620 },
      { form: 'Pediatric Iron Drops', strength: '15mg/mL (50mL)', rx: false, unitCents: 960, costCents: 520 },
    ],
  },
  {
    generic: 'Folic Acid',
    brand: 'Folacin',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Tablet', strength: '400mcg (100s)', rx: false, unitCents: 640, costCents: 330 },
      { form: 'Tablet', strength: '800mcg (100s)', rx: false, unitCents: 780, costCents: 410 },
      { form: 'Tablet', strength: '5mg (30s)', rx: true, unitCents: 690, costCents: 360 },
      { form: 'Methylfolate Capsule', strength: '1000mcg (60s)', rx: false, unitCents: 1680, costCents: 960 },
      { form: 'Prenatal Multi + DHA', strength: '800mcg (30s)', rx: false, unitCents: 1890, costCents: 1080 },
    ],
  },
  {
    generic: 'Omega-3 Fish Oil (EPA/DHA)',
    brand: 'Seven Seas',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Softgel', strength: '1000mg (60s)', rx: false, unitCents: 1450, costCents: 810 },
      { form: 'Triple Strength Softgel', strength: '1200mg (60s)', rx: false, unitCents: 2290, costCents: 1320 },
      { form: 'Odorless Softgel', strength: '1000mg (100s)', rx: false, unitCents: 2150, costCents: 1240 },
      { form: 'Cod Liver Oil Liquid', strength: '300mL Bottle', rx: false, unitCents: 1640, costCents: 930 },
      { form: 'Krill Oil Softgel', strength: '500mg (30s)', rx: false, unitCents: 2490, costCents: 1460 },
    ],
  },
  {
    generic: 'Zinc Sulfate / Gluconate',
    brand: 'Zinkid',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Tablet', strength: '20mg (30s)', rx: false, unitCents: 680, costCents: 360 },
      { form: 'Tablet', strength: '50mg (60s)', rx: false, unitCents: 940, costCents: 510 },
      { form: 'Pediatric Syrup', strength: '20mg/5mL (60mL)', rx: false, unitCents: 720, costCents: 390 },
      { form: 'Lozenges + Vit C', strength: '15mg/60mg (24s)', rx: false, unitCents: 890, costCents: 480 },
      { form: 'Picolinate Capsule', strength: '30mg (60s)', rx: false, unitCents: 1180, costCents: 650 },
    ],
  },
  {
    generic: 'Magnesium Glycinate / Citrate',
    brand: 'Magne-B6',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Film Tablet', strength: '400mg (60s)', rx: false, unitCents: 1480, costCents: 830 },
      { form: 'Glycinate Capsule', strength: '200mg (90s)', rx: false, unitCents: 1980, costCents: 1140 },
      { form: 'Effervescent Tablet', strength: '300mg (20s)', rx: false, unitCents: 1240, costCents: 690 },
      { form: 'Magne + B6 Tablet', strength: '470mg/5mg (50s)', rx: false, unitCents: 1590, costCents: 900 },
      { form: 'Powder Drink Mix', strength: '350mg (30 Sachets)', rx: false, unitCents: 2150, costCents: 1240 },
    ],
  },
  {
    generic: 'Adult Daily Multivitamin',
    brand: 'Centrum',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Adult Tablet', strength: 'Complete A-Z (30s)', rx: false, unitCents: 1180, costCents: 650 },
      { form: 'Adult Tablet', strength: 'Complete A-Z (100s)', rx: false, unitCents: 2890, costCents: 1680 },
      { form: 'Silver 50+ Tablet', strength: 'Multimineral (60s)', rx: false, unitCents: 2240, costCents: 1290 },
      { form: 'Energy + Ginseng', strength: 'B-Vitamins (30s)', rx: false, unitCents: 1690, costCents: 960 },
      { form: 'Kids Chewable', strength: 'Fruit Blend (60s)', rx: false, unitCents: 1420, costCents: 790 },
    ],
  },
  {
    generic: 'Oral Rehydration Salts (ORS)',
    brand: 'Hydrite',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Powder Sachet', strength: 'WHO Low-Osm (10s)', rx: false, unitCents: 540, costCents: 280 },
      { form: 'Powder Sachet', strength: 'Orange Flavor (20s)', rx: false, unitCents: 980, costCents: 530 },
      { form: 'Ready-to-Drink', strength: '500mL Berry', rx: false, unitCents: 620, costCents: 340 },
      { form: 'Ready-to-Drink', strength: '500mL Apple', rx: false, unitCents: 620, costCents: 340 },
      { form: 'Effervescent Tube', strength: 'Electrolytes (10s)', rx: false, unitCents: 890, costCents: 480 },
    ],
  },
  {
    generic: 'Probiotic Multi-Strain (10B CFU)',
    brand: 'Florastor',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Capsule', strength: '250mg S. boulardii (20s)', rx: false, unitCents: 2340, costCents: 1360 },
      { form: 'Capsule', strength: '10B CFU 8-Strain (30s)', rx: false, unitCents: 2150, costCents: 1240 },
      { form: 'Pediatric Sachet', strength: '5B CFU (10s)', rx: false, unitCents: 1480, costCents: 840 },
      { form: 'Delayed Capsule', strength: '25B CFU Daily (30s)', rx: false, unitCents: 2980, costCents: 1750 },
      { form: 'Oral Suspension Vials', strength: '2B Spores (10x5mL)', rx: false, unitCents: 1690, costCents: 970 },
    ],
  },
  {
    generic: 'Coenzyme Q10 (Ubiquinol)',
    brand: 'Kaneka Q10',
    category: 'Vitamins & Supplements',
    variants: [
      { form: 'Softgel', strength: '100mg (30s)', rx: false, unitCents: 1980, costCents: 1140 },
      { form: 'Softgel', strength: '200mg (30s)', rx: false, unitCents: 2940, costCents: 1720 },
      { form: 'Ubiquinol Softgel', strength: '100mg Active (60s)', rx: false, unitCents: 3890, costCents: 2320 },
      { form: 'Softgel', strength: '100mg (90s)', rx: false, unitCents: 4650, costCents: 2780 },
      { form: 'Combo + Omega-3', strength: '100mg/500mg (30s)', rx: false, unitCents: 2650, costCents: 1550 },
    ],
  },

  // Medical Supplies & First Aid (13 items x 5 = 65) -> Total: 10+10+10+8+8+8+8+6+8+8+13+13 = 100 base templates x 5 = 500!
  // Let's verify count: 10 + 10 + 10 + 8 + 8 + 8 + 8 + 6 + 8 + 8 + 13 + 13 = 110? Wait let's count carefully!
  // Antibiotics: 10
  // Analgesics: 10
  // Cardiovascular: 10
  // Endocrine: 8
  // Respiratory: 8
  // GI: 8
  // Derm: 8
  // Ophthalmic: 6
  // Neurological: 8
  // Antihistamines: 8
  // Vitamins: 13
  // Subtotal so far = 10+10+10+8+8+8+8+6+8+8+13 = 97!
  // So Medical Supplies & First Aid needs 3 templates (3 x 5 = 15) -> 97 + 3 = 100 base templates x 5 = 500 exact items!
  {
    generic: 'Sterile Adhesive Bandage & Gauze',
    brand: 'Nexcare',
    category: 'Medical Supplies & First Aid',
    variants: [
      { form: 'Sterile Gauze Pad', strength: '4x4 in (25s)', rx: false, unitCents: 680, costCents: 360 },
      { form: 'Waterproof Dressing', strength: 'Assorted (20s)', rx: false, unitCents: 740, costCents: 390 },
      { form: 'Elastic Crepe Bandage', strength: '3 in x 5 yd', rx: false, unitCents: 520, costCents: 270 },
      { form: 'Micropore Surgical Tape', strength: '1 in x 10 yd (2s)', rx: false, unitCents: 640, costCents: 340 },
      { form: 'Hydrocolloid Blister Pad', strength: 'Medium (6s)', rx: false, unitCents: 980, costCents: 530 },
    ],
  },
  {
    generic: 'Antiseptic & Wound Care Solution',
    brand: 'Betadine',
    category: 'Medical Supplies & First Aid',
    variants: [
      { form: 'Povidone-Iodine Solution', strength: '10% (120mL)', rx: false, unitCents: 890, costCents: 480 },
      { form: 'Povidone-Iodine Gargle', strength: '1% (240mL)', rx: false, unitCents: 1180, costCents: 650 },
      { form: 'Chlorhexidine Antiseptic', strength: '2%/70% Swabs (50s)', rx: false, unitCents: 1340, costCents: 740 },
      { form: 'Isopropyl Alcohol Swabs', strength: '70% Sterile (100s)', rx: false, unitCents: 490, costCents: 250 },
      { form: 'Sterile Saline Wound Wash', strength: '0.9% NaCl (210mL)', rx: false, unitCents: 940, costCents: 510 },
    ],
  },
  {
    generic: 'Diagnostic & Dispensing Consumables',
    brand: 'MedCare Pro',
    category: 'Medical Supplies & First Aid',
    variants: [
      { form: 'Blood Glucose Test Strips', strength: 'Box of 50 Strips', rx: false, unitCents: 2450, costCents: 1450 },
      { form: 'Sterile Insulin Syringes', strength: '31G 1mL (100s)', rx: false, unitCents: 1890, costCents: 1090 },
      { form: 'Digital Fever Thermometer', strength: 'Flex Tip Clinical', rx: false, unitCents: 1240, costCents: 680 },
      { form: 'Nitrile Exam Gloves', strength: 'Powder-Free M (100s)', rx: false, unitCents: 1380, costCents: 770 },
      { form: 'Surgical Face Masks', strength: 'ASTM Level 2 (50s)', rx: false, unitCents: 1120, costCents: 610 },
    ],
  },
];

function pad4(num: number): string {
  return String(num).padStart(4, '0');
}

function formatYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildPreRegistered500Items() {
  const items: Array<typeof medications.$inferInsert> = [];
  // Reference baseline date: 2026-12-06
  const baseDate = new Date(Date.UTC(2026, 11, 6));
  let idx = 1;

  for (const drug of BASE_DRUGS) {
    for (const variant of drug.variants) {
      const sku = `RX-${pad4(idx)}`;
      const manufacturer = MANUFACTURERS[(idx * 7) % MANUFACTURERS.length];
      const aisle = String.fromCharCode(65 + ((idx - 1) % 8)); // A-H
      const shelf = String(((idx - 1) % 14) + 1).padStart(2, '0');
      const isColdChain =
        drug.generic.includes('Insulin') || drug.generic.includes('Latanoprost');
      const storageLocation = isColdChain
        ? `Cold Chain R-${String((idx % 4) + 1).padStart(2, '0')}`
        : `Aisle ${aisle}-${shelf}`;

      const reorderLevel = variant.rx ? 25 + (idx % 4) * 5 : 30 + (idx % 5) * 5;

      // Deterministic realistic distribution of stock & expiry states
      let stockQty: number;
      if (idx % 33 === 0) {
        stockQty = 0; // Out of stock (~15 items)
      } else if (idx % 9 === 0) {
        stockQty = 4 + (idx % Math.max(5, reorderLevel - 6)); // Low stock alert (~55 items)
      } else {
        stockQty = reorderLevel + 18 + ((idx * 13) % 165); // Healthy stock
      }

      const expDate = new Date(baseDate.getTime());
      if (idx % 41 === 0) {
        // Expired (~12 items): 8 to 48 days ago
        expDate.setUTCDate(expDate.getUTCDate() - (8 + (idx % 40)));
      } else if (idx % 25 === 0) {
        // Expiring within 30 days (~20 items)
        expDate.setUTCDate(expDate.getUTCDate() + 4 + (idx % 24));
      } else if (idx % 19 === 0) {
        // Expiring in 31-85 days (~25 items)
        expDate.setUTCDate(expDate.getUTCDate() + 32 + (idx % 52));
      } else {
        // Valid 120 to 900 days ahead
        expDate.setUTCDate(expDate.getUTCDate() + 120 + ((idx * 17) % 780));
      }

      const batchNumber = `BN-26${String(((idx * 3) % 12) + 1).padStart(2, '0')}-${pad4(
        1000 + ((idx * 37) % 8999)
      )}`;

      items.push({
        sku,
        name: `${drug.generic} ${variant.strength}`,
        genericName: `${drug.generic} (${drug.brand})`,
        category: drug.category,
        dosageForm: variant.form,
        strength: variant.strength,
        manufacturer,
        batchNumber,
        stockQty,
        reorderLevel,
        unitPriceCents: variant.unitCents,
        costPriceCents: variant.costCents,
        expiryDate: formatYmd(expDate),
        storageLocation,
        requiresPrescription: variant.rx,
        imageUrl: null, // Intentionally null for all 500 pre-registered items so staff can upload images
      });

      idx++;
    }
  }

  return items;
}

let seedInFlight: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
  if (seedInFlight) {
    return seedInFlight;
  }

  seedInFlight = (async () => {
    try {
      const [{ total }] = await db.select({ total: count() }).from(medications);
      if (total > 0) {
        return;
      }

      const items = buildPreRegistered500Items();

      await db.transaction(async (tx) => {
        const chunkSize = 100;
        const insertedIds: Array<{
          id: number;
          sku: string;
          stockQty: number;
          reorderLevel: number;
          unitPriceCents: number;
          costPriceCents: number;
        }> = [];

        for (let i = 0; i < items.length; i += chunkSize) {
          const chunk = items.slice(i, i + chunkSize);
          const inserted = await tx
            .insert(medications)
            .values(chunk)
            .onConflictDoNothing({ target: medications.sku })
            .returning({
              id: medications.id,
              sku: medications.sku,
              stockQty: medications.stockQty,
              reorderLevel: medications.reorderLevel,
              unitPriceCents: medications.unitPriceCents,
              costPriceCents: medications.costPriceCents,
            });
          insertedIds.push(...inserted);
        }

        if (insertedIds.length === 0) {
          return;
        }

        // Seed realistic November & December 2026 monthly inventory movements for reporting & analytics
        const [{ moveCount }] = await tx
          .select({ moveCount: count() })
          .from(inventoryMovements);

        if (moveCount === 0) {
          const movementRows: Array<typeof inventoryMovements.$inferInsert> = [];
          const decDates = [
            '2026-12-01T09:15:00Z',
            '2026-12-01T14:20:00Z',
            '2026-12-02T10:05:00Z',
            '2026-12-02T16:45:00Z',
            '2026-12-03T11:30:00Z',
            '2026-12-04T09:40:00Z',
            '2026-12-04T15:10:00Z',
            '2026-12-05T10:25:00Z',
            '2026-12-05T17:05:00Z',
            '2026-12-06T08:30:00Z',
          ];
          const novDates = [
            '2026-11-04T10:15:00Z',
            '2026-11-10T13:40:00Z',
            '2026-11-16T11:20:00Z',
            '2026-11-22T15:50:00Z',
            '2026-11-28T09:30:00Z',
          ];

          for (let i = 0; i < 48 && i < insertedIds.length; i++) {
            const med = insertedIds[i * 7 % insertedIds.length];
            const isDec = i < 34;
            const dateStr = isDec
              ? decDates[i % decDates.length]
              : novDates[i % novDates.length];
            const actionTypes = ['dispense', 'dispense', 'restock', 'dispense', 'adjustment'] as const;
            const actionType = actionTypes[i % actionTypes.length];

            const delta =
              actionType === 'restock'
                ? 40 + (i % 4) * 15
                : actionType === 'dispense'
                ? -(2 + (i % 8))
                : i % 2 === 0
                ? -2
                : 3;

            const prevQty = Math.max(0, med.stockQty - delta);
            const unitCents =
              actionType === 'restock' ? med.costPriceCents : med.unitPriceCents;

            movementRows.push({
              medicationId: med.id,
              userId: null,
              userEmail:
                actionType === 'restock'
                  ? 'inventory.lead@pharmledger.local'
                  : 'dispensary.desk@pharmledger.local',
              userName:
                actionType === 'restock' ? 'Pharmacy Inventory Lead' : 'Dispensary Counter',
              actionType,
              quantityDelta: delta,
              previousQty: prevQty,
              newQty: med.stockQty,
              unitPriceCents: unitCents,
              totalValueCents: Math.abs(delta) * unitCents,
              referenceCode: `${
                actionType === 'restock' ? 'PO' : actionType === 'dispense' ? 'DSP' : 'ADJ'
              }-2026-${pad4(100 + i)}`,
              notes:
                actionType === 'restock'
                  ? 'Scheduled supplier replenishment'
                  : actionType === 'dispense'
                  ? 'Counter & prescription dispensing'
                  : 'Cycle count verification',
              occurredAt: new Date(dateStr),
            });
          }

          await tx.insert(inventoryMovements).values(movementRows);

          // Seed initial pending reorder requests for low/out-of-stock items
          const lowStockMeds = insertedIds
            .filter((m) => m.stockQty <= m.reorderLevel)
            .slice(0, 12);

          if (lowStockMeds.length > 0) {
            await tx.insert(reorderRequests).values(
              lowStockMeds.map((m, idx) => ({
                medicationId: m.id,
                requestedByUserId: null,
                requestedQty: Math.max(40, m.reorderLevel * 2 - m.stockQty),
                status: idx % 3 === 0 ? 'ordered' : 'pending',
                supplierName: MANUFACTURERS[idx % MANUFACTURERS.length],
                notes:
                  m.stockQty === 0
                    ? 'Urgent restock: zero shelf balance'
                    : 'Below minimum safety threshold',
              }))
            );
          }
        }
      });

      // Reset serial sequence safety
      await db.execute(
        sql`SELECT setval(pg_get_serial_sequence('medications', 'id'), COALESCE((SELECT MAX(id) FROM medications), 1))`
      );
    } finally {
      seedInFlight = null;
    }
  })();

  return seedInFlight;
}
